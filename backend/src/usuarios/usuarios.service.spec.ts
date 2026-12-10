import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { UsuariosService } from './usuarios.service';
import { SupabaseService } from '../supabase/supabase.service';

/**
 * Pruebas unitarias: no requieren conexión a Supabase ni a PostgreSQL.
 * Las respuestas se simulan con Jest para verificar la lógica del servicio.
 */
describe('UsuariosService - pruebas unitarias', () => {
  const ID_USUARIO = '550e8400-e29b-41d4-a716-446655440000';

  let servicio: UsuariosService;
  let obtenerConfiguracion: jest.Mock;
  let supabase: {
    from: jest.Mock;
    rpc: jest.Mock;
    auth: {
      admin: {
        getUserById: jest.Mock;
        updateUserById: jest.Mock;
        inviteUserByEmail: jest.Mock;
        deleteUser: jest.Mock;
      };
    };
  };

  // Constructor de una consulta encadenada de Supabase.
  // Permite: from().select().eq().maybeSingle(),
  //          from().update().eq().eq().select().maybeSingle(),
  //          from().delete().eq().is().select().maybeSingle().
  function consultaSimulada(respuesta: unknown) {
    const consulta = {
      select: jest.fn(),
      eq: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      is: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue(respuesta),
      single: jest.fn().mockResolvedValue(respuesta),
    };
    consulta.select.mockReturnValue(consulta);
    consulta.eq.mockReturnValue(consulta);
    consulta.update.mockReturnValue(consulta);
    consulta.delete.mockReturnValue(consulta);
    consulta.is.mockReturnValue(consulta);
    return consulta;
  }

  beforeEach(() => {
    supabase = {
      from: jest.fn(),
      rpc: jest.fn(),
      auth: {
        admin: {
          getUserById: jest.fn(),
          updateUserById: jest.fn(),
          inviteUserByEmail: jest.fn(),
          deleteUser: jest.fn(),
        },
      },
    };

    const servicioSupabase = {
      getClient: jest.fn().mockReturnValue(supabase),
    } as unknown as SupabaseService;

    obtenerConfiguracion = jest.fn();
    const configuracion = {
      get: obtenerConfiguracion,
    } as unknown as ConfigService;

    servicio = new UsuariosService(servicioSupabase, configuracion);
  });

  describe('listarUsuarios', () => {
    it('devuelve la lista y la paginación obtenidas del repositorio', async () => {
      const datos = {
        usuarios: [{ id_usuario: ID_USUARIO }],
        paginacion: { pagina: 1, limite: 10, total: 1 },
      };
      supabase.rpc.mockResolvedValue({ data: datos, error: null });

      const resultado = await servicio.listarUsuarios({
        pagina: 1,
        limite: 10,
      } as Parameters<UsuariosService['listarUsuarios']>[0]);

      expect(resultado).toEqual(datos);
      expect(supabase.rpc).toHaveBeenCalledWith(
        'clv_consultar_usuarios',
        expect.objectContaining({
          p_pagina: 1,
          p_limite: 10,
          p_busqueda: null,
        }),
      );
    });

    it('rechaza una respuesta con formato inesperado', async () => {
      supabase.rpc.mockResolvedValue({ data: [], error: null });
      await expect(
        servicio.listarUsuarios({ pagina: 1, limite: 10 } as Parameters<UsuariosService['listarUsuarios']>[0]),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('controla los errores de PostgreSQL', async () => {
      supabase.rpc.mockResolvedValue({ data: null, error: { message: 'DB error' } });
      await expect(
        servicio.listarUsuarios({ pagina: 1, limite: 10 } as Parameters<UsuariosService['listarUsuarios']>[0]),
      ).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('actualizarUsuario', () => {
    it('rechaza la edición cuando no se envían cambios', async () => {
      await expect(servicio.actualizarUsuario(ID_USUARIO, {})).rejects.toThrow(
        BadRequestException,
      );
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('rechaza modificar un usuario inexistente', async () => {
      supabase.from.mockReturnValue(consultaSimulada({ data: null, error: null }));
      await expect(
        servicio.actualizarUsuario(ID_USUARIO, { nombres: 'María' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('impide quitar el rol al último administrador activo', async () => {
      const perfil = consultaSimulada({
        data: { id_usuario: ID_USUARIO, id_rol: 1, id_sucursal: 1, activo: true },
        error: null,
      });
      const administrador = consultaSimulada({ data: { id_rol: 1 }, error: null });
      const rolNuevo = consultaSimulada({ data: { id_rol: 3 }, error: null });
      const conteo = consultaSimulada({ data: null, count: 1, error: null });
      // El conteo se obtiene al terminar la cadena con .eq('activo', true).
      conteo.eq.mockImplementation((campo: string) =>
        campo === 'activo' ? Promise.resolve({ count: 1, error: null }) : conteo,
      );
      supabase.from
        .mockReturnValueOnce(perfil)
        .mockReturnValueOnce(administrador)
        .mockReturnValueOnce(rolNuevo)
        .mockReturnValueOnce(conteo);

      await expect(
        servicio.actualizarUsuario(ID_USUARIO, { codigo_rol: 'VENDEDOR' } as Parameters<UsuariosService['actualizarUsuario']>[1]),
      ).rejects.toThrow('último administrador activo');
      expect(supabase.from).toHaveBeenCalledTimes(4);
    });
  });

  describe('cambiarEstadoUsuario', () => {
    const fechaActivacion = '2026-11-01T12:00:00Z';

    function prepararPerfil(perfil: unknown, error: unknown = null) {
      const consulta = consultaSimulada({ data: perfil, error });
      supabase.from.mockReturnValueOnce(consulta);
      return consulta;
    }

    it('impide modificar el estado de una cuenta pendiente de activación', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: null, id_rol: 3 });
      await expect(
        servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: true }),
      ).rejects.toThrow(ConflictException);
      expect(supabase.from).toHaveBeenCalledTimes(1);
    });

    it('impide desactivar dos veces una cuenta inactiva', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion, id_rol: 3 });
      await expect(
        servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: false }),
      ).rejects.toThrow('ya se encuentra inactivo');
    });

    it('rechaza cambiar el estado de un usuario inexistente', async () => {
      prepararPerfil(null);
      await expect(
        servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: false }),
      ).rejects.toThrow(NotFoundException);
    });

    it('desactiva una cuenta activa y devuelve INACTIVO', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: true, fecha_activacion: fechaActivacion, id_rol: 3 });
      const actualizacion = consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion },
        error: null,
      });
      supabase.from.mockReturnValueOnce(actualizacion);

      const resultado = await servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: false });
      expect(resultado.usuario.estado).toBe('INACTIVO');
      expect(actualizacion.update).toHaveBeenCalledWith({ activo: false });
    });

    it('reactiva una cuenta inactiva y devuelve ACTIVO', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion, id_rol: 3, id_sucursal: 2 });
      const sucursal = consultaSimulada({ data: { id_sucursal: 2, activo: true }, error: null });
      supabase.from.mockReturnValueOnce(sucursal);
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: true, fecha_activacion: fechaActivacion },
        error: null,
      }));
      const resultado = await servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: true });
      expect(resultado.usuario.estado).toBe('ACTIVO');
      expect(supabase.from).toHaveBeenNthCalledWith(2, 'sucursales');
      expect(sucursal.eq).toHaveBeenCalledWith('id_sucursal', 2);
    });

    it('impide reactivar un usuario sin sucursal asignada', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion, id_rol: 3, id_sucursal: null });
      await expect(servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: true }))
        .rejects.toThrow(ConflictException);
      expect(supabase.from).toHaveBeenCalledTimes(1);
    });

    it('impide reactivar un usuario de una sucursal inactiva', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion, id_rol: 3, id_sucursal: 2 });
      const sucursal = consultaSimulada({ data: { id_sucursal: 2, activo: false }, error: null });
      supabase.from.mockReturnValueOnce(sucursal);
      await expect(servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: true }))
        .rejects.toThrow(ConflictException);
      expect(supabase.from).toHaveBeenCalledTimes(2);
      expect(sucursal.eq).toHaveBeenCalledWith('id_sucursal', 2);
      expect(sucursal.update).not.toHaveBeenCalled();
    });

    it('impide reactivar si la sucursal no existe', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion, id_rol: 3, id_sucursal: 2 });
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: null }));
      await expect(servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: true }))
        .rejects.toThrow(ConflictException);
      expect(supabase.from).toHaveBeenCalledTimes(2);
    });

    it('controla errores al consultar la sucursal antes de reactivar', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion, id_rol: 3, id_sucursal: 2 });
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: { message: 'Error DB' } }));
      await expect(servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: true }))
        .rejects.toThrow(InternalServerErrorException);
      expect(supabase.from).toHaveBeenCalledTimes(2);
    });

    it('traduce el rechazo del trigger si la sucursal deja de estar activa', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: false, fecha_activacion: fechaActivacion, id_rol: 3, id_sucursal: 2 });
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_sucursal: 2, activo: true }, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: {
        code: '23514', message: 'No se puede asignar o habilitar un usuario en una sucursal inactiva o inexistente.',
      } }));
      await expect(servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: true }))
        .rejects.toThrow(ConflictException);
      expect(supabase.from).toHaveBeenCalledTimes(3);
    });

    it('rechaza un cambio concurrente cuando no se actualiza ninguna fila', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: true, fecha_activacion: fechaActivacion, id_rol: 3 });
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: null }));
      await expect(
        servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: false }),
      ).rejects.toThrow('cambió durante la operación');
    });

    it('protege al último administrador cuando PostgreSQL devuelve la restricción', async () => {
      prepararPerfil({ id_usuario: ID_USUARIO, activo: true, fecha_activacion: fechaActivacion, id_rol: 1 });
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null,
        error: { message: 'No se puede desactivar o cambiar el rol del último administrador activo' },
      }));
      await expect(
        servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: false }),
      ).rejects.toThrow('No se puede desactivar al último administrador activo');
    });
  });

  describe('cambiarCorreoUsuario', () => {
    it('rechaza modificar el correo si la cuenta no fue activada', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, fecha_activacion: null }, error: null,
      }));
      await expect(
        servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }),
      ).rejects.toThrow(ConflictException);
      expect(supabase.auth.admin.updateUserById).not.toHaveBeenCalled();
    });

    it('rechaza utilizar el mismo correo electrónico', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, fecha_activacion: '2026-11-01' }, error: null,
      }));
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'trabajador@ejemplo.com' } }, error: null,
      });
      await expect(
        servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'TRABAJADOR@EJEMPLO.COM' }),
      ).rejects.toThrow(ConflictException);
      expect(supabase.auth.admin.updateUserById).not.toHaveBeenCalled();
    });

    it('normaliza y cambia el correo con Supabase Auth', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, fecha_activacion: '2026-11-01' }, error: null,
      }));
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'anterior@ejemplo.com' } }, error: null,
      });
      supabase.auth.admin.updateUserById.mockResolvedValue({
        data: { user: { email: 'nuevo@ejemplo.com' } }, error: null,
      });

      const resultado = await servicio.cambiarCorreoUsuario(ID_USUARIO, {
        correo: ' NUEVO@EJEMPLO.COM ',
      });
      expect(supabase.auth.admin.updateUserById).toHaveBeenCalledWith(
        ID_USUARIO,
        { email: 'nuevo@ejemplo.com', email_confirm: true },
      );
      expect(resultado.usuario.correo).toBe('nuevo@ejemplo.com');
    });

    it.each(['email_exists', 'user_already_exists'])(
      'rechaza un correo duplicado informado con el código %s',
      async (codigo) => {
        supabase.from.mockReturnValueOnce(consultaSimulada({
          data: { id_usuario: ID_USUARIO, fecha_activacion: '2026-11-01' }, error: null,
        }));
        supabase.auth.admin.getUserById.mockResolvedValue({
          data: { user: { email: 'anterior@ejemplo.com' } }, error: null,
        });
        supabase.auth.admin.updateUserById.mockResolvedValue({
          data: { user: null }, error: { code: codigo, message: 'Error informado por Supabase', status: 422 },
        });
        await expect(
          servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'otro@ejemplo.com' }),
        ).rejects.toThrow(ConflictException);
      },
    );
  });


  // ============================================================
  // AMPLIACIÓN: REGISTRO DE USUARIOS
  // ============================================================
  describe('crearUsuario', () => {
    const dto = {
      nombres: 'Ana',
      apellidos: 'Flores',
      correo: 'ana@ejemplo.com',
      codigo_rol: 'VENDEDOR',
      id_sucursal: 2,
    } as Parameters<UsuariosService['crearUsuario']>[0];

    it('rechaza un rol inexistente antes de enviar una invitación', async () => {
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: null, error: null }),
      );
      await expect(servicio.crearUsuario(dto)).rejects.toThrow(
        'El rol seleccionado no existe',
      );
      expect(supabase.auth.admin.inviteUserByEmail).not.toHaveBeenCalled();
    });

    it('controla fallos al consultar el rol', async () => {
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: null, error: { message: 'Sin conexión' } }),
      );
      await expect(servicio.crearUsuario(dto)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('rechaza una sucursal inactiva', async () => {
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_rol: 3 }, error: null }),
      );
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_sucursal: 2, activo: false, es_matriz: false }, error: null }),
      );
      await expect(servicio.crearUsuario(dto)).rejects.toThrow(
        'La sucursal seleccionada no está disponible',
      );
      expect(supabase.auth.admin.inviteUserByEmail).not.toHaveBeenCalled();
    });

    it('impide asignar un administrador fuera de Casa Matriz', async () => {
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_rol: 1 }, error: null }),
      );
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_sucursal: 2, activo: true, es_matriz: false }, error: null }),
      );
      await expect(servicio.crearUsuario({ ...dto, codigo_rol: 'ADMINISTRADOR' } as typeof dto))
        .rejects.toThrow('El administrador debe pertenecer a Casa Matriz');
      expect(supabase.auth.admin.inviteUserByEmail).not.toHaveBeenCalled();
    });

    it('rechaza el registro sin FRONTEND_URL', async () => {
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_rol: 3 }, error: null }),
      );
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_sucursal: 2, nombre: 'Sucursal 2', activo: true, es_matriz: false }, error: null }),
      );
      await expect(servicio.crearUsuario(dto)).rejects.toThrow(
        'No está configurada la URL del frontend',
      );
      expect(supabase.auth.admin.inviteUserByEmail).not.toHaveBeenCalled();
    });

    
    it.each(['email_exists', 'user_already_exists'])(
      'rechaza un correo duplicado con el código %s',
      async (codigo) => {
        obtenerConfiguracion.mockReturnValue('http://localhost:5173');

        supabase.from.mockReturnValueOnce(
          consultaSimulada({
            data: { id_rol: 3 },
            error: null,
          }),
        );

        supabase.from.mockReturnValueOnce(
          consultaSimulada({
            data: {
              id_sucursal: 2,
              nombre: 'Sucursal 2',
              activo: true,
              es_matriz: false,
            },
            error: null,
          }),
        );

        supabase.auth.admin.inviteUserByEmail.mockResolvedValue({
          data: { user: null },
          error: {
            code: codigo,
            message: 'Error informado por Supabase',
          },
        });

        await expect(
          servicio.crearUsuario(dto),
        ).rejects.toThrow(ConflictException);
        expect(supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
        expect(supabase.from).toHaveBeenCalledTimes(2);
      },
    );


    it('registra el perfil pendiente y solicita la invitación', async () => {
      obtenerConfiguracion.mockReturnValue('http://localhost:5173/');
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_rol: 3 }, error: null }),
      );
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_sucursal: 2, nombre: 'Sucursal 2', activo: true, es_matriz: false }, error: null }),
      );
      supabase.auth.admin.inviteUserByEmail.mockResolvedValue({
        data: { user: { id: ID_USUARIO } }, error: null,
      });
      const actualizacion = consultaSimulada({
        data: { id_usuario: ID_USUARIO }, error: null,
      });
      supabase.from.mockReturnValueOnce(actualizacion);
      const resultado = await servicio.crearUsuario(dto);
      expect(supabase.auth.admin.inviteUserByEmail).toHaveBeenCalledWith(
        dto.correo, { redirectTo: 'http://localhost:5173/activar-cuenta' },
      );
      expect(actualizacion.update).toHaveBeenCalledWith(expect.objectContaining({
        nombres: 'Ana', apellidos: 'Flores', id_rol: 3,
        id_sucursal: 2, activo: false, fecha_activacion: null,
      }));
      expect(resultado.usuario.estado).toBe('PENDIENTE_ACTIVACION');
      expect(supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
      expect(actualizacion.delete).not.toHaveBeenCalled();
      expect(supabase.from).toHaveBeenCalledTimes(3);
    });
  });

  // ============================================================
  // AMPLIACIÓN: CONSULTAR UN USUARIO
  // ============================================================
  describe('obtenerUsuario', () => {
    it('rechaza un usuario inexistente sin consultar Auth', async () => {
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: null, error: null }),
      );
      await expect(servicio.obtenerUsuario(ID_USUARIO)).rejects.toThrow(NotFoundException);
      expect(supabase.auth.admin.getUserById).not.toHaveBeenCalled();
    });

    it('informa error cuando no se puede consultar el correo de Auth', async () => {
      supabase.from.mockReturnValueOnce(
        consultaSimulada({ data: { id_usuario: ID_USUARIO }, error: null }),
      );
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: null }, error: { message: 'Error Auth' },
      });
      await expect(servicio.obtenerUsuario(ID_USUARIO)).rejects.toThrow(
        'No se pudo consultar el correo del usuario',
      );
    });

    it('devuelve el correo de Auth y normaliza las relaciones', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: {
        id_usuario: ID_USUARIO, nombres: 'Ana', apellidos: 'Flores',
        activo: true, fecha_activacion: '2026-11-01',
        rol: [{ codigo: 'VENDEDOR', nombre: 'Vendedor' }],
        sucursal: [{ id_sucursal: 2, nombre: 'Sucursal 2' }],
      }, error: null }));
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'ana@ejemplo.com' } }, error: null,
      });
      const resultado = await servicio.obtenerUsuario(ID_USUARIO);
      expect(resultado.usuario.correo).toBe('ana@ejemplo.com');
      expect(resultado.usuario.rol).toEqual({ codigo: 'VENDEDOR', nombre: 'Vendedor' });
      expect(resultado.usuario.estado).toBe('ACTIVO');
    });
  });

  // ============================================================
  // AMPLIACIÓN: SUCURSALES PARA FILTROS
  // ============================================================
  describe('listarSucursalesParaFiltro', () => {
    it('devuelve la lista ordenada de sucursales', async () => {
      const order = jest.fn().mockResolvedValue({
        data: [{ id_sucursal: 1, nombre: 'Casa Matriz' }], error: null,
      });
      const select = jest.fn().mockReturnValue({ order });
      supabase.from.mockReturnValueOnce({ select });
      const resultado = await servicio.listarSucursalesParaFiltro();
      expect(resultado.sucursales).toHaveLength(1);
      expect(order).toHaveBeenCalledWith('nombre', { ascending: true });
    });

    it('informa error cuando falla la consulta de sucursales', async () => {
      supabase.from.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          order: jest.fn().mockResolvedValue({ data: null, error: { message: 'DB' } }),
        }),
      });
      await expect(servicio.listarSucursalesParaFiltro()).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });

  // ============================================================
  // AMPLIACIÓN: RECUPERACIÓN ADMINISTRATIVA (REGLAS PREVIAS)
  // ============================================================
  describe('enviarRecuperacionUsuario', () => {
    it('rechaza un usuario inexistente', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: null }));
      await expect(servicio.enviarRecuperacionUsuario(ID_USUARIO))
        .rejects.toThrow(NotFoundException);
    });

    it('impide enviar recuperación a una cuenta inactiva', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: false, fecha_activacion: '2026-11-01' },
        error: null,
      }));
      await expect(servicio.enviarRecuperacionUsuario(ID_USUARIO))
        .rejects.toThrow(ConflictException);
      expect(supabase.auth.admin.getUserById).not.toHaveBeenCalled();
    });

    it('impide enviar recuperación a una cuenta pendiente de activación', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: false, fecha_activacion: null },
        error: null,
      }));
      await expect(servicio.enviarRecuperacionUsuario(ID_USUARIO))
        .rejects.toThrow('Solo se puede enviar recuperación a cuentas activas');
    });

    it('rechaza el envío cuando la identidad no contiene correo', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: true, fecha_activacion: '2026-11-01' },
        error: null,
      }));
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: null } }, error: null,
      });
      await expect(servicio.enviarRecuperacionUsuario(ID_USUARIO))
        .rejects.toThrow(InternalServerErrorException);
    });
  });

  // ============================================================
  // AMPLIACIÓN: RUTAS DE EDICIÓN Y MANEJO DE ERRORES
  // ============================================================
  describe('actualizarUsuario - escenarios adicionales', () => {
    const perfilBase = {
      id_usuario: ID_USUARIO,
      id_rol: 3,
      id_sucursal: 2,
      activo: true,
    };

    function prepararEdicion(
      perfil: Record<string, unknown> = perfilBase,
      admin: Record<string, unknown> | null = { id_rol: 1 },
    ) {
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: perfil, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: admin, error: null }));
    }

    it('controla un error al consultar el perfil antes de editar', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'Error de base de datos' },
      }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, { nombres: 'Ana' }))
        .rejects.toThrow('No se pudo consultar el usuario');
    });

    it('rechaza cuando no se puede verificar el rol administrador', async () => {
      prepararEdicion(perfilBase, null);
      await expect(servicio.actualizarUsuario(ID_USUARIO, { nombres: 'Ana' }))
        .rejects.toThrow('No se pudo verificar el rol administrador');
    });

    it('rechaza un código de rol inexistente', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: null }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, {
        codigo_rol: 'INEXISTENTE',
      } as unknown as Parameters<UsuariosService['actualizarUsuario']>[1]))
        .rejects.toThrow('El rol seleccionado no existe');
    });

    it('controla errores al buscar el rol de destino', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'Error DB' },
      }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, {
        codigo_rol: 'ENCARGADO',
      } as Parameters<UsuariosService['actualizarUsuario']>[1]))
        .rejects.toThrow('No se pudo verificar el rol seleccionado');
    });

    it('rechaza la asignación a una sucursal inactiva', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_sucursal: 4, activo: false, es_matriz: false }, error: null,
      }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, { id_sucursal: 4 }))
        .rejects.toThrow('La sucursal seleccionada no está disponible');
    });

    it('rechaza asignar administrador a una sucursal distinta de Casa Matriz', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_rol: 1 }, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_sucursal: 2, activo: true, es_matriz: false }, error: null,
      }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, {
        codigo_rol: 'ADMINISTRADOR',
      } as Parameters<UsuariosService['actualizarUsuario']>[1]))
        .rejects.toThrow('El administrador debe pertenecer a Casa Matriz');
    });

    it('controla error al consultar la sucursal de destino', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'Error DB' },
      }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, { id_sucursal: 3 }))
        .rejects.toThrow('No se pudo verificar la sucursal');
    });

    it('rechaza cambiar el rol si el usuario no tiene sucursal asignada', async () => {
      prepararEdicion({ ...perfilBase, id_sucursal: null });
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_rol: 2 }, error: null }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, {
        codigo_rol: 'ENCARGADO',
      } as Parameters<UsuariosService['actualizarUsuario']>[1]))
        .rejects.toThrow('El usuario debe tener una sucursal asignada');
    });

    it('permite actualizar únicamente nombres y apellidos', async () => {
      prepararEdicion();
      const consulta = consultaSimulada({
        data: {
          ...perfilBase,
          nombres: 'Ana', apellidos: 'Flores',
          fecha_activacion: '2026-11-01',
          rol: { codigo: 'VENDEDOR' },
          sucursal: { id_sucursal: 2 },
        }, error: null,
      });
      supabase.from.mockReturnValueOnce(consulta);
      const resultado = await servicio.actualizarUsuario(ID_USUARIO, {
        nombres: 'Ana', apellidos: 'Flores',
      });
      expect(consulta.update).toHaveBeenCalledWith({ nombres: 'Ana', apellidos: 'Flores' });
      expect(resultado.usuario.estado).toBe('ACTIVO');
      expect(resultado.mensaje).toBe('Usuario actualizado correctamente');
    });

    it('permite actualizar rol y sucursal conservando el UUID', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_rol: 2 }, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_sucursal: 3, activo: true, es_matriz: false }, error: null,
      }));
      const consulta = consultaSimulada({
        data: { ...perfilBase, id_rol: 2, id_sucursal: 3, activo: false, fecha_activacion: '2026-11-01' },
        error: null,
      });
      supabase.from.mockReturnValueOnce(consulta);
      const resultado = await servicio.actualizarUsuario(ID_USUARIO, {
        codigo_rol: 'ENCARGADO', id_sucursal: 3,
      } as Parameters<UsuariosService['actualizarUsuario']>[1]);
      expect(consulta.update).toHaveBeenCalledWith({ id_rol: 2, id_sucursal: 3 });
      expect(resultado.usuario.id_usuario).toBe(ID_USUARIO);
      expect(resultado.usuario.estado).toBe('INACTIVO');
    });

    it('controla fallos de PostgreSQL durante la actualización', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'No se pudo guardar' },
      }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, { apellidos: 'Flores' }))
        .rejects.toThrow('No se pudo actualizar el usuario');
    });

    it('detecta si el usuario desaparece antes de guardar', async () => {
      prepararEdicion();
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: null }));
      await expect(servicio.actualizarUsuario(ID_USUARIO, { apellidos: 'Flores' }))
        .rejects.toThrow('El usuario ya no existe');
    });

    it('permite cambiar el rol de un administrador cuando hay dos activos', async () => {
      prepararEdicion({ ...perfilBase, id_rol: 1 });
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_rol: 3 }, error: null }));
      const conteo = consultaSimulada({ count: 2, error: null });
      conteo.eq.mockImplementation((campo: string) =>
        campo === 'activo' ? Promise.resolve({ count: 2, error: null }) : conteo,
      );
      supabase.from.mockReturnValueOnce(conteo);
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_sucursal: 2, activo: true, es_matriz: false }, error: null,
      }));
      const cambio = consultaSimulada({
        data: { ...perfilBase, id_rol: 3, fecha_activacion: '2026-11-01' }, error: null,
      });
      supabase.from.mockReturnValueOnce(cambio);
      const resultado = await servicio.actualizarUsuario(ID_USUARIO, {
        codigo_rol: 'VENDEDOR',
      } as Parameters<UsuariosService['actualizarUsuario']>[1]);
      expect(resultado.usuario.estado).toBe('ACTIVO');
      expect(cambio.update).toHaveBeenCalledWith({ id_rol: 3 });
    });

    it('controla el error al contar administradores activos', async () => {
      prepararEdicion({ ...perfilBase, id_rol: 1 });
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_rol: 3 }, error: null }));
      const conteo = consultaSimulada({ count: null, error: null });
      conteo.eq.mockImplementation((campo: string) =>
        campo === 'activo' ? Promise.resolve({ count: null, error: { message: 'Error de conteo' } }) : conteo,
      );
      supabase.from.mockReturnValueOnce(conteo);
      await expect(servicio.actualizarUsuario(ID_USUARIO, {
        codigo_rol: 'VENDEDOR',
      } as Parameters<UsuariosService['actualizarUsuario']>[1]))
        .rejects.toThrow('No se pudo comprobar la cantidad de administradores');
    });
  });

  describe('crearUsuario - errores posteriores a validación', () => {
    const dto = {
      nombres: 'Ana', apellidos: 'Flores', correo: 'ana@ejemplo.com',
      codigo_rol: 'VENDEDOR', id_sucursal: 2,
    } as Parameters<UsuariosService['crearUsuario']>[0];

    function prepararRegistro() {
      obtenerConfiguracion.mockReturnValue('http://localhost:5173');
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_rol: 3 }, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_sucursal: 2, nombre: 'Sucursal 2', activo: true, es_matriz: false }, error: null,
      }));
    }

    it('controla fallo al consultar la sucursal', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: { id_rol: 3 }, error: null }));
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'Error de consulta' },
      }));
      await expect(servicio.crearUsuario(dto))
        .rejects.toThrow('No se pudo verificar la sucursal');
    });

    it('controla error no duplicado al enviar una invitación', async () => {
      prepararRegistro();

      supabase.auth.admin.inviteUserByEmail.mockResolvedValue({
        data: { user: null },
        error: {
          code: 'unexpected_failure',
          message: 'SMTP no disponible',
        },
      });

      await expect(servicio.crearUsuario(dto))
        .rejects.toThrow('No se pudo procesar la invitación');
      expect(supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
      expect(supabase.from).toHaveBeenCalledTimes(2);
    });

    it('rechaza una invitación que no devuelve identidad', async () => {
      prepararRegistro();
      supabase.auth.admin.inviteUserByEmail.mockResolvedValue({
        data: { user: null }, error: null,
      });
      await expect(servicio.crearUsuario(dto))
        .rejects.toThrow('Supabase no devolvió el usuario invitado');
      expect(supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
      expect(supabase.from).toHaveBeenCalledTimes(2);
    });

    function prepararRegistroIncompleto(errorPerfil: unknown = { message: 'Error al actualizar perfil' }) {
      prepararRegistro();
      supabase.auth.admin.inviteUserByEmail.mockResolvedValue({
        data: { user: { id: ID_USUARIO } }, error: null,
      });
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: errorPerfil,
      }));
    }

    function prepararEliminacionPerfil(data: unknown = { id_usuario: ID_USUARIO }, error: unknown = null) {
      const eliminacion = consultaSimulada({ data, error });
      supabase.from.mockReturnValueOnce(eliminacion);
      return eliminacion;
    }

    it('revierte el registro si falla la actualización del perfil después de invitar', async () => {
      prepararRegistroIncompleto();
      const eliminacion = prepararEliminacionPerfil();
      supabase.auth.admin.deleteUser.mockResolvedValue({ data: {}, error: null });

      await expect(servicio.crearUsuario(dto)).rejects.toThrow(
        'No se pudo completar el registro del usuario. Los cambios fueron revertidos. Intente nuevamente.',
      );
      expect(supabase.from).toHaveBeenNthCalledWith(4, 'usuarios');
      expect(eliminacion.delete).toHaveBeenCalledTimes(1);
      expect(supabase.auth.admin.deleteUser).toHaveBeenCalledTimes(1);
      expect(supabase.auth.admin.deleteUser).toHaveBeenCalledWith(ID_USUARIO, false);
      expect(eliminacion.maybeSingle.mock.invocationCallOrder[0])
        .toBeLessThan(supabase.auth.admin.deleteUser.mock.invocationCallOrder[0]);
    });

    it('revierte el registro si la actualización no devuelve el perfil', async () => {
      prepararRegistroIncompleto(null);
      prepararEliminacionPerfil();
      supabase.auth.admin.deleteUser.mockResolvedValue({ data: {}, error: null });

      await expect(servicio.crearUsuario(dto)).rejects.toThrow('Los cambios fueron revertidos');
      expect(supabase.auth.admin.deleteUser).toHaveBeenCalledWith(ID_USUARIO, false);
    });

    it('no elimina la identidad si falla la eliminación del perfil', async () => {
      prepararRegistroIncompleto();
      prepararEliminacionPerfil(null, { message: 'Error al eliminar perfil' });

      await expect(servicio.crearUsuario(dto)).rejects.toThrow(
        'No se pudo completar ni revertir el registro del usuario. Requiere revisión administrativa.',
      );
      expect(supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
    });

    it('no elimina la identidad si ningún perfil cumple los filtros de reversión', async () => {
      prepararRegistroIncompleto();
      prepararEliminacionPerfil(null);

      await expect(servicio.crearUsuario(dto)).rejects.toThrow('Requiere revisión administrativa');
      expect(supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
    });

    it('informa si falla la eliminación de la identidad después de eliminar el perfil', async () => {
      prepararRegistroIncompleto();
      const eliminacion = prepararEliminacionPerfil();
      supabase.auth.admin.deleteUser.mockResolvedValue({
        data: null, error: { message: 'Error al eliminar identidad' },
      });

      await expect(servicio.crearUsuario(dto)).rejects.toThrow('Requiere revisión administrativa');
      expect(eliminacion.delete).toHaveBeenCalledTimes(1);
      expect(supabase.auth.admin.deleteUser).toHaveBeenCalledWith(ID_USUARIO, false);
    });

    it('controla una excepción inesperada durante la eliminación del perfil', async () => {
      prepararRegistroIncompleto();
      const eliminacion = prepararEliminacionPerfil();
      eliminacion.maybeSingle.mockRejectedValueOnce(new Error('Conexión interrumpida'));

      await expect(servicio.crearUsuario(dto)).rejects.toThrow('Requiere revisión administrativa');
      expect(supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
    });

    it('controla una excepción inesperada durante la eliminación de la identidad', async () => {
      prepararRegistroIncompleto();
      prepararEliminacionPerfil();
      supabase.auth.admin.deleteUser.mockRejectedValueOnce(new Error('Conexión interrumpida'));

      await expect(servicio.crearUsuario(dto)).rejects.toThrow('Requiere revisión administrativa');
      expect(supabase.auth.admin.deleteUser).toHaveBeenCalledWith(ID_USUARIO, false);
    });

    it('limita la eliminación al UUID invitado y al perfil inicial incompleto', async () => {
      prepararRegistroIncompleto();
      const eliminacion = prepararEliminacionPerfil();
      supabase.auth.admin.deleteUser.mockResolvedValue({ data: {}, error: null });

      await expect(servicio.crearUsuario(dto)).rejects.toThrow(InternalServerErrorException);
      expect(eliminacion.eq.mock.calls).toEqual([
        ['id_usuario', ID_USUARIO],
        ['activo', false],
      ]);
      expect(eliminacion.is.mock.calls).toEqual([
        ['fecha_activacion', null],
        ['id_rol', null],
        ['id_sucursal', null],
      ]);
      expect(eliminacion.select).toHaveBeenCalledWith('id_usuario');
      expect(eliminacion.maybeSingle).toHaveBeenCalledTimes(1);
      expect(supabase.auth.admin.deleteUser).toHaveBeenCalledWith(ID_USUARIO, false);
    });
  });

  describe('cambiarCorreoUsuario - respuestas inesperadas', () => {
    function prepararCorreo() {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, fecha_activacion: '2026-11-01' }, error: null,
      }));
    }
    it('rechaza un perfil inexistente', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({ data: null, error: null }));
      await expect(servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }))
        .rejects.toThrow(NotFoundException);
    });
    it('controla fallo al consultar el perfil', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'Error' },
      }));
      await expect(servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }))
        .rejects.toThrow('No se pudo comprobar el usuario');
    });
    it('controla fallo al consultar el correo actual', async () => {
      prepararCorreo();
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: null }, error: { message: 'Error Auth' },
      });
      await expect(servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }))
        .rejects.toThrow('No se pudo consultar el correo actual');
    });
    it('controla error inesperado al actualizar correo', async () => {
      prepararCorreo();
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'anterior@ejemplo.com' } }, error: null,
      });
      supabase.auth.admin.updateUserById.mockResolvedValue({
        data: { user: null }, error: { code: 'unexpected_failure', message: 'Servicio no disponible', status: 503 },
      });
      await expect(servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }))
        .rejects.toThrow(BadGatewayException);
    });
    it('no clasifica un error 422 de validación como correo duplicado', async () => {
      prepararCorreo();
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'anterior@ejemplo.com' } }, error: null,
      });
      supabase.auth.admin.updateUserById.mockResolvedValue({
        data: { user: null },
        error: { code: 'validation_failed', message: 'Invalid email format', status: 422 },
      });
      await expect(servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }))
        .rejects.toThrow(BadGatewayException);
    });

    it('no identifica duplicidad únicamente por el mensaje de error', async () => {
      prepararCorreo();
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'anterior@ejemplo.com' } }, error: null,
      });
      supabase.auth.admin.updateUserById.mockResolvedValue({
        data: { user: null },
        error: { message: 'Email already registered', status: 422 },
      });
      await expect(servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }))
        .rejects.toThrow(BadGatewayException);
    });

    it('rechaza una respuesta que no confirma el nuevo correo', async () => {
      prepararCorreo();
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'anterior@ejemplo.com' } }, error: null,
      });
      supabase.auth.admin.updateUserById.mockResolvedValue({
        data: { user: { email: 'anterior@ejemplo.com' } }, error: null,
      });
      await expect(servicio.cambiarCorreoUsuario(ID_USUARIO, { correo: 'nuevo@ejemplo.com' }))
        .rejects.toThrow('No se pudo confirmar el cambio de correo');
    });
  });

  describe('otros casos de lectura y estado', () => {
    it('controla error de BD al consultar un usuario específico', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'BD no disponible' },
      }));
      await expect(servicio.obtenerUsuario(ID_USUARIO)).rejects.toThrow(
        'No se pudo consultar el usuario',
      );
    });
    it('devuelve PENDIENTE_ACTIVACION cuando falta activación inicial', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: false, fecha_activacion: null,
          nombres: 'Ana', apellidos: 'Flores', rol: { codigo: 'VENDEDOR' },
          sucursal: { id_sucursal: 2 } }, error: null,
      }));
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'ana@ejemplo.com' } }, error: null,
      });
      const resultado = await servicio.obtenerUsuario(ID_USUARIO);
      expect(resultado.usuario.estado).toBe('PENDIENTE_ACTIVACION');
    });
    it('controla error de BD antes de cambiar el estado', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'BD no disponible' },
      }));
      await expect(servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: false }))
        .rejects.toThrow('No se pudo consultar el usuario');
    });
    it('controla error general al actualizar el estado', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: true, fecha_activacion: '2026-11-01', id_rol: 3 },
        error: null,
      }));
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'Error de conexión' },
      }));
      await expect(servicio.cambiarEstadoUsuario(ID_USUARIO, { activo: false }))
        .rejects.toThrow('No se pudo cambiar el estado del usuario');
    });
    it('devuelve lista vacía cuando no existen sucursales', async () => {
      const order = jest.fn().mockResolvedValue({ data: null, error: null });
      supabase.from.mockReturnValueOnce({ select: jest.fn().mockReturnValue({ order }) });
      const resultado = await servicio.listarSucursalesParaFiltro();
      expect(resultado.sucursales).toEqual([]);
    });
    it('rechaza recuperación administrativa si falla la consulta de la cuenta', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: null, error: { message: 'BD no disponible' },
      }));
      await expect(servicio.enviarRecuperacionUsuario(ID_USUARIO))
        .rejects.toThrow('No se pudo consultar la cuenta');
    });
    it('rechaza recuperación sin las variables de entorno requeridas', async () => {
      supabase.from.mockReturnValueOnce(consultaSimulada({
        data: { id_usuario: ID_USUARIO, activo: true, fecha_activacion: '2026-11-01' }, error: null,
      }));
      supabase.auth.admin.getUserById.mockResolvedValue({
        data: { user: { email: 'ana@ejemplo.com' } }, error: null,
      });
      await expect(servicio.enviarRecuperacionUsuario(ID_USUARIO))
        .rejects.toThrow('La recuperación no está configurada');
    });
  });

});
