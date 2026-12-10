import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import type { ActivarCuentaDto } from './dto/activar-cuenta.dto';
import { SupabaseService } from '../supabase/supabase.service';

/** Pruebas unitarias aisladas: no se conecta a Supabase ni se envían correos. */
describe('AuthService - pruebas unitarias', () => {
  const ID = '550e8400-e29b-41d4-a716-446655440000';
  const SESION = {
    access_token: 'access-de-prueba',
    refresh_token: 'refresh-de-prueba',
    expires_in: 3600,
  };
  const USUARIO_AUTH = { id: ID, email: 'trabajador@ejemplo.com' };
  const PERFIL = {
    id_usuario: ID,
    nombres: 'Ana',
    apellidos: 'Pérez',
    activo: true,
    fecha_activacion: '2026-11-01T12:00:00.000Z',
    id_rol: 3,
    id_sucursal: 2,
    roles: [{ codigo: 'VENDEDOR', nombre: 'Vendedor' }],
    sucursales: [{ id_sucursal: 2, nombre: 'Sucursal 2', activo: true }],
  };
  const PERFIL_PENDIENTE = {
    id_usuario: ID,
    nombres: 'Ana',
    apellidos: 'Pérez',
    id_rol: 3,
    id_sucursal: 2,
    activo: false,
    fecha_activacion: null,
  };

  let servicio: AuthService;
  let configuracion: { get: jest.Mock };
  let supabase: { from: jest.Mock };
  let clienteAuth: {
    auth: {
      signInWithPassword: jest.Mock;
      refreshSession: jest.Mock;
      signOut: jest.Mock;
      verifyOtp: jest.Mock;
      updateUser: jest.Mock;
      resetPasswordForEmail: jest.Mock;
    };
  };

  function consultaSimulada(respuesta: unknown) {
    const consulta = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      update: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue(respuesta),
    };
    consulta.select.mockReturnValue(consulta);
    consulta.eq.mockReturnValue(consulta);
    consulta.is.mockReturnValue(consulta);
    consulta.update.mockReturnValue(consulta);
    return consulta;
  }

  function prepararPerfil(perfil: unknown = PERFIL, error: unknown = null) {
    supabase.from.mockReturnValueOnce(
      consultaSimulada({ data: perfil, error }),
    );
  }

  function iniciarSesionValida() {
    clienteAuth.auth.signInWithPassword.mockResolvedValue({
      data: { user: USUARIO_AUTH, session: SESION },
      error: null,
    });
  }

  function renovacionValida() {
    clienteAuth.auth.refreshSession.mockResolvedValue({
      data: { user: USUARIO_AUTH, session: SESION },
      error: null,
    });
  }

  function enlaceValido() {
    clienteAuth.auth.verifyOtp.mockResolvedValue({
      data: { user: USUARIO_AUTH, session: SESION },
      error: null,
    });
  }

  beforeEach(() => {
    configuracion = {
      get: jest.fn((clave: string) => {
        if (clave === 'FRONTEND_URL') return 'http://localhost:5173/';
        if (clave === 'SUPABASE_URL') return 'https://example.supabase.co';
        if (clave === 'SUPABASE_PUBLISHABLE_KEY') return 'publishable-key';
        return undefined;
      }),
    };
    supabase = { from: jest.fn() };
    clienteAuth = {
      auth: {
        signInWithPassword: jest.fn(),
        refreshSession: jest.fn(),
        signOut: jest.fn().mockResolvedValue({ error: null }),
        verifyOtp: jest.fn(),
        updateUser: jest.fn().mockResolvedValue({ error: null }),
        resetPasswordForEmail: jest.fn().mockResolvedValue({ error: null }),
      },
    };
    servicio = new AuthService(
      configuracion as unknown as ConfigService,
      { getClient: jest.fn().mockReturnValue(supabase) } as unknown as SupabaseService,
    );
    // Se intercepta la fábrica privada para no crear clientes ni hacer llamadas HTTP.
    jest.spyOn(
      servicio as unknown as { crearClienteAuth: () => typeof clienteAuth },
      'crearClienteAuth',
    ).mockReturnValue(clienteAuth);
  });

  describe('login', () => {
    it('autentica y devuelve perfil, sesión y token de renovación', async () => {
      iniciarSesionValida();
      prepararPerfil();
      const resultado = await servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave-segura' });
      expect(clienteAuth.auth.signInWithPassword).toHaveBeenCalledWith({
        email: USUARIO_AUTH.email, password: 'clave-segura',
      });
      expect(resultado.usuario.rol.codigo).toBe('VENDEDOR');
      expect(resultado.usuario.sucursal.id_sucursal).toBe(2);
      expect(resultado.refreshToken).toBe(SESION.refresh_token);
      expect(resultado.sesion.access_token).toBe(SESION.access_token);
    });
    it('rechaza credenciales incorrectas', async () => {
      clienteAuth.auth.signInWithPassword.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'Invalid login' } });
      await expect(servicio.login({ correo: 'x@ejemplo.com', contrasena: 'incorrecta' })).rejects.toThrow(UnauthorizedException);
      expect(supabase.from).not.toHaveBeenCalled();
    });
    it('rechaza un usuario sin perfil registrado', async () => {
      iniciarSesionValida();
      prepararPerfil(null);
      await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' })).rejects.toThrow('La cuenta no tiene acceso habilitado');
    });
    it('rechaza una cuenta desactivada', async () => {
      iniciarSesionValida();
      prepararPerfil({ ...PERFIL, activo: false });
      await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' })).rejects.toThrow(UnauthorizedException);
    });
    it('rechaza una cuenta pendiente de activación', async () => {
      iniciarSesionValida();
      prepararPerfil({ ...PERFIL, fecha_activacion: null });
      await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' })).rejects.toThrow(UnauthorizedException);
    });
    it('rechaza una sucursal inactiva', async () => {
      iniciarSesionValida();
      prepararPerfil({ ...PERFIL, sucursales: [{ ...PERFIL.sucursales[0], activo: false }] });
      await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' })).rejects.toThrow('La sucursal asignada no está habilitada');
    });
    it('rechaza perfiles con relaciones de rol ambiguas', async () => {
      iniciarSesionValida();
      prepararPerfil({ ...PERFIL, roles: [PERFIL.roles[0], PERFIL.roles[0]] });
      await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' })).rejects.toThrow(UnauthorizedException);
    });
    it.each([
      { nombres: null },
      { nombres: '' },
      { nombres: '  ' },
      { apellidos: null },
      { apellidos: '' },
      { apellidos: '  ' },
    ])('rechaza un perfil incompleto en login: %j', async (cambios) => {
      iniciarSesionValida();
      prepararPerfil({ ...PERFIL, ...cambios });
      await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' }))
        .rejects.toThrow('El perfil del usuario está incompleto');
    });
    it.each([{ id_rol: null }, { id_sucursal: null }])(
      'rechaza una asignación incompleta en login: %j', async (cambios) => {
        iniciarSesionValida();
        prepararPerfil({ ...PERFIL, ...cambios });
        await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' }))
          .rejects.toThrow('La cuenta no tiene acceso habilitado');
      },
    );
    it('informa un error interno cuando falla la consulta de perfil', async () => {
      iniciarSesionValida();
      prepararPerfil(null, { message: 'DB error' });
      await expect(servicio.login({ correo: USUARIO_AUTH.email, contrasena: 'clave' })).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('renovarSesion', () => {
    it('rechaza la ausencia de refresh token', async () => {
      await expect(servicio.renovarSesion('')).rejects.toThrow(UnauthorizedException);
      expect(clienteAuth.auth.refreshSession).not.toHaveBeenCalled();
    });
    it('rechaza la renovación de un perfil incompleto y revoca la sesión local', async () => {
      renovacionValida();
      prepararPerfil({ ...PERFIL, nombres: '  ' });
      await expect(servicio.renovarSesion(SESION.refresh_token))
        .rejects.toThrow('El perfil del usuario está incompleto');
      expect(clienteAuth.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });
    it('renueva una sesión con perfil activo', async () => {
      renovacionValida();
      prepararPerfil();
      const resultado = await servicio.renovarSesion('token-anterior');
      expect(clienteAuth.auth.refreshSession).toHaveBeenCalledWith({ refresh_token: 'token-anterior' });
      expect(resultado.refreshToken).toBe(SESION.refresh_token);
      expect(resultado.usuario.id).toBe(ID);
    });
    it('rechaza tokens de renovación inválidos', async () => {
      clienteAuth.auth.refreshSession.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'Invalid' } });
      await expect(servicio.renovarSesion('incorrecto')).rejects.toThrow(UnauthorizedException);
    });
    it('revoca localmente la sesión renovada cuando el usuario está inactivo', async () => {
      renovacionValida();
      prepararPerfil({ ...PERFIL, activo: false });
      await expect(servicio.renovarSesion('token')).rejects.toThrow(UnauthorizedException);
      expect(clienteAuth.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });
    it('notifica error interno si falla la revocación de sesión no autorizada', async () => {
      renovacionValida();
      prepararPerfil({ ...PERFIL, activo: false });
      clienteAuth.auth.signOut.mockResolvedValue({ error: { message: 'Signout error' } });
      await expect(servicio.renovarSesion('token')).rejects.toThrow('No se pudo revocar la sesión no autorizada');
    });
    it('propaga el error de base de datos sin revocar una sesión por ese motivo', async () => {
      renovacionValida();
      prepararPerfil(null, { message: 'DB error' });
      await expect(servicio.renovarSesion('token')).rejects.toThrow(InternalServerErrorException);
      expect(clienteAuth.auth.signOut).not.toHaveBeenCalled();
    });
  });

  describe('cerrarSesion', () => {
    it('rechaza la ausencia de refresh token', async () => {
      await expect(servicio.cerrarSesion('')).rejects.toThrow(UnauthorizedException);
    });
    it('cierra correctamente una sesión válida', async () => {
      renovacionValida();
      const resultado = await servicio.cerrarSesion('refresh');
      expect(clienteAuth.auth.refreshSession).toHaveBeenCalledWith({ refresh_token: 'refresh' });
      expect(clienteAuth.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(resultado.mensaje).toBe('Sesión cerrada correctamente');
    });
    it('rechaza una sesión que ya no es válida', async () => {
      clienteAuth.auth.refreshSession.mockResolvedValue({ data: { session: null }, error: null });
      await expect(servicio.cerrarSesion('caducado')).rejects.toThrow(UnauthorizedException);
      expect(clienteAuth.auth.signOut).not.toHaveBeenCalled();
    });
    it('notifica un error si el cierre de sesión falla', async () => {
      renovacionValida();
      clienteAuth.auth.signOut.mockResolvedValue({ error: { message: 'Logout error' } });
      await expect(servicio.cerrarSesion('refresh')).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('activarCuenta', () => {
    const DTO: ActivarCuentaDto = {
      token_hash: 'hash-de-invitacion',
      tipo: 'invite' as ActivarCuentaDto['tipo'],
      contrasena: 'ClaveSegura123!',
    };
    it('rechaza enlaces inválidos o vencidos', async () => {
      clienteAuth.auth.verifyOtp.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'Expired' } });
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow(UnauthorizedException);
    });
    it('rechaza usuarios sin perfil', async () => {
      enlaceValido();
      prepararPerfil(null);
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow('El usuario no tiene un perfil registrado');
    });
    it('impide activar una cuenta previamente activada', async () => {
      enlaceValido();
      prepararPerfil({ ...PERFIL_PENDIENTE, activo: true, fecha_activacion: PERFIL.fecha_activacion });
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow(ConflictException);
    });
    it('rechaza perfiles incompletos', async () => {
      enlaceValido();
      prepararPerfil({ ...PERFIL_PENDIENTE, nombres: '  ' });
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow('El perfil del usuario está incompleto');
    });
    it('rechaza sucursales inactivas', async () => {
      enlaceValido();
      prepararPerfil(PERFIL_PENDIENTE);
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { activo: false }, error: null }));
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow('La sucursal asignada no está habilitada');
      expect(clienteAuth.auth.updateUser).not.toHaveBeenCalled();
    });
    it('activa una cuenta pendiente y registra fecha de activación', async () => {
      enlaceValido();
      prepararPerfil(PERFIL_PENDIENTE);
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { activo: true }, error: null }));
      const actualizacion = consultaSimulada({ data: { id_usuario: ID, nombres: 'Ana', apellidos: 'Pérez' }, error: null });
      supabase.from.mockReturnValueOnce(actualizacion);
      const resultado = await servicio.activarCuenta(DTO);
      expect(clienteAuth.auth.verifyOtp).toHaveBeenCalledWith({ token_hash: DTO.token_hash, type: 'invite' });
      expect(clienteAuth.auth.updateUser).toHaveBeenCalledWith({ password: DTO.contrasena });
      expect(actualizacion.update).toHaveBeenCalledWith({ activo: true, fecha_activacion: expect.any(String) });
      expect(resultado.usuario.estado).toBe('ACTIVO');
    });
    it('informa fallas al establecer contraseña', async () => {
      enlaceValido();
      prepararPerfil(PERFIL_PENDIENTE);
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { activo: true }, error: null }));
      clienteAuth.auth.updateUser.mockResolvedValue({ error: { message: 'Weak password' } });
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow('No se pudo establecer la contraseña');
    });
    it('informa cuando la actualización de cuenta falla después de configurar la contraseña', async () => {
      enlaceValido();
      prepararPerfil(PERFIL_PENDIENTE);
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { activo: true }, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: { message: 'DB error' } }));
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow(InternalServerErrorException);
    });
    it('detecta que la cuenta cambió de estado durante la activación', async () => {
      enlaceValido();
      prepararPerfil(PERFIL_PENDIENTE);
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { activo: true }, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: null }));
      await expect(servicio.activarCuenta(DTO)).rejects.toThrow('La cuenta ya fue activada o cambió de estado');
    });
  });

  describe('solicitarRecuperacion', () => {
    it('normaliza el correo, configura la ruta y da una respuesta genérica', async () => {
      const resultado = await servicio.solicitarRecuperacion('  ANA@EJEMPLO.COM  ');
      expect(clienteAuth.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        'ana@ejemplo.com',
        { redirectTo: 'http://localhost:5173/restablecer-contrasena' },
      );
      expect(resultado.mensaje).toContain('Si el correo corresponde');
    });
    it('mantiene la misma respuesta si Supabase informa error', async () => {
      const normal = await servicio.solicitarRecuperacion('normal@ejemplo.com');
      clienteAuth.auth.resetPasswordForEmail.mockResolvedValue({ error: { message: 'User not found' } });
      const conError = await servicio.solicitarRecuperacion('otro@ejemplo.com');
      expect(conError).toEqual(normal);
    });
    it('rechaza la falta de FRONTEND_URL', async () => {
      configuracion.get.mockImplementation((clave: string) => clave === 'FRONTEND_URL' ? undefined : 'valor');
      await expect(servicio.solicitarRecuperacion('x@ejemplo.com')).rejects.toThrow(InternalServerErrorException);
      expect(clienteAuth.auth.resetPasswordForEmail).not.toHaveBeenCalled();
    });
  });

  describe('restablecerContrasena', () => {
    it('rechaza contraseñas menores de 8 caracteres', async () => {
      await expect(servicio.restablecerContrasena('token', '1234567')).rejects.toThrow(BadRequestException);
      expect(clienteAuth.auth.verifyOtp).not.toHaveBeenCalled();
    });
    it('rechaza contraseñas mayores de 72 caracteres', async () => {
      await expect(servicio.restablecerContrasena('token', 'A'.repeat(73))).rejects.toThrow(BadRequestException);
    });
    it('rechaza un enlace de recuperación vencido', async () => {
      clienteAuth.auth.verifyOtp.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'Expired' } });
      await expect(servicio.restablecerContrasena('vencido', 'ClaveSegura123')).rejects.toThrow(UnauthorizedException);
    });
    it('rechaza la recuperación de un perfil incompleto', async () => {
      enlaceValido();
      prepararPerfil({ ...PERFIL, apellidos: '  ' });
      await expect(servicio.restablecerContrasena('token', 'ClaveSegura123'))
        .rejects.toThrow('El perfil del usuario está incompleto');
      expect(clienteAuth.auth.updateUser).not.toHaveBeenCalled();
    });
    it('impide recuperar acceso de una cuenta inactiva', async () => {
      enlaceValido();
      prepararPerfil({ ...PERFIL, activo: false });
      await expect(servicio.restablecerContrasena('token', 'ClaveSegura123')).rejects.toThrow(UnauthorizedException);
      expect(clienteAuth.auth.updateUser).not.toHaveBeenCalled();
    });
    it('actualiza la contraseña de una cuenta habilitada', async () => {
      enlaceValido();
      prepararPerfil();
      const resultado = await servicio.restablecerContrasena('hash', 'ClaveSegura123');
      expect(clienteAuth.auth.verifyOtp).toHaveBeenCalledWith({ type: 'recovery', token_hash: 'hash' });
      expect(clienteAuth.auth.updateUser).toHaveBeenCalledWith({ password: 'ClaveSegura123' });
      expect(clienteAuth.auth.signOut).toHaveBeenCalledWith({ scope: 'global' });
      expect(resultado.mensaje).toContain('Contraseña actualizada');
    });
    it('informa el fallo de actualización de contraseña', async () => {
      enlaceValido();
      prepararPerfil();
      clienteAuth.auth.updateUser.mockResolvedValue({ error: { message: 'Weak password' } });
      await expect(servicio.restablecerContrasena('hash', 'ClaveSegura123')).rejects.toThrow(BadRequestException);
    });
  });
});
