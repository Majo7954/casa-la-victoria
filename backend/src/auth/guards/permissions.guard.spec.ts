import {
  ForbiddenException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { PermissionsGuard } from './permissions.guard';
import { SupabaseService } from '../../supabase/supabase.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { PERMISOS_KEY } from '../decorators/permisos.decorator';
import { SOLO_AUTENTICADO_KEY } from '../decorators/solo-autenticado.decorator';

const ID_USUARIO = '550e8400-e29b-41d4-a716-446655440000';

function consulta(resultado: unknown) {
  const q = {
    select: jest.fn(),
    eq: jest.fn(),
    maybeSingle: jest.fn().mockResolvedValue(resultado),
  };
  q.select.mockReturnValue(q);
  q.eq.mockReturnValue(q);
  return q;
}

describe('PermissionsGuard - pruebas unitarias', () => {
  let guard: PermissionsGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let supabase: { from: jest.Mock };
  let request: { usuario?: { id_usuario: string; nombres: string; apellidos: string; id_rol: number; id_sucursal: number } };
  let contexto: ExecutionContext;
  let esPublica: boolean;
  let soloAutenticado: boolean;
  let permisosRequeridos: string[] | undefined;

  function prepararConsultas(
    permiso: unknown = { id_permiso: 7 },
    asignacion: unknown = { id_permiso: 7 },
    errorPermiso: unknown = null,
    errorAsignacion: unknown = null,
  ) {
    const permisoQuery = consulta({ data: permiso, error: errorPermiso });
    const asignacionQuery = consulta({ data: asignacion, error: errorAsignacion });
    supabase.from.mockImplementation((tabla: string) => {
      if (tabla === 'permisos') return permisoQuery;
      if (tabla === 'roles_permisos') return asignacionQuery;
      throw new Error(`Tabla inesperada: ${tabla}`);
    });
    return { permisoQuery, asignacionQuery };
  }

  beforeEach(() => {
    esPublica = false;
    soloAutenticado = false;
    permisosRequeridos = ['USUARIOS_CONSULTAR'];
    request = {
      usuario: {
        id_usuario: ID_USUARIO,
        nombres: 'María',
        apellidos: 'Pérez',
        id_rol: 3,
        id_sucursal: 2,
      },
    };
    reflector = {
      getAllAndOverride: jest.fn().mockImplementation((clave: string) => {
        if (clave === IS_PUBLIC_KEY) return esPublica;
        if (clave === PERMISOS_KEY) return permisosRequeridos;
        if (clave === SOLO_AUTENTICADO_KEY) return soloAutenticado;
        return undefined;
      }),
    };
    supabase = { from: jest.fn() };
    const servicioSupabase = { getClient: jest.fn().mockReturnValue(supabase) } as unknown as SupabaseService;
    guard = new PermissionsGuard(reflector as unknown as Reflector, servicioSupabase);
    contexto = {
      getHandler: jest.fn().mockReturnValue(() => undefined),
      getClass: jest.fn().mockReturnValue(class Controlador {}),
      switchToHttp: jest.fn().mockReturnValue({ getRequest: jest.fn().mockReturnValue(request) }),
    } as unknown as ExecutionContext;
    prepararConsultas();
  });

  it('permite las rutas públicas sin usuario', async () => {
    esPublica = true;
    delete request.usuario;
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('rechaza una ruta protegida sin usuario verificado', async () => {
    delete request.usuario;
    await expect(guard.canActivate(contexto)).rejects.toThrow(UnauthorizedException);
  });

  it('permite una ruta marcada como solo autenticada sin consultar permisos', async () => {
    permisosRequeridos = undefined;
    soloAutenticado = true;
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('deniega una ruta sin política de acceso', async () => {
    permisosRequeridos = undefined;
    await expect(guard.canActivate(contexto)).rejects.toThrow('La ruta no tiene una política de acceso definida');
  });

  it('deniega una política que solicita cero permisos', async () => {
    permisosRequeridos = [];
    await expect(guard.canActivate(contexto)).rejects.toThrow('La ruta no tiene permisos configurados');
  });

  it('permite una operación cuando el rol tiene el permiso', async () => {
    const { permisoQuery, asignacionQuery } = prepararConsultas();
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(permisoQuery.eq).toHaveBeenCalledWith('codigo', 'USUARIOS_CONSULTAR');
    expect(asignacionQuery.eq).toHaveBeenCalledWith('id_rol', 3);
    expect(asignacionQuery.eq).toHaveBeenCalledWith('id_permiso', 7);
  });

  it('rechaza un permiso que no existe en el catálogo', async () => {
    prepararConsultas(null);
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it('rechaza un permiso no asignado al rol', async () => {
    prepararConsultas({ id_permiso: 7 }, null);
    await expect(guard.canActivate(contexto)).rejects.toThrow('No tiene autorización para realizar esta operación');
  });

  it('propaga como error interno un fallo al consultar el catálogo de permisos', async () => {
    prepararConsultas(null, null, { message: 'fallo permisos' });
    await expect(guard.canActivate(contexto)).rejects.toThrow(InternalServerErrorException);
  });

  it('propaga como error interno un fallo al consultar roles_permisos', async () => {
    prepararConsultas({ id_permiso: 7 }, null, null, { message: 'fallo asignaciones' });
    await expect(guard.canActivate(contexto)).rejects.toThrow(InternalServerErrorException);
  });

  it('exige todos los permisos declarados, no solamente el primero', async () => {
    permisosRequeridos = ['USUARIOS_CONSULTAR', 'USUARIOS_MODIFICAR'];
    const permiso1 = consulta({ data: { id_permiso: 7 }, error: null });
    const asignacion1 = consulta({ data: { id_permiso: 7 }, error: null });
    const permiso2 = consulta({ data: { id_permiso: 8 }, error: null });
    const asignacion2 = consulta({ data: null, error: null });
    let numeroPermisos = 0;
    let numeroAsignaciones = 0;
    supabase.from.mockImplementation((tabla: string) => {
      if (tabla === 'permisos') return [permiso1, permiso2][numeroPermisos++];
      if (tabla === 'roles_permisos') return [asignacion1, asignacion2][numeroAsignaciones++];
      throw new Error(`Tabla inesperada: ${tabla}`);
    });
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
    expect(numeroPermisos).toBe(2);
    expect(numeroAsignaciones).toBe(2);
  });

  it('permite la ruta si el rol cuenta con todos los permisos exigidos', async () => {
    permisosRequeridos = ['USUARIOS_CONSULTAR', 'USUARIOS_MODIFICAR'];
    const permiso1 = consulta({ data: { id_permiso: 7 }, error: null });
    const asignacion1 = consulta({ data: { id_permiso: 7 }, error: null });
    const permiso2 = consulta({ data: { id_permiso: 8 }, error: null });
    const asignacion2 = consulta({ data: { id_permiso: 8 }, error: null });
    let numeroPermisos = 0;
    let numeroAsignaciones = 0;
    supabase.from.mockImplementation((tabla: string) => {
      if (tabla === 'permisos') return [permiso1, permiso2][numeroPermisos++];
      if (tabla === 'roles_permisos') return [asignacion1, asignacion2][numeroAsignaciones++];
      throw new Error(`Tabla inesperada: ${tabla}`);
    });
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(numeroPermisos).toBe(2);
    expect(numeroAsignaciones).toBe(2);
  });

  it('no omite la verificación de permisos aunque se marque solo autenticado si hay permisos explícitos', async () => {
    soloAutenticado = true;
    prepararConsultas({ id_permiso: 7 }, null);
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
  });
});
