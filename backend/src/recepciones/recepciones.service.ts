import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { determinarSucursalAutorizada, validarPermisoConsulta } from '../auth/alcance-consulta';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
import { RecepcionesRepository } from './recepciones.repository';
import { EtiquetasService } from './etiquetas.service';
import type { CrearRecepcionDto } from './dto/crear-recepcion.dto';
import type { ConsultarRecepcionesDto } from './dto/consultar-recepciones.dto';
import type { ConsultarCatalogoTelasDto } from './dto/consultar-catalogo-telas.dto';
import type { Recepcion, DetalleRecepcion, RolloRecepcion } from './interfaces/recepcion.interface';

@Injectable()
export class RecepcionesService {
  private readonly logger = new Logger(RecepcionesService.name);
  constructor(private readonly repository: RecepcionesRepository, private readonly etiquetas: EtiquetasService) {}

  private alcance(usuario: UsuarioAutenticado, permiso: string, solicitada?: number) {
    const autorizada = determinarSucursalAutorizada(usuario, permiso, 'SUCURSALES_CONSULTAR_TODAS');
    if (autorizada !== undefined && solicitada !== undefined && autorizada !== solicitada) {
      throw new ForbiddenException('Sucursal fuera del alcance autorizado');
    }
    return autorizada ?? solicitada;
  }

  private validarId(id: number) {
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new BadRequestException('Identificador inválido');
  }

  private manejarError(error: { code: string }, operacion: string): never {
    if (['22023', '22003', '22001', '22P02', '23502'].includes(error.code)) throw new BadRequestException('Los datos de la recepción no son válidos');
    if (error.code === '42501') throw new ForbiddenException('No tiene autorización para realizar esta operación');
    if (error.code === 'P0002') throw new NotFoundException('El registro no existe');
    if (error.code === '23505') throw new ConflictException('El identificador de solicitud ya fue utilizado con datos diferentes');
    if (['40001', '40P01'].includes(error.code)) throw new ConflictException('Conflicto de concurrencia. Intente nuevamente con la misma solicitud');
    if (['23514', '23503'].includes(error.code)) throw new ConflictException('El proveedor, la tela o la sucursal no son válidos para la operación');
    this.logger.error(`Error al ${operacion}: ${error.code}`);
    throw new InternalServerErrorException(`No se pudo ${operacion}`);
  }

  async registrar(dto: CrearRecepcionDto, usuario: UsuarioAutenticado) {
    this.alcance(usuario, 'RECEPCIONES_REGISTRAR', dto.id_sucursal);
    validarPermisoConsulta(usuario, 'PRECIOS_COMPRA_REGISTRAR');
    // La RPC comprueba entidades y permisos. No validar su estado antes de
    // invocarla: un reintento idempotente debe recuperar la recepción original.
    const { data, error } = await this.repository.registrar(dto, usuario.id_usuario);
    if (error) this.manejarError(error, 'registrar la recepción');
    if (!data) throw new InternalServerErrorException('No se pudo recuperar la recepción registrada');
    return { mensaje: data.solicitud_repetida ? 'Recepción previamente registrada' : 'Recepción registrada correctamente', recepcion: {
      id_recepcion: data.id_recepcion, codigo_recepcion: data.codigo_recepcion, id_solicitud: data.id_solicitud,
      id_sucursal: data.id_sucursal, cantidad_rollos: data.cantidad_rollos, total_metros: data.total_metros,
      solicitud_repetida: data.solicitud_repetida,
      rollos: data.rollos.map(r => ({ id_rollo: r.id_rollo, codigo_rollo: r.codigo_rollo, id_tela: r.id_tela,
        metros_iniciales: r.metros_iniciales, metros_disponibles: r.metros_disponibles, id_ultimo_movimiento: r.id_ultimo_movimiento })),
    } };
  }

  private rollo(detalle: DetalleRecepcion): RolloRecepcion {
    const r = Array.isArray(detalle.rollo) ? (detalle.rollo.length === 1 ? detalle.rollo[0] : null) : detalle.rollo;
    if (!r || !r.tela) throw new InternalServerErrorException('La recepción contiene un detalle sin rollo válido');
    return r;
  }

  private resumen(r: Recepcion, costos: boolean, incluirDetalle: boolean) {
    const detalles = [...r.detalles].sort((a, b) => a.id_detalle_recepcion - b.id_detalle_recepcion);
    const rollos = detalles.map(d => this.rollo(d));
    const metros = rollos.reduce((s, x) => s + Math.round(x.metros_iniciales * 100), 0) / 100;
    const resultado = {
      id_recepcion: r.id_recepcion, codigo_recepcion: r.codigo_recepcion,
      id_proveedor: r.id_proveedor, id_sucursal: r.id_sucursal, id_usuario: r.id_usuario,
      fecha_recepcion: r.fecha_recepcion, fecha_registro: r.fecha_registro,
      referencia_compra: r.referencia_compra, observaciones: r.observaciones,
      proveedor: r.proveedor, sucursal: r.sucursal, usuario: r.usuario,
      cantidad_rollos: rollos.length, total_metros: metros,
    };
    // Total monetario exacto en centavos; texto decimal evita pérdida de precisión
    // si el total de 500 rollos supera el entero seguro de JavaScript.
    const total = costos ? detalles.reduce((s, d) => {
      if (typeof d.precio_compra_total !== 'number' || !Number.isFinite(d.precio_compra_total)) throw new InternalServerErrorException('Precio histórico no disponible');
      return s + BigInt(Math.round(d.precio_compra_total * 100));
    }, 0n) : 0n;
    const totalTexto = `${total / 100n}.${(total % 100n).toString().padStart(2, '0')}`;
    return { ...resultado, ...(costos ? { total_compra: totalTexto } : {}), ...(incluirDetalle ? { rollos: detalles.map((d, i) => ({
      id_detalle_recepcion: d.id_detalle_recepcion,
      id_rollo: rollos[i].id_rollo, codigo_rollo: rollos[i].codigo_rollo, id_tela: rollos[i].id_tela,
      tela: rollos[i].tela, referencia_proveedor: rollos[i].referencia_proveedor,
      metros_iniciales: rollos[i].metros_iniciales, metros_disponibles: rollos[i].metros_disponibles,
      ...(costos ? { precio_compra_total: d.precio_compra_total, precio_compra_metro: Number((d.precio_compra_total! / rollos[i].metros_iniciales).toFixed(2)) } : {}),
    })) } : {}) };
  }

  async catalogoTelas(filtros: ConsultarCatalogoTelasDto, usuario: UsuarioAutenticado) {
    validarPermisoConsulta(usuario, 'RECEPCIONES_REGISTRAR');
    validarPermisoConsulta(usuario, 'PRECIOS_COMPRA_REGISTRAR');
    const pagina = filtros.pagina ?? 1, limite = filtros.limite ?? 10;
    const { data, error, count } = await this.repository.catalogoTelas(pagina, limite);
    if (error) this.manejarError(error, 'consultar el catálogo de telas para recepción');
    const total = count ?? 0;
    return { telas: data ?? [], paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } };
  }

  async listar(filtros: ConsultarRecepcionesDto, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario, 'RECEPCIONES_CONSULTAR', filtros.id_sucursal);
    if (filtros.fecha_desde && filtros.fecha_hasta && filtros.fecha_desde > filtros.fecha_hasta) throw new BadRequestException('Rango de fechas inválido');
    const costos = usuario.permisos?.includes('PRECIOS_COMPRA_CONSULTAR') === true;
    const { data, error, count } = await this.repository.listar(filtros, sucursal, costos);
    if (error) this.manejarError(error, 'consultar las recepciones');
    const pagina = filtros.pagina ?? 1, limite = filtros.limite ?? 10, total = count ?? 0;
    return { recepciones: (data ?? []).map(r => this.resumen(r, costos, false)), paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } };
  }

  private async buscar(id: number, sucursal: number | undefined, costos: boolean) {
    this.validarId(id);
    const { data, error } = await this.repository.obtener(id, sucursal, costos);
    if (error) this.manejarError(error, 'consultar la recepción');
    if (!data) throw new NotFoundException('La recepción no existe o no está disponible');
    if (sucursal !== undefined && data.id_sucursal !== sucursal) throw new NotFoundException('La recepción no existe o no está disponible');
    return data;
  }

  async obtener(id: number, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario, 'RECEPCIONES_CONSULTAR');
    const costos = usuario.permisos?.includes('PRECIOS_COMPRA_CONSULTAR') === true;
    return { recepcion: this.resumen(await this.buscar(id, sucursal, costos), costos, true) };
  }

  async obtenerEtiquetas(id: number, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario, 'ROLLOS_GENERAR_ETIQUETA');
    const r = await this.buscar(id, sucursal, false);
    return { etiquetas: [...r.detalles].sort((a,b) => a.id_detalle_recepcion - b.id_detalle_recepcion).map(d => this.etiquetas.generar(r, this.rollo(d))) };
  }

  async obtenerEtiqueta(id: number, usuario: UsuarioAutenticado) {
    this.validarId(id);
    const sucursal = this.alcance(usuario, 'ROLLOS_GENERAR_ETIQUETA');
    const { data, error } = await this.repository.buscarRecepcionPorRollo(id, sucursal);
    if (error) this.manejarError(error, 'consultar el rollo');
    if (!data?.detalle) throw new NotFoundException('El rollo no existe o no está disponible');
    const r = await this.buscar(data.detalle.id_recepcion, sucursal, false);
    const rollo = r.detalles.map(d => this.rollo(d)).find(x => x.id_rollo === id);
    if (!rollo) throw new NotFoundException('El rollo no existe o no está disponible');
    return { etiqueta: this.etiquetas.generar(r, rollo) };
  }
}
