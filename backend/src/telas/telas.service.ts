import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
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

  private async esAdministrador(usuario: UsuarioConsultaTelas): Promise<boolean> {
    const { data, error } = await this.repository.obtenerCodigoRol(usuario.id_rol);
    if (error) this.manejarError(error, 'verificar el rol');
    if (!data || !['ADMINISTRADOR', 'ENCARGADO', 'VENDEDOR'].includes(data.codigo)) {
      throw new ForbiddenException('El rol del usuario no está autorizado');
    }
    return data.codigo === 'ADMINISTRADOR';
  }

  private manejarError(error: { code: string; message: string }, operacion: string): never {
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

  private normalizar(texto: string): string {
    return texto.trim().replace(/\s+/g, ' ').toLowerCase();
  }

  async listarTelas(filtros: ConsultarTelasDto, usuario: UsuarioConsultaTelas): Promise<ResultadoTelas> {
    const admin = await this.esAdministrador(usuario);
    if (!admin && filtros.id_sucursal !== undefined && filtros.id_sucursal !== usuario.id_sucursal) {
      throw new ForbiddenException('No tiene autorización para consultar otra sucursal');
    }
    if (!admin && filtros.estado === 'INACTIVA') throw new ForbiddenException('No tiene autorización para consultar telas inactivas');
    const alcance: AlcanceTelas = {
      idSucursal: admin ? undefined : usuario.id_sucursal,
      activo: admin ? (filtros.estado === 'ACTIVA' ? true : filtros.estado === 'INACTIVA' ? false : undefined) : true,
      idTipoTela: filtros.id_tipo_tela,
    };
    const { data, error } = await this.repository.listar(alcance);
    if (error) this.manejarError(error, 'consultar las telas');
    let telas = (data ?? []).map(f => this.convertir(f));
    if (admin && filtros.id_sucursal !== undefined) {
      telas = telas.filter(t => t.sucursales.some(s => s.id_sucursal === filtros.id_sucursal));
    }
    if (filtros.busqueda) {
      const b = this.normalizar(filtros.busqueda);
      telas = telas.filter(t => [String(t.id_tela), t.nombre, t.color].some(v => this.normalizar(v).includes(b)));
    }
    const pagina = filtros.pagina ?? 1;
    const limite = filtros.limite ?? 10;
    const total = telas.length;
    return { telas: telas.slice((pagina - 1) * limite, pagina * limite), paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } };
  }

  async obtenerTela(id: number, usuario: UsuarioConsultaTelas) {
    const admin = await this.esAdministrador(usuario);
    return { tela: await this.buscar(id, admin ? {} : { idSucursal: usuario.id_sucursal, activo: true }) };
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
