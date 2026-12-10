import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { determinarSucursalAutorizada, validarPermisoConsulta } from '../auth/alcance-consulta';
import { TelasRepository } from './telas.repository';
import { CrearTelaDto } from './dto/crear-tela.dto';
import { ActualizarTelaDto } from './dto/actualizar-tela.dto';
import { ConsultarTelasDto } from './dto/consultar-telas.dto';
import { CambiarEstadoTelaDto } from './dto/cambiar-estado-tela.dto';
import { ActualizarPrecioVentaDto } from './dto/actualizar-precio-venta.dto';
import { CONSULTA_SUCURSAL_ACTIVA } from './interfaces/tela.interface';
import type { ConsultaSucursalActiva, UsuarioConsultaTelas, AlcanceTelas, TelaFila, Tela, ResultadoTelas } from './interfaces/tela.interface';

@Injectable()
export class TelasService {
  private readonly logger = new Logger(TelasService.name);
  constructor(
    private readonly repository: TelasRepository,
    @Inject(CONSULTA_SUCURSAL_ACTIVA) private readonly sucursales: ConsultaSucursalActiva,
  ) {}

  private alcanceConsulta(usuario: UsuarioConsultaTelas): AlcanceTelas {
    const idSucursal = determinarSucursalAutorizada(
      usuario, 'TELAS_CONSULTAR', 'TELAS_CONSULTAR_TODAS',
    );
    const permisos = validarPermisoConsulta(usuario, 'TELAS_CONSULTAR');
    return {
      idSucursal,
      activo: permisos.includes('TELAS_CONSULTAR_INACTIVAS') ? undefined : true,
    };
  }

  private manejarError(error: { code: string; message: string }, operacion: string): never {
    if (error.code === '42501') throw new ForbiddenException('No tiene autorización para realizar esta operación');
    if (error.code === 'P0002') throw new NotFoundException('La tela no existe');
    if (error.code === '23505') throw new ConflictException('Ya existe una tela con el mismo tipo, nombre, color y ancho');
    if (error.code === '23503') throw new BadRequestException('El tipo de tela o la sucursal indicada no existe');
    if (error.code === '23514') {
      if (error.message.includes('desactivada') || error.message.includes('inactiva')) {
        throw new ConflictException('No se puede asociar una tela o sucursal inactiva o inexistente');
      }
      throw new BadRequestException('Los datos incumplen una regla de negocio');
    }
    if (['22023', '23502', '22001', '22003', '22P02'].includes(error.code)) {
      throw new BadRequestException('Los datos de la tela no son válidos');
    }
    this.logger.error(`Error al ${operacion}: ${error.message}`);
    throw new InternalServerErrorException(`No se pudo ${operacion}`);
  }

  private convertir(fila: TelaFila): Tela {
    const { asociaciones, ...tela } = fila;
    return { ...tela, sucursales: asociaciones.map(a => a.sucursal).sort((a, b) => a.id_sucursal - b.id_sucursal) };
  }

  private async buscar(id: number, alcance: AlcanceTelas = {}): Promise<Tela> {
    const { data, error } = await this.repository.obtenerPorId(id, alcance);
    if (error) this.manejarError(error, 'consultar la tela');
    if (!data) throw new NotFoundException('La tela no existe o no está disponible para su consulta');
    return this.convertir(data);
  }

  async listarTelas(filtros: ConsultarTelasDto, usuario: UsuarioConsultaTelas): Promise<ResultadoTelas> {
    const alcance = this.alcanceConsulta(usuario);
    if (alcance.idSucursal !== undefined && filtros.id_sucursal !== undefined && filtros.id_sucursal !== alcance.idSucursal) {
      throw new ForbiddenException('No tiene autorización para consultar otra sucursal');
    }
    if (alcance.activo === true && filtros.estado === 'INACTIVA') {
      throw new ForbiddenException('No tiene autorización para consultar telas inactivas');
    }
    const pagina = filtros.pagina ?? 1;
    const limite = filtros.limite ?? 10;
    const { data, error } = await this.repository.listar({
      ...alcance,
      activo: alcance.activo === true ? true : filtros.estado === 'ACTIVA' ? true : filtros.estado === 'INACTIVA' ? false : undefined,
      idTipoTela: filtros.id_tipo_tela,
      idSucursalFiltro: filtros.id_sucursal,
      busqueda: filtros.busqueda,
      pagina,
      limite,
    });
    if (error) this.manejarError(error, 'consultar las telas');
    if (!data || !Array.isArray(data.telas) || !data.paginacion ||
        data.paginacion.pagina !== pagina || data.paginacion.limite !== limite ||
        !Number.isSafeInteger(data.paginacion.total) || data.paginacion.total < 0 ||
        data.paginacion.totalPaginas !== Math.ceil(data.paginacion.total / limite) ||
        data.telas.length !== Math.min(limite, Math.max(0, data.paginacion.total - (pagina - 1) * limite))) {
      throw new InternalServerErrorException('La consulta de telas devolvió una respuesta inválida');
    }
    return data as ResultadoTelas;
  }

  async obtenerTela(id: number, usuario: UsuarioConsultaTelas) {
    return { tela: await this.buscar(id, this.alcanceConsulta(usuario)) };
  }

  async crearTela(dto: CrearTelaDto) {
    for (const id of dto.ids_sucursales) await this.sucursales.validarSucursalActiva(id);
    const { data, error } = await this.repository.registrar(dto);
    if (error) this.manejarError(error, 'registrar la tela');
    if (typeof data !== 'number' || !Number.isInteger(data)) throw new InternalServerErrorException('No se pudo recuperar el identificador de la tela registrada');
    return { mensaje: 'Tela registrada correctamente', id_tela: data };
  }

  async actualizarTela(id: number, dto: ActualizarTelaDto) {
    if ([dto.id_tipo_tela, dto.nombre, dto.color, dto.ancho, dto.ids_sucursales].every(v => v === undefined)) {
      throw new BadRequestException('Debe proporcionar al menos un dato para modificar');
    }
    // PostgreSQL valida los nuevos vínculos dentro de la transacción.
    // No revalidar vínculos existentes con sucursales que pudieron desactivarse.
    const { data, error } = await this.repository.actualizar(id, dto);
    if (error) this.manejarError(error, 'modificar la tela');
    if (data !== id) throw new InternalServerErrorException('No se pudo confirmar la modificación de la tela');
    return { mensaje: 'Tela modificada correctamente', id_tela: id };
  }

  async cambiarEstadoTela(id: number, dto: CambiarEstadoTelaDto) {
    const tela = await this.buscar(id);
    if (tela.activo === dto.activo) throw new ConflictException(dto.activo ? 'La tela ya se encuentra activa' : 'La tela ya se encuentra inactiva');
    const { data, error } = await this.repository.cambiarEstado(id, tela.activo, dto.activo);
    if (error) this.manejarError(error, 'cambiar el estado de la tela');
    if (!data) throw new ConflictException('El estado de la tela cambió durante la operación. Intente nuevamente');
    return { mensaje: dto.activo ? 'Tela reactivada correctamente' : 'Tela desactivada correctamente', tela: data };
  }

  async actualizarPrecioVenta(id: number, dto: ActualizarPrecioVentaDto) {
    const { data, error } = await this.repository.actualizarPrecio(id, dto.precio_venta);
    if (error) this.manejarError(error, 'modificar el precio de venta');
    if (!data) throw new NotFoundException('La tela no existe');
    return { mensaje: 'Precio de venta modificado correctamente', tela: data };
  }
}
