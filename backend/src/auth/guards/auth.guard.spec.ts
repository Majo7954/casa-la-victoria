import {
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AuthGuard } from './auth.guard';
import { SupabaseService } from '../../supabase/supabase.service';

const ID_USUARIO = '550e8400-e29b-41d4-a716-446655440000';
const ID_SESION = '8fd3e3cf-a35d-4c8a-a74d-1032b928e271';

function crearToken(payload: unknown): string {
  return `cabecera.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.firma`;
}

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

describe('AuthGuard - pruebas unitarias', () => {
  let guard: AuthGuard;
  let request: { headers: { authorization?: string }; usuario?: unknown };
  let reflector: { getAllAndOverride: jest.Mock };
  let supabase: {
    auth: { getUser: jest.Mock };
    rpc: jest.Mock;
    from: jest.Mock;
  };
  let contexto: ExecutionContext;

  const perfilValido = {
    id_usuario: ID_USUARIO,
    nombres: 'María',
    apellidos: 'Pérez',
    id_rol: 3,
    id_sucursal: 2,
    activo: true,
    fecha_activacion: '2026-11-20T10:00:00Z',
  };

  function establecerToken(payload: unknown = { sub: ID_USUARIO, session_id: ID_SESION }) {
    request.headers.authorization = `Bearer ${crearToken(payload)}`;
  }

  function prepararConsultas(
    perfil: unknown = perfilValido,
    sucursal: unknown = { activo: true },
    perfilError: unknown = null,
  ) {
    const perfilQuery = consulta({
      data: perfil ? {
        roles: [{ codigo: 'VENDEDOR', nombre: 'Vendedor' }],
        sucursales: sucursal ? [{ id_sucursal: 2, nombre: 'Sucursal 2', ...(sucursal as object) }] : null,
        ...(perfil as object),
      } : null,
      error: perfilError,
    });
    supabase.from.mockReturnValue(perfilQuery);
    return { perfilQuery };
  }

  beforeEach(() => {
    request = { headers: {} };
    reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) };
    supabase = {
      auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: ID_USUARIO } }, error: null }) },
      rpc: jest.fn().mockResolvedValue({ data: true, error: null }),
      from: jest.fn(),
    };
    const servicioSupabase = { getClient: jest.fn().mockReturnValue(supabase) } as unknown as SupabaseService;
    guard = new AuthGuard(reflector as unknown as Reflector, servicioSupabase);
    contexto = {
      getHandler: jest.fn().mockReturnValue(() => undefined),
      getClass: jest.fn().mockReturnValue(class Controlador {}),
      switchToHttp: jest.fn().mockReturnValue({ getRequest: jest.fn().mockReturnValue(request) }),
    } as unknown as ExecutionContext;
    establecerToken();
    prepararConsultas();
  });

  it('permite una ruta pública sin consultar Supabase', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(supabase.auth.getUser).not.toHaveBeenCalled();
  });

  it('rechaza solicitudes sin encabezado Authorization', async () => {
    delete request.headers.authorization;
    await expect(guard.canActivate(contexto)).rejects.toThrow('Se requiere autenticación');
  });

  it.each([
    'Basic abc',
    'Bearer',
    'Bearer token adicional',
    'Bearertoken',
  ])('rechaza el encabezado de autorización inválido: %s', async (valor) => {
    request.headers.authorization = valor;
    await expect(guard.canActivate(contexto)).rejects.toThrow('Formato de autorización inválido');
  });

  it('acepta el esquema bearer sin distinguir mayúsculas', async () => {
    request.headers.authorization = `bEaReR ${crearToken({ sub: ID_USUARIO, session_id: ID_SESION })}`;
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
  });

  it('rechaza un token rechazado por Supabase Auth', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid' } });
    await expect(guard.canActivate(contexto)).rejects.toThrow('Token inválido o expirado');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('rechaza si Supabase Auth no devuelve usuario', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(guard.canActivate(contexto)).rejects.toThrow(UnauthorizedException);
  });

  it.each([
    ['JWT con estructura incorrecta', 'texto-sin-puntos'],
    ['payload que no es JSON', 'cabecera.@@@.firma'],
    ['usuario distinto del autenticado', crearToken({ sub: 'otro', session_id: ID_SESION })],
    ['session_id ausente', crearToken({ sub: ID_USUARIO })],
    ['session_id inválido', crearToken({ sub: ID_USUARIO, session_id: 'incorrecto' })],
  ])('rechaza %s', async (_caso, token) => {
    request.headers.authorization = `Bearer ${token}`;
    await expect(guard.canActivate(contexto)).rejects.toThrow('El token no contiene una sesión válida');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('consulta la vigencia de la sesión con los UUID verificados', async () => {
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(supabase.rpc).toHaveBeenCalledWith('clv_sesion_vigente', {
      p_id_usuario: ID_USUARIO,
      p_id_sesion: ID_SESION,
    });
  });

  it('rechaza una sesión revocada', async () => {
    supabase.rpc.mockResolvedValue({ data: false, error: null });
    await expect(guard.canActivate(contexto)).rejects.toThrow('La sesión fue cerrada o revocada');
  });

  it('maneja un error al consultar la vigencia de sesión', async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'falló RPC' } });
    await expect(guard.canActivate(contexto)).rejects.toThrow(InternalServerErrorException);
  });

  it('maneja un error de consulta del perfil', async () => {
    prepararConsultas(null, { activo: true }, { message: 'falló consulta' });
    await expect(guard.canActivate(contexto)).rejects.toThrow('No se pudo verificar el perfil del usuario');
  });

  it.each([
    ['perfil inexistente', null],
    ['cuenta desactivada', { ...perfilValido, activo: false }],
    ['cuenta pendiente de activación', { ...perfilValido, fecha_activacion: null }],
    ['perfil sin rol', { ...perfilValido, id_rol: null }],
    ['perfil sin sucursal', { ...perfilValido, id_sucursal: null }],
  ])('rechaza %s', async (_caso, perfil) => {
    prepararConsultas(perfil);
    await expect(guard.canActivate(contexto)).rejects.toThrow('La cuenta no tiene acceso habilitado');
  });

  it.each([
    ['nombres nulos', { ...perfilValido, nombres: null }],
    ['apellidos nulos', { ...perfilValido, apellidos: null }],
    ['nombres en blanco', { ...perfilValido, nombres: '  ' }],
    ['apellidos en blanco', { ...perfilValido, apellidos: '  ' }],
  ])('rechaza %s', async (_caso, perfil) => {
    prepararConsultas(perfil);
    await expect(guard.canActivate(contexto)).rejects.toThrow('El perfil del usuario está incompleto');
  });

  it('maneja errores al consultar el perfil con sus relaciones', async () => {
    prepararConsultas(perfilValido, null, { message: 'falló consulta de relaciones' });
    await expect(guard.canActivate(contexto)).rejects.toThrow('No se pudo verificar el perfil del usuario');
  });

  it.each([
    ['inactiva', { activo: false }],
    ['inexistente', null],
  ])('rechaza sucursal %s', async (_caso, sucursal) => {
    prepararConsultas(perfilValido, sucursal);
    await expect(guard.canActivate(contexto)).rejects.toThrow('La sucursal asignada no está habilitada');
  });

  it('permite el acceso válido y adjunta la identidad verificada al request', async () => {
    const { perfilQuery } = prepararConsultas();
    await expect(guard.canActivate(contexto)).resolves.toBe(true);
    expect(supabase.auth.getUser).toHaveBeenCalledWith(expect.any(String));
    expect(perfilQuery.eq).toHaveBeenCalledWith('id_usuario', ID_USUARIO);
    expect(supabase.from).toHaveBeenCalledTimes(1);
    expect(supabase.from).toHaveBeenCalledWith('usuarios');
    expect(request.usuario).toEqual({
      id_usuario: ID_USUARIO,
      nombres: 'María',
      apellidos: 'Pérez',
      id_rol: 3,
      id_sucursal: 2,
    });
  });
});
