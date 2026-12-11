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

describe('PermissionsGuard - pruebas unitarias', () => {
  let guard: PermissionsGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let supabase: { from: jest.Mock };
  let request: { usuario?: { id_usuario: string; nombres: string; apellidos: string; id_rol: number; id_sucursal: number; permisos?: readonly string[] } };
  let contexto: ExecutionContext;
  let esPublica: boolean;
  let soloAutenticado: boolean;
  let permisosRequeridos: string[] | undefined;

  function prepararConsultas(codigos: string[] = ['USUARIOS_CONSULTAR'], error: unknown = null) {
    return prepararRespuesta(codigos.map(codigo => ({ permiso: { codigo } })), error);
  }

  function prepararRespuesta(data: unknown, error: unknown = null) {
    const eq = jest.fn().mockResolvedValue({ data, error });
    const select = jest.fn().mockReturnValue({ eq });
    supabase.from.mockReturnValue({ select });
    return { select, eq };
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

  it('permite una operación y conserva todos los permisos en la solicitud', async () => {
    const { select, eq } = prepararConsultas(['USUARIOS_CONSULTAR', 'TELAS_CONSULTAR_TODAS']);
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(supabase.from).toHaveBeenCalledTimes(1);
    expect(supabase.from).toHaveBeenCalledWith('roles_permisos');
    expect(select).toHaveBeenCalledWith('permiso:permisos(codigo)');
    expect(eq).toHaveBeenCalledWith('id_rol', 3);
    expect(request.usuario?.permisos).toEqual(['USUARIOS_CONSULTAR', 'TELAS_CONSULTAR_TODAS']);
  });

  it('rechaza un permiso que no existe en el catálogo de asignaciones', async () => {
    permisosRequeridos = ['INEXISTENTE'];
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it('rechaza un permiso no asignado al rol', async () => {
    prepararConsultas(['TELAS_CONSULTAR']);
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
  });

  it('rechaza una relación de permiso inválida', async () => {
    prepararRespuesta([{ permiso: null }]);
    await expect(guard.canActivate(contexto)).rejects.toThrow(InternalServerErrorException);
  });

  it('propaga como error interno un fallo al consultar roles_permisos', async () => {
    prepararRespuesta(null, { message: 'fallo asignaciones' });
    await expect(guard.canActivate(contexto)).rejects.toThrow(InternalServerErrorException);
  });

  it('exige todos los permisos declarados, no solamente el primero', async () => {
    permisosRequeridos = ['USUARIOS_CONSULTAR', 'USUARIOS_MODIFICAR'];
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it('permite la ruta si cuenta con todos los permisos exigidos', async () => {
    permisosRequeridos = ['USUARIOS_CONSULTAR', 'USUARIOS_MODIFICAR'];
    prepararConsultas(permisosRequeridos);
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it('no omite permisos explícitos aunque la ruta sea solo autenticada', async () => {
    soloAutenticado = true;
    prepararConsultas([]);
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
  });

  it('admite una relación de permiso representada como arreglo unitario', async () => {
    prepararRespuesta([{ permiso: [{ codigo: 'USUARIOS_CONSULTAR' }] }]);
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
  });

  it('no depende de los identificadores conocidos de roles', async () => {
    request.usuario!.id_rol = 99;
    const { eq } = prepararConsultas();
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(eq).toHaveBeenCalledWith('id_rol', 99);
  });

  it('no confía en permisos previamente presentes en la solicitud', async () => {
    request.usuario!.permisos = ['USUARIOS_CONSULTAR'];
    prepararConsultas([]);
    await expect(guard.canActivate(contexto)).rejects.toThrow(ForbiddenException);
  });

  it('rechaza una respuesta sin datos válidos', async () => {
    prepararRespuesta(null);
    await expect(guard.canActivate(contexto)).rejects.toThrow(InternalServerErrorException);
  });
});
