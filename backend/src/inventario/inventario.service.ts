import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { determinarSucursalAutorizada, validarPermisoConsulta } from '../auth/alcance-consulta';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
import { InventarioRepository } from './inventario.repository';
import type { ConsultarExistenciasDto } from './dto/consultar-existencias.dto';
import type { ConsultarRollosDto } from './dto/consultar-rollos.dto';
import type { ConsultarMovimientosDto } from './dto/consultar-movimientos.dto';
import type { Existencia, RolloInventario } from './interfaces/inventario.interface';

@Injectable()
export class InventarioService {
  private readonly logger = new Logger(InventarioService.name);
  constructor(private readonly repository: InventarioRepository) {}

  alcance(usuario: UsuarioAutenticado, permiso: string, solicitada?: number) {
    const autorizada = determinarSucursalAutorizada(usuario, permiso, 'SUCURSALES_CONSULTAR_TODAS');
    if (autorizada !== undefined && solicitada !== undefined && autorizada !== solicitada) throw new ForbiddenException('Sucursal fuera del alcance autorizado');
    return autorizada ?? solicitada;
  }

  manejarError(error: { code: string }, operacion: string): never {
    if (['22023','22003','22001','22P02','23502'].includes(error.code)) throw new BadRequestException('Los datos de la operación no son válidos');
    if (error.code === '42501') throw new ForbiddenException('No tiene autorización para realizar esta operación');
    if (error.code === 'P0002') throw new NotFoundException('El registro no existe');
    if (['PT409', '40001', '40P01'].includes(error.code)) {
      throw new ConflictException(
        'Las existencias cambiaron o existe un conflicto de concurrencia. Consulte nuevamente el saldo antes de confirmar.',
      );
    }
    if (['23514','23503','23505'].includes(error.code)) throw new ConflictException('La operación no cumple las condiciones de existencias');
    this.logger.error(`Error al ${operacion}: ${error.code}`);
    throw new InternalServerErrorException(`No se pudo ${operacion}`);
  }

  private idValido(id: number) {
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new BadRequestException('Identificador inválido');
  }
  private historial(usuario: UsuarioAutenticado) { return usuario.permisos?.includes('MOVIMIENTOS_CONSULTAR') === true; }
  private activa(e: Existencia) { return e.activo && e.tela.activo && e.sucursal.activo; }
  private coincide(e: Existencia, f: ConsultarExistenciasDto, codigo = '') {
    const b = f.busqueda?.trim().toLowerCase();
    return (f.id_tipo_tela === undefined || e.tela.tipo_tela.id_tipo_tela === f.id_tipo_tela) &&
      (!b || [e.tela.nombre, e.tela.color, e.tela.tipo_tela.nombre, codigo].some(v => v.toLowerCase().includes(b)));
  }
  private paginar<T>(datos: T[], f: { pagina?: number; limite?: number }) {
    const pagina = f.pagina ?? 1, limite = f.limite ?? 10, total = datos.length;
    return { datos: datos.slice((pagina - 1) * limite, pagina * limite), paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } };
  }
  private dtoRollo(r: RolloInventario, historial: boolean) {
    if (!r.existencia?.tela || !r.existencia?.sucursal) throw new InternalServerErrorException('El rollo no tiene una asociación válida');
    const base = { id_rollo: r.id_rollo, codigo_rollo: r.codigo_rollo, id_tela: r.id_tela, id_sucursal: r.id_sucursal, tela: r.existencia.tela, sucursal: r.existencia.sucursal, metros_disponibles: r.metros_disponibles, estado: r.metros_disponibles > 0 ? 'DISPONIBLE' : 'AGOTADO' };
    if (!historial) return base;
    const token = r.ultimo_movimiento?.[0]?.id_movimiento;
    if (!token) throw new InternalServerErrorException('El rollo no tiene un movimiento inicial');
    return { ...base, metros_iniciales: r.metros_iniciales, referencia_proveedor: r.referencia_proveedor, id_ultimo_movimiento: token };
  }

  async consultarExistencias(f: ConsultarExistenciasDto, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario, 'EXISTENCIAS_CONSULTAR', f.id_sucursal);
    const historial = this.historial(usuario);
    const { data: asociaciones, error } = await this.repository.listarExistencias(f, sucursal);
    if (error) this.manejarError(error, 'consultar existencias');
    const rollos = await this.repository.listarRollos(f, sucursal, !historial, false);
    if (rollos.error) this.manejarError(rollos.error, 'consultar existencias');
    const saldos = new Map<string, { centesimas: number; disponibles: number; agotados: number }>();
    for (const r of rollos.data ?? []) {
      if (sucursal !== undefined && r.id_sucursal !== sucursal) continue;
      const clave = `${r.id_sucursal}:${r.id_tela}`;
      const s = saldos.get(clave) ?? { centesimas: 0, disponibles: 0, agotados: 0 };
      s.centesimas += Math.round(r.metros_disponibles * 100);
      if (!Number.isSafeInteger(s.centesimas)) throw new InternalServerErrorException('El metraje agregado excede la precisión admitida');
      if (r.metros_disponibles > 0) s.disponibles++; else s.agotados++;
      saldos.set(clave, s);
    }
    const filas = (asociaciones ?? []).filter(e => (sucursal === undefined || e.id_sucursal === sucursal) && this.activa(e) && this.coincide(e, f)).map(e => {
      const s = saldos.get(`${e.id_sucursal}:${e.id_tela}`) ?? { centesimas: 0, disponibles: 0, agotados: 0 };
      return { id_sucursal: e.id_sucursal, id_tela: e.id_tela, tela: e.tela, sucursal: e.sucursal, metros_disponibles: s.centesimas / 100, rollos_disponibles: s.disponibles, ...(historial ? { rollos_agotados: s.agotados } : {}) };
    }).filter(e => historial || e.metros_disponibles > 0);
    const p = this.paginar(filas, f);
    return { existencias: p.datos, paginacion: p.paginacion };
  }

  async consultarRollos(f: ConsultarRollosDto, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario, 'EXISTENCIAS_CONSULTAR', f.id_sucursal);
    const historial = this.historial(usuario);
    if (!historial && f.estado === 'AGOTADO') throw new ForbiddenException('No tiene autorización para consultar rollos agotados');
    const { data, error } = await this.repository.listarRollos(f, sucursal, !historial || f.estado === 'DISPONIBLE', historial);
    if (error) this.manejarError(error, 'consultar rollos');
    const filas = (data ?? []).filter(r => (sucursal === undefined || r.id_sucursal === sucursal) && (historial || (r.metros_disponibles > 0 && this.activa(r.existencia))) && (f.estado !== 'AGOTADO' || r.metros_disponibles === 0) && (f.estado !== 'DISPONIBLE' || r.metros_disponibles > 0) && this.coincide(r.existencia, f, r.codigo_rollo)).map(r => this.dtoRollo(r, historial));
    const p = this.paginar(filas, f);
    return { rollos: p.datos, paginacion: p.paginacion };
  }

  private async buscarRollo(id: number, sucursal: number | undefined, historial: boolean) {
    this.idValido(id);
    const { data, error } = await this.repository.obtenerRollo(id, sucursal, !historial, historial);
    if (error) this.manejarError(error, 'consultar el rollo');
    if (!data || (sucursal !== undefined && data.id_sucursal !== sucursal) || (!historial && (data.metros_disponibles <= 0 || !this.activa(data.existencia)))) throw new NotFoundException('El rollo no existe o no está disponible');
    return data;
  }

  async obtenerRollo(id: number, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario, 'EXISTENCIAS_CONSULTAR');
    const historial = this.historial(usuario);
    return { rollo: this.dtoRollo(await this.buscarRollo(id, sucursal, historial), historial) };
  }

  async consultarMovimientos(f: ConsultarMovimientosDto, usuario: UsuarioAutenticado, idRollo?: number) {
    const sucursal = this.alcance(usuario, 'MOVIMIENTOS_CONSULTAR', f.id_sucursal);
    if (f.fecha_desde && f.fecha_hasta && f.fecha_desde > f.fecha_hasta) throw new BadRequestException('Rango de fechas inválido');
    if (idRollo !== undefined) {
      if (f.id_rollo !== undefined && f.id_rollo !== idRollo) throw new BadRequestException('Identificadores de rollo diferentes');
      await this.buscarRollo(idRollo, sucursal, true);
    }
    const { data, error, count } = await this.repository.listarMovimientos({ ...f, id_rollo: idRollo ?? f.id_rollo }, sucursal);
    if (error) this.manejarError(error, 'consultar movimientos');
    const pagina = f.pagina ?? 1, limite = f.limite ?? 10, total = count ?? 0;
    return { movimientos: data ?? [], paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } };
  }

  async motivosDescarte(usuario: UsuarioAutenticado) {
    validarPermisoConsulta(usuario, 'INVENTARIO_DESCARTAR');
    const { data, error } = await this.repository.motivosDescarte();
    if (error) this.manejarError(error, 'consultar motivos de descarte');
    return { motivos: data ?? [] };
  }
}
