
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';

import { SupabaseService } from '../supabase/supabase.service';

import { ConsultarUsuariosDto } from './dto/consultar-usuarios.dto';

import {
  CodigoRol,
  CrearUsuarioDto,
} from './dto/crear-usuario.dto';

import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';

import { CambiarEstadoUsuarioDto } from './dto/cambiar-estado-usuario.dto';
import { CambiarCorreoUsuarioDto } from './dto/cambiar-correo-usuario.dto';

@Injectable()
export class UsuariosService {
  private readonly logger = new Logger(UsuariosService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly configService: ConfigService,
  ) {}

  private esErrorCorreoDuplicado(codigo?: string): boolean {
    return codigo === 'email_exists' || codigo === 'user_already_exists';
  }

  private async revertirRegistroUsuario(
    idUsuario: string,
  ): Promise<boolean> {
    try {
      const supabase = this.supabaseService.getClient();

      // Eliminar exclusivamente el perfil inicial incompleto.
      const { data: perfilEliminado, error: errorPerfil } =
        await supabase
          .from('usuarios')
          .delete()
          .eq('id_usuario', idUsuario)
          .eq('activo', false)
          .is('fecha_activacion', null)
          .is('id_rol', null)
          .is('id_sucursal', null)
          .select('id_usuario')
          .maybeSingle();

      if (errorPerfil || !perfilEliminado) {
        this.logger.error(
          `No se pudo revertir el perfil del usuario ${idUsuario}: ${
            errorPerfil?.message ??
            'El perfil no existe o no cumple las condiciones de reversión'
          }`,
        );

        return false;
      }

      // La FK ON DELETE RESTRICT exige eliminar primero el perfil.
      const { error: errorIdentidad } =
        await supabase.auth.admin.deleteUser(idUsuario, false);

      if (errorIdentidad) {
        this.logger.error(
          `No se pudo revertir la identidad del usuario ${idUsuario}: ${errorIdentidad.message}`,
        );

        return false;
      }

      this.logger.log(
        `Registro incompleto del usuario ${idUsuario} revertido correctamente`,
      );

      return true;
    } catch (error) {
      this.logger.error(
        `Error inesperado al revertir el registro del usuario ${idUsuario}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      return false;
    }
  }

  // ============================================================
  // 1. LISTAR USUARIOS
  // ============================================================

  
  async listarUsuarios(filtros: ConsultarUsuariosDto) {
    // ==========================================================
    // 1. EJECUTAR CONSULTA SEGURA EN POSTGRESQL
    // ==========================================================

    const supabase = this.supabaseService.getClient();

    const { data, error } = await supabase.rpc(
      'clv_consultar_usuarios',
      {
        p_pagina: filtros.pagina,
        p_limite: filtros.limite,
        p_busqueda: filtros.busqueda ?? null,
        p_codigo_rol: filtros.codigo_rol ?? null,
        p_id_sucursal: filtros.id_sucursal ?? null,
        p_estado: filtros.estado ?? null,
      },
    );

    // ==========================================================
    // 2. CONTROLAR ERRORES DE LA CONSULTA
    // ==========================================================

    if (error) {
      this.logger.error(
        `Error al consultar usuarios: ${error.message}`,
      );

      throw new InternalServerErrorException(
        'No se pudo consultar la lista de usuarios',
      );
    }

    // ==========================================================
    // 3. VERIFICAR EL FORMATO DE RESPUESTA
    // ==========================================================

    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      !Array.isArray(data.usuarios) ||
      !data.paginacion
    ) {
      this.logger.error(
        'La consulta de usuarios devolvió un formato inválido',
      );

      throw new InternalServerErrorException(
        'La consulta de usuarios devolvió una respuesta inválida',
      );
    }

    // ==========================================================
    // 4. DEVOLVER LOS DATOS REALES AL CONTROLADOR
    // ==========================================================

    return data;
  }

  // ============================================================
  // CONSULTAR UN USUARIO PARA EDICIÓN
  // ============================================================

  async obtenerUsuario(idUsuario: string) {
    const supabase = this.supabaseService.getClient();

    // 1. Consultar el perfil y sus relaciones.
    const { data: usuario, error } = await supabase
      .from('usuarios')
      .select(`
        id_usuario,
        nombres,
        apellidos,
        activo,
        fecha_activacion,
        rol:roles (
          codigo,
          nombre
        ),
        sucursal:sucursales (
          id_sucursal,
          nombre
        )
      `)
      .eq('id_usuario', idUsuario)
      .maybeSingle();

    if (error) {
      this.logger.error(
        `Error al consultar usuario ${idUsuario}: ${error.message}`,
      );

      throw new InternalServerErrorException(
        'No se pudo consultar el usuario',
      );
    }

    if (!usuario) {
      throw new NotFoundException(
        'El usuario no existe',
      );
    }

    // 2. Consultar el correo desde Supabase Auth.
    const {
      data: identidad,
      error: errorAuth,
    } = await supabase.auth.admin.getUserById(
      idUsuario,
    );

    if (errorAuth || !identidad.user) {
      this.logger.error(
        `No se pudo consultar la identidad ${idUsuario}: ${errorAuth?.message ?? 'Usuario no encontrado'}`,
      );

      throw new InternalServerErrorException(
        'No se pudo consultar el correo del usuario',
      );
    }

    const rol = Array.isArray(usuario.rol)
      ? usuario.rol[0]
      : usuario.rol;

    const sucursal = Array.isArray(usuario.sucursal)
      ? usuario.sucursal[0]
      : usuario.sucursal;

    // 3. Devolver solamente la información necesaria.
    return {
      usuario: {
        id_usuario: usuario.id_usuario,
        nombres: usuario.nombres,
        apellidos: usuario.apellidos,
        correo: identidad.user.email ?? '',
        rol,
        sucursal,
        estado: usuario.activo
          ? 'ACTIVO'
          : usuario.fecha_activacion
            ? 'INACTIVO'
            : 'PENDIENTE_ACTIVACION',
      },
    };
  }



  // ============================================================
  // 2. REGISTRAR USUARIO Y SOLICITAR INVITACIÓN
  // ============================================================

  async crearUsuario(dto: CrearUsuarioDto) {
    const supabase = this.supabaseService.getClient();

    // 1. Verificar que el rol exista.
    const { data: rol, error: errorRol } = await supabase
      .from('roles')
      .select('id_rol, codigo')
      .eq('codigo', dto.codigo_rol)
      .maybeSingle();

    if (errorRol) {
      throw new InternalServerErrorException(
        'No se pudo verificar el rol',
      );
    }

    if (!rol) {
      throw new BadRequestException(
        'El rol seleccionado no existe',
      );
    }

    // 2. Verificar que la sucursal exista y esté activa.
    const { data: sucursal, error: errorSucursal } =
      await supabase
        .from('sucursales')
        .select('id_sucursal, nombre, activo, es_matriz')
        .eq('id_sucursal', dto.id_sucursal)
        .maybeSingle();

    if (errorSucursal) {
      throw new InternalServerErrorException(
        'No se pudo verificar la sucursal',
      );
    }

    if (!sucursal || !sucursal.activo) {
      throw new BadRequestException(
        'La sucursal seleccionada no está disponible',
      );
    }

    // 3. Los administradores deben pertenecer a Casa Matriz.
    if (
      dto.codigo_rol === CodigoRol.ADMINISTRADOR &&
      !sucursal.es_matriz
    ) {
      throw new BadRequestException(
        'El administrador debe pertenecer a Casa Matriz',
      );
    }

    // 4. Obtener la URL del frontend.
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL');

    if (!frontendUrl) {
      throw new InternalServerErrorException(
        'No está configurada la URL del frontend',
      );
    }

    const redirectTo =
      `${frontendUrl.replace(/\/$/, '')}/activar-cuenta`;

    // 5. Crear identidad en Supabase Auth
    // y solicitar el envío de invitación.
    const { data: invitacion, error: errorInvitacion } =
      await supabase.auth.admin.inviteUserByEmail(
        dto.correo,
        { redirectTo },
      );

    
    if (errorInvitacion) {
      if (this.esErrorCorreoDuplicado(errorInvitacion.code)) {
        throw new ConflictException(
          'El correo ya está registrado',
        );
      }

      this.logger.error(
        `Error al invitar usuario: ${errorInvitacion.message}`,
      );

      throw new BadGatewayException(
        'No se pudo procesar la invitación',
      );
    }


    if (!invitacion.user) {
      throw new BadGatewayException(
        'Supabase no devolvió el usuario invitado',
      );
    }

    // 6. Completar el perfil generado por
    // el trigger asociado a auth.users.
    const { data: perfil, error: errorPerfil } =
      await supabase
        .from('usuarios')
        .update({
          nombres: dto.nombres,
          apellidos: dto.apellidos,
          id_rol: rol.id_rol,
          id_sucursal: sucursal.id_sucursal,
          activo: false,
          fecha_activacion: null,
        })
        .eq('id_usuario', invitacion.user.id)
        .select('id_usuario')
        .single();

    if (errorPerfil || !perfil) {
      this.logger.error(
        `No se pudo completar el perfil del usuario ${invitacion.user.id}: ${errorPerfil?.message ?? 'Sin datos devueltos'}`,
      );

      const registroRevertido =
        await this.revertirRegistroUsuario(invitacion.user.id);

      if (!registroRevertido) {
        throw new InternalServerErrorException(
          'No se pudo completar ni revertir el registro del usuario. Requiere revisión administrativa.',
        );
      }

      throw new InternalServerErrorException(
        'No se pudo completar el registro del usuario. Los cambios fueron revertidos. Intente nuevamente.',
      );
    }

    // 7. Devolver el resultado sin credenciales.
    return {
      mensaje: 'Usuario registrado e invitación solicitada',
      usuario: {
        id_usuario: perfil.id_usuario,
        correo: dto.correo,
        nombres: dto.nombres,
        apellidos: dto.apellidos,
        rol: dto.codigo_rol,
        sucursal: sucursal.nombre,
        estado: 'PENDIENTE_ACTIVACION',
      },
    };
  }

  // ============================================================
  // 3. MODIFICAR USUARIO
  // ============================================================

  async actualizarUsuario(
    idUsuario: string,
    dto: ActualizarUsuarioDto,
  ) {
    const supabase = this.supabaseService.getClient();

    // 1. Verificar que existan campos para modificar.
    const hayCambios = Object.values(dto).some(
      (valor) => valor !== undefined,
    );

    if (!hayCambios) {
      throw new BadRequestException(
        'Debe proporcionar al menos un campo para modificar',
      );
    }

    // 2. Consultar el usuario actual.
    const { data: usuarioActual, error: errorUsuario } =
      await supabase
        .from('usuarios')
        .select('id_usuario, id_rol, id_sucursal, activo')
        .eq('id_usuario', idUsuario)
        .maybeSingle();

    if (errorUsuario) {
      throw new InternalServerErrorException(
        'No se pudo consultar el usuario',
      );
    }

    if (!usuarioActual) {
      throw new NotFoundException(
        'El usuario no existe',
      );
    }

    // 3. Identificar el rol de administrador.
    const { data: rolAdministrador, error: errorAdmin } =
      await supabase
        .from('roles')
        .select('id_rol')
        .eq('codigo', CodigoRol.ADMINISTRADOR)
        .single();

    if (errorAdmin || !rolAdministrador) {
      throw new InternalServerErrorException(
        'No se pudo verificar el rol administrador',
      );
    }

    // 4. Determinar el rol final.
    let idRolFinal: number | null = usuarioActual.id_rol;

    if (dto.codigo_rol !== undefined) {
      const { data: nuevoRol, error: errorRol } =
        await supabase
          .from('roles')
          .select('id_rol')
          .eq('codigo', dto.codigo_rol)
          .maybeSingle();

      if (errorRol) {
        throw new InternalServerErrorException(
          'No se pudo verificar el rol seleccionado',
        );
      }

      if (!nuevoRol) {
        throw new BadRequestException(
          'El rol seleccionado no existe',
        );
      }

      idRolFinal = nuevoRol.id_rol;
    }

    // 5. Evitar cambiar el rol del último
    // administrador activo.
    const pierdeRolAdministrador =
      usuarioActual.activo &&
      usuarioActual.id_rol === rolAdministrador.id_rol &&
      idRolFinal !== rolAdministrador.id_rol;

    if (pierdeRolAdministrador) {
      const { count, error: errorConteo } =
        await supabase
          .from('usuarios')
          .select('id_usuario', {
            count: 'exact',
            head: true,
          })
          .eq('id_rol', rolAdministrador.id_rol)
          .eq('activo', true);

      if (errorConteo) {
        throw new InternalServerErrorException(
          'No se pudo comprobar la cantidad de administradores',
        );
      }

      if (count === null || count <= 1) {
        throw new BadRequestException(
          'No se puede cambiar el rol del último administrador activo',
        );
      }
    }

    // 6. Determinar la sucursal final.
    const idSucursalFinal =
      dto.id_sucursal !== undefined
        ? dto.id_sucursal
        : usuarioActual.id_sucursal;

    const cambiaAsignacion =
      dto.codigo_rol !== undefined ||
      dto.id_sucursal !== undefined;

    // 7. Verificar rol y sucursal cuando
    // se modifica cualquiera de ellos.
    if (cambiaAsignacion) {
      if (idRolFinal === null) {
        throw new BadRequestException(
          'El usuario debe tener un rol asignado',
        );
      }

      if (idSucursalFinal === null) {
        throw new BadRequestException(
          'El usuario debe tener una sucursal asignada',
        );
      }

      const { data: sucursal, error: errorSucursal } =
        await supabase
          .from('sucursales')
          .select('id_sucursal, activo, es_matriz')
          .eq('id_sucursal', idSucursalFinal)
          .maybeSingle();

      if (errorSucursal) {
        throw new InternalServerErrorException(
          'No se pudo verificar la sucursal',
        );
      }

      if (!sucursal || !sucursal.activo) {
        throw new BadRequestException(
          'La sucursal seleccionada no está disponible',
        );
      }

      if (
        idRolFinal === rolAdministrador.id_rol &&
        !sucursal.es_matriz
      ) {
        throw new BadRequestException(
          'El administrador debe pertenecer a Casa Matriz',
        );
      }
    }

    // 8. Construir los cambios recibidos.
    const cambios: {
      nombres?: string;
      apellidos?: string;
      id_rol?: number;
      id_sucursal?: number;
    } = {};

    if (dto.nombres !== undefined) {
      cambios.nombres = dto.nombres;
    }

    if (dto.apellidos !== undefined) {
      cambios.apellidos = dto.apellidos;
    }

    if (dto.codigo_rol !== undefined) {
      if (idRolFinal === null) {
        throw new BadRequestException(
          'El rol seleccionado no es válido',
        );
      }

      cambios.id_rol = idRolFinal;
    }

    if (dto.id_sucursal !== undefined) {
      cambios.id_sucursal = dto.id_sucursal;
    }

    // 9. Actualizar el perfil.
    const { data: actualizado, error: errorActualizar } =
      await supabase
        .from('usuarios')
        .update(cambios)
        .eq('id_usuario', idUsuario)
        .select(`
          id_usuario,
          nombres,
          apellidos,
          activo,
          fecha_activacion,
          rol:roles (
            codigo,
            nombre
          ),
          sucursal:sucursales (
            id_sucursal,
            nombre
          )
        `)
        .maybeSingle();

    if (errorActualizar) {
      this.logger.error(
        `Error al actualizar usuario ${idUsuario}: ${errorActualizar.message}`,
      );

      throw new InternalServerErrorException(
        'No se pudo actualizar el usuario',
      );
    }

    if (!actualizado) {
      throw new NotFoundException(
        'El usuario ya no existe',
      );
    }

    // 10. Devolver el resultado actualizado.
    return {
      mensaje: 'Usuario actualizado correctamente',
      usuario: {
        ...actualizado,
        estado: actualizado.activo
          ? 'ACTIVO'
          : actualizado.fecha_activacion
            ? 'INACTIVO'
            : 'PENDIENTE_ACTIVACION',
      },
    };
  }

  // ============================================================
  // 4. DESACTIVAR Y REACTIVAR USUARIOS
  // ============================================================

  async cambiarEstadoUsuario(
    idUsuario: string,
    dto: CambiarEstadoUsuarioDto,
  ) {
    const supabase = this.supabaseService.getClient();

    // 1. Consultar el usuario actual.
    const { data: usuarioActual, error: errorUsuario } =
      await supabase
        .from('usuarios')
        .select(`
          id_usuario,
          activo,
          fecha_activacion,
          id_rol,
          id_sucursal
        `)
        .eq('id_usuario', idUsuario)
        .maybeSingle();

    if (errorUsuario) {
      throw new InternalServerErrorException(
        'No se pudo consultar el usuario',
      );
    }

    if (!usuarioActual) {
      throw new NotFoundException(
        'El usuario no existe',
      );
    }

    // 2. Impedir cambios administrativos de estado
    // en cuentas que aún no completaron su activación.
    if (!usuarioActual.fecha_activacion) {
      throw new ConflictException(
        'La cuenta está pendiente de activación',
      );
    }

    // 3. Evitar aplicar nuevamente el mismo estado.
    if (usuarioActual.activo === dto.activo) {
      throw new ConflictException(
        dto.activo
          ? 'El usuario ya se encuentra activo'
          : 'El usuario ya se encuentra inactivo',
      );
    }

    // 4. Verificar la sucursal antes de reactivar la cuenta.
    if (dto.activo) {
      if (usuarioActual.id_sucursal == null) {
        throw new ConflictException(
          'El usuario debe tener una sucursal activa asignada',
        );
      }

      const { data: sucursal, error: errorSucursal } =
        await supabase
          .from('sucursales')
          .select('id_sucursal, activo')
          .eq('id_sucursal', usuarioActual.id_sucursal)
          .maybeSingle();

      if (errorSucursal) {
        throw new InternalServerErrorException(
          'No se pudo verificar la sucursal',
        );
      }

      if (!sucursal || !sucursal.activo) {
        throw new ConflictException(
          'No se puede reactivar al usuario porque su sucursal está inactiva o no está disponible. Asígnelo a una sucursal activa o reactive primero la sucursal.',
        );
      }
    }

    // 5. Actualizar el estado del usuario.
    // La protección del último administrador
    // se refuerza mediante un trigger en PostgreSQL.
    const { data: actualizado, error: errorActualizar } =
      await supabase
        .from('usuarios')
        .update({
          activo: dto.activo,
        })
        .eq('id_usuario', idUsuario)
        .eq('activo', usuarioActual.activo)
        .select(`
          id_usuario,
          nombres,
          apellidos,
          activo,
          fecha_activacion,
          rol:roles (
            codigo,
            nombre
          ),
          sucursal:sucursales (
            id_sucursal,
            nombre
          )
        `)
        .maybeSingle();

    if (errorActualizar) {
      // La sucursal pudo desactivarse después de la consulta previa.
      if (
        dto.activo &&
        errorActualizar.code === '23514' &&
        errorActualizar.message.includes(
          'No se puede asignar o habilitar un usuario en una sucursal inactiva o inexistente',
        )
      ) {
        throw new ConflictException(
          'No se puede reactivar al usuario porque su sucursal está inactiva o no está disponible. Asígnelo a una sucursal activa o reactive primero la sucursal.',
        );
      }

      const esUltimoAdministrador =
        errorActualizar.message.includes(
          'No se puede desactivar o cambiar el rol del último administrador activo',
        );

      if (esUltimoAdministrador) {
        throw new BadRequestException(
          'No se puede desactivar al último administrador activo',
        );
      }

      this.logger.error(
        `Error al cambiar el estado del usuario ${idUsuario}: ${errorActualizar.message}`,
      );

      throw new InternalServerErrorException(
        'No se pudo cambiar el estado del usuario',
      );
    }

    // 6. Detectar cambios concurrentes.
    if (!actualizado) {
      throw new ConflictException(
        'El estado del usuario cambió durante la operación. Intente nuevamente.',
      );
    }

    // 7. Devolver el estado actualizado.
    return {
      mensaje: dto.activo
        ? 'Usuario reactivado correctamente'
        : 'Usuario desactivado correctamente',
      usuario: {
        ...actualizado,
        estado: actualizado.activo
          ? 'ACTIVO'
          : 'INACTIVO',
      },
    };
  }


  // ============================================================
  // CAMBIO ADMINISTRATIVO DIRECTO DE CORREO
  // ============================================================

  async cambiarCorreoUsuario(
    idUsuario: string,
    dto: CambiarCorreoUsuarioDto,
  ) {
    const supabase = this.supabaseService.getClient();
    const correoNuevo = dto.correo.trim().toLowerCase();

    // No modificar cuentas que todavía dependen del enlace
    // de invitación inicial: el correo original se usa para
    // completar el proceso de activación.
    const { data: perfil, error: errorPerfil } = await supabase
      .from('usuarios')
      .select('id_usuario, fecha_activacion')
      .eq('id_usuario', idUsuario)
      .maybeSingle();

    if (errorPerfil) {
      throw new InternalServerErrorException(
        'No se pudo comprobar el usuario',
      );
    }

    if (!perfil) {
      throw new NotFoundException('El usuario no existe');
    }

    if (!perfil.fecha_activacion) {
      throw new ConflictException(
        'La cuenta aún está pendiente de activación. Complete la invitación antes de cambiar el correo.',
      );
    }

    const { data: actual, error: errorActual } =
      await supabase.auth.admin.getUserById(idUsuario);

    if (errorActual || !actual.user) {
      throw new InternalServerErrorException(
        'No se pudo consultar el correo actual',
      );
    }

    const correoAnterior = actual.user.email ?? '';

    if (correoAnterior.toLowerCase() === correoNuevo) {
      throw new ConflictException(
        'El nuevo correo debe ser diferente del actual',
      );
    }

    // Supabase Auth aplica la unicidad de correos. No se
    // consulta auth.users directamente desde el frontend.
    const { data: resultado, error: errorCambio } =
      await supabase.auth.admin.updateUserById(idUsuario, {
        email: correoNuevo,
        email_confirm: true,
      });

    if (errorCambio) {
      if (this.esErrorCorreoDuplicado(errorCambio.code)) {
        throw new ConflictException(
          'El nuevo correo ya está registrado o no está disponible',
        );
      }

      this.logger.error(
        `Error al cambiar correo de ${idUsuario}: ${errorCambio.message}`,
      );
      throw new BadGatewayException(
        'Supabase Auth no pudo actualizar el correo',
      );
    }

    if (!resultado.user ||
        resultado.user.email?.toLowerCase() !== correoNuevo) {
      this.logger.error(
        `Supabase no confirmó el correo actualizado de ${idUsuario}`,
      );
      throw new BadGatewayException(
        'No se pudo confirmar el cambio de correo',
      );
    }

    return {
      mensaje: 'Correo electrónico actualizado correctamente',
      usuario: {
        id_usuario: idUsuario,
        correo: resultado.user.email,
      },
    };
  }


  // ============================================================
  // CONSULTAR SUCURSALES PARA LOS FILTROS DE USUARIOS
  // ============================================================

  async listarSucursalesParaFiltro() {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('sucursales')
      .select('id_sucursal, nombre, activo, es_matriz')
      .order('nombre', {
        ascending: true,
      });

    if (error) {
      this.logger.error(
        `Error al consultar sucursales: ${error.message}`,
      );

      throw new InternalServerErrorException(
        'No se pudieron consultar las sucursales',
      );
    }

    return {
      sucursales: data ?? [],
    };
  }


  // ============================================================
  // ENVIAR RECUPERACIÓN DE CONTRASEÑA POR EL ADMINISTRADOR
  // ============================================================

  async enviarRecuperacionUsuario(idUsuario: string) {
    const supabase = this.supabaseService.getClient();
    const { data: perfil, error: errorPerfil } = await supabase
      .from('usuarios')
      .select('id_usuario, activo, fecha_activacion')
      .eq('id_usuario', idUsuario)
      .maybeSingle();

    if (errorPerfil) {
      throw new InternalServerErrorException('No se pudo consultar la cuenta');
    }
    if (!perfil) throw new NotFoundException('El usuario no existe');
    if (!perfil.activo || !perfil.fecha_activacion) {
      throw new ConflictException('Solo se puede enviar recuperación a cuentas activas');
    }

    const { data: identidad, error: errorAuth } =
      await supabase.auth.admin.getUserById(idUsuario);
    if (errorAuth || !identidad.user?.email) {
      throw new InternalServerErrorException('No se pudo obtener el correo del usuario');
    }

    const url = this.configService.get<string>('SUPABASE_URL');
    const key = this.configService.get<string>('SUPABASE_PUBLISHABLE_KEY');
    const frontendUrl = this.configService.get<string>('FRONTEND_URL');
    if (!url || !key || !frontendUrl) {
      throw new InternalServerErrorException('La recuperación no está configurada');
    }

    const authClient = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });

    const { error: errorEnvio } = await authClient.auth.resetPasswordForEmail(
      identidad.user.email,
      { redirectTo: `${frontendUrl.replace(/\/$/, '')}/restablecer-contrasena` },
    );

    if (errorEnvio) {
      this.logger.warn(`No se pudo enviar recuperación al usuario ${idUsuario}: ${errorEnvio.message}`);
      throw new BadGatewayException('No fue posible enviar el enlace de recuperación');
    }

    return { mensaje: 'Se solicitó el envío de recuperación al correo del trabajador' };
  }
}
