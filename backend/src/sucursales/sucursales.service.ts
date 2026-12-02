import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { SucursalesRepository } from './sucursales.repository';

import { CrearSucursalDto } from './dto/crear-sucursal.dto';
import { ActualizarSucursalDto } from './dto/actualizar-sucursal.dto';
import { CambiarEstadoSucursalDto } from './dto/cambiar-estado-sucursal.dto';
import { ConsultarSucursalesDto } from './dto/consultar-sucursales.dto';

import type {
  DatosActualizarSucursal,
  ResultadoSucursales,
  UsuarioConsultaSucursales,
} from './interfaces/sucursal.interface';

@Injectable()
export class SucursalesService {
  private readonly logger = new Logger(
    SucursalesService.name,
  );

  constructor(
    private readonly repository: SucursalesRepository,
  ) {}

  // ============================================================
  // 1. DETERMINAR EL ALCANCE DE CONSULTA
  // ============================================================

  private async esAdministrador(
    usuario: UsuarioConsultaSucursales,
  ): Promise<boolean> {
    const { data, error } =
      await this.repository.obtenerCodigoRol(
        usuario.id_rol,
      );

    if (error) {
      this.logger.error(
        `Error al consultar el rol: ${error.message}`,
      );

      throw new InternalServerErrorException(
        'No se pudo verificar el alcance de consulta',
      );
    }

    if (
      !data ||
      !['ADMINISTRADOR', 'ENCARGADO', 'VENDEDOR']
        .includes(data.codigo)
    ) {
      throw new ForbiddenException(
        'El rol del usuario no está autorizado',
      );
    }

    return data.codigo === 'ADMINISTRADOR';
  }

  // ============================================================
  // 2. NORMALIZAR TEXTO PARA BÚSQUEDAS
  // ============================================================

  private normalizarTexto(valor: string): string {
    return valor
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  // ============================================================
  // 3. CONTROLAR ERRORES DE POSTGRESQL
  // ============================================================

  private manejarError(
    error: { code: string; message: string },
    operacion: string,
  ): never {
    if (error.code === '23505') {
      throw new ConflictException(
        'Ya existe una sucursal con el nombre indicado',
      );
    }

    if (error.code === '23514') {
      if (
        error.message.includes(
          'usuarios activos asociados',
        )
      ) {
        throw new ConflictException(
          'No se puede desactivar la sucursal porque tiene usuarios activos asociados',
        );
      }

      if (
        error.message.includes(
          'usuarios pendientes de activación',
        )
      ) {
        throw new ConflictException(
          'No se puede desactivar la sucursal porque tiene usuarios pendientes de activación',
        );
      }

      if (
        error.message.includes(
          'chk_sucursal_matriz_activa',
        )
      ) {
        throw new ConflictException(
          'Casa Matriz debe permanecer activa',
        );
      }

      throw new BadRequestException(
        'Los datos de la sucursal incumplen una regla de negocio',
      );
    }

    if (
      error.code === '23502' ||
      error.code === '22001'
    ) {
      throw new BadRequestException(
        'Los datos de la sucursal no son válidos',
      );
    }

    this.logger.error(
      `Error al ${operacion}: ${error.message}`,
    );

    throw new InternalServerErrorException(
      `No se pudo ${operacion}`,
    );
  }

  // ============================================================
  // 4. CONSULTAR SUCURSALES AUTORIZADAS
  // ============================================================

  async listarSucursales(
    filtros: ConsultarSucursalesDto,
    usuario: UsuarioConsultaSucursales,
  ): Promise<ResultadoSucursales> {
    const administrador =
      await this.esAdministrador(usuario);

    const { data, error } =
      await this.repository.listar({
        idSucursal: administrador
          ? undefined
          : usuario.id_sucursal,

        activo:
          filtros.estado === 'ACTIVA'
            ? true
            : filtros.estado === 'INACTIVA'
              ? false
              : undefined,
      });

    if (error) {
      this.manejarError(
        error,
        'consultar las sucursales',
      );
    }

    let sucursales = data ?? [];

    if (filtros.busqueda) {
      const busqueda = this.normalizarTexto(
        filtros.busqueda,
      );

      sucursales = sucursales.filter(
        (sucursal) =>
          this.normalizarTexto(
            sucursal.nombre,
          ).includes(busqueda) ||
          this.normalizarTexto(
            sucursal.direccion,
          ).includes(busqueda),
      );
    }

    const pagina = filtros.pagina ?? 1;
    const limite = filtros.limite ?? 10;

    const total = sucursales.length;
    const inicio = (pagina - 1) * limite;

    return {
      sucursales: sucursales.slice(
        inicio,
        inicio + limite,
      ),

      paginacion: {
        pagina,
        limite,
        total,
        totalPaginas: Math.ceil(total / limite),
      },
    };
  }

  // ============================================================
  // 5. CONSULTAR UNA SUCURSAL
  // ============================================================

  async obtenerSucursal(
    idSucursal: number,
    usuario: UsuarioConsultaSucursales,
  ) {
    const administrador =
      await this.esAdministrador(usuario);

    if (
      !administrador &&
      usuario.id_sucursal !== idSucursal
    ) {
      throw new ForbiddenException(
        'No tiene autorización para consultar esta sucursal',
      );
    }

    const sucursal =
      await this.buscarSucursal(idSucursal);

    return {
      sucursal,
    };
  }

  // ============================================================
  // 6. BUSCAR SUCURSAL INTERNAMENTE
  // ============================================================

  private async buscarSucursal(
    idSucursal: number,
  ) {
    const { data, error } =
      await this.repository.obtenerPorId(
        idSucursal,
      );

    if (error) {
      this.manejarError(
        error,
        'consultar la sucursal',
      );
    }

    if (!data) {
      throw new NotFoundException(
        'La sucursal no existe',
      );
    }

    return data;
  }

  // ============================================================
  // 7. REGISTRAR SUCURSAL
  // ============================================================

  async crearSucursal(dto: CrearSucursalDto) {
    const { data, error } =
      await this.repository.crear({
        nombre: dto.nombre,
        direccion: dto.direccion,
        telefono: dto.telefono ?? null,
      });

    if (error) {
      this.manejarError(
        error,
        'registrar la sucursal',
      );
    }

    if (!data) {
      throw new InternalServerErrorException(
        'No se pudo recuperar la sucursal registrada',
      );
    }

    return {
      mensaje: 'Sucursal registrada correctamente',
      sucursal: data,
    };
  }

  // ============================================================
  // 8. MODIFICAR SUCURSAL
  // ============================================================

  async actualizarSucursal(
    idSucursal: number,
    dto: ActualizarSucursalDto,
  ) {
    await this.buscarSucursal(idSucursal);

    const cambios: DatosActualizarSucursal = {};

    if (dto.nombre !== undefined) {
      cambios.nombre = dto.nombre;
    }

    if (dto.direccion !== undefined) {
      cambios.direccion = dto.direccion;
    }

    if (dto.telefono !== undefined) {
      cambios.telefono = dto.telefono;
    }

    if (Object.keys(cambios).length === 0) {
      throw new BadRequestException(
        'Debe proporcionar al menos un dato para modificar',
      );
    }

    const { data, error } =
      await this.repository.actualizar(
        idSucursal,
        cambios,
      );

    if (error) {
      this.manejarError(
        error,
        'modificar la sucursal',
      );
    }

    if (!data) {
      throw new NotFoundException(
        'La sucursal no existe',
      );
    }

    return {
      mensaje: 'Sucursal modificada correctamente',
      sucursal: data,
    };
  }

  // ============================================================
  // 9. DESACTIVAR O REACTIVAR SUCURSAL
  // ============================================================

  async cambiarEstadoSucursal(
    idSucursal: number,
    dto: CambiarEstadoSucursalDto,
  ) {
    const sucursal =
      await this.buscarSucursal(idSucursal);

    if (sucursal.es_matriz && !dto.activo) {
      throw new ConflictException(
        'Casa Matriz no puede desactivarse',
      );
    }

    if (sucursal.activo === dto.activo) {
      throw new ConflictException(
        dto.activo
          ? 'La sucursal ya se encuentra activa'
          : 'La sucursal ya se encuentra inactiva',
      );
    }

    const { data, error } =
      await this.repository.cambiarEstado(
        idSucursal,
        sucursal.activo,
        dto.activo,
      );

    if (error) {
      this.manejarError(
        error,
        'cambiar el estado de la sucursal',
      );
    }

    if (!data) {
      throw new ConflictException(
        'El estado de la sucursal cambió durante la operación. Intente nuevamente.',
      );
    }

    return {
      mensaje: dto.activo
        ? 'Sucursal reactivada correctamente'
        : 'Sucursal desactivada correctamente',

      sucursal: data,
    };
  }

  // ============================================================
  // 10. VALIDACIÓN PARA OTROS MÓDULOS
  // ============================================================

  async validarSucursalActiva(
    idSucursal: number,
  ): Promise<void> {
    const sucursal =
      await this.buscarSucursal(idSucursal);

    if (!sucursal.activo) {
      throw new ConflictException(
        'La sucursal seleccionada no está activa',
      );
    }
  }
}