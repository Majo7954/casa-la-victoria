import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { ConsultarExistenciasDto } from './dto/consultar-existencias.dto';
import type { ConsultarMovimientosDto } from './dto/consultar-movimientos.dto';
import type { RegistrarAjusteDto } from './dto/registrar-ajuste.dto';
import type { RegistrarDescarteDto } from './dto/registrar-descarte.dto';
import type { Existencia, RolloInventario, MovimientoInventario, MotivoDescarte, ResultadoMovimiento } from './interfaces/inventario.interface';

const ASOCIACION = 'id_sucursal,id_tela,activo,tela:telas(id_tela,nombre,color,ancho,precio_venta,activo,tipo_tela:tipos_tela(id_tipo_tela,nombre)),sucursal:sucursales(id_sucursal,nombre,activo)';
const ROLLO = `id_rollo,codigo_rollo,id_sucursal,id_tela,metros_iniciales,metros_disponibles,referencia_proveedor,existencia:existencias_sucursal(${ASOCIACION})`;
const MOVIMIENTO = `id_movimiento,id_rollo,id_usuario,tipo_movimiento,variacion_metros,saldo_anterior,saldo_resultante,fecha_registro,rollo:rollos!inner(${ROLLO}),usuario:usuarios(id_usuario,nombres,apellidos),ajuste:ajustes_existencias(id_ajuste,motivo,observaciones),descarte:descartes(id_descarte,descripcion,motivo:motivos_descarte(id_motivo_descarte,codigo,nombre,requiere_descripcion))`;
type ErrorBD = { code: string; message?: string };
type PaginaBD<T> = { data: T[] | null; error: ErrorBD | null };

@Injectable()
export class InventarioRepository {
  constructor(private readonly supabase: SupabaseService) {}

  // Consultas por bloques: no asumir que PostgREST devuelve todo el catálogo.
  private async leerBloques<T>(consulta: (inicio: number, fin: number) => PromiseLike<PaginaBD<T>>) {
    const datos: T[] = [];
    let inicio = 0;
    while (true) {
      const { data, error } = await consulta(inicio, inicio + 199);
      if (error) return { data: null, error };
      if (!data) return { data: null, error: { code: 'RESPUESTA_INVALIDA' } };
      if (data.length === 0) return { data: datos, error: null };
      datos.push(...data);
      inicio += data.length;
    }
  }

  listarExistencias(f: ConsultarExistenciasDto, sucursal?: number) {
    return this.leerBloques<Existencia>(async (inicio, fin) => {
      let q = this.supabase.getClient().from('existencias_sucursal').select(ASOCIACION).eq('activo', true);
      if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
      if (f.id_tela !== undefined) q = q.eq('id_tela', f.id_tela);
      const r = await q.order('id_sucursal').order('id_tela').range(inicio, fin);
      return { data: r.data as unknown as Existencia[] | null, error: r.error };
    });
  }

  listarRollos(f: ConsultarExistenciasDto, sucursal: number | undefined, soloDisponibles: boolean, historial: boolean) {
    return this.leerBloques<RolloInventario>(async (inicio, fin) => {
      let q = this.supabase.getClient().from('rollos').select(ROLLO + (historial ? ',ultimo_movimiento:movimientos_existencias(id_movimiento)' : ''));
      if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
      if (f.id_tela !== undefined) q = q.eq('id_tela', f.id_tela);
      if (soloDisponibles) q = q.gt('metros_disponibles', 0);
      if (historial) q = q.order('id_movimiento', { referencedTable: 'ultimo_movimiento', ascending: false }).limit(1, { referencedTable: 'ultimo_movimiento' });
      const r = await q.order('id_rollo').range(inicio, fin);
      return { data: r.data as unknown as RolloInventario[] | null, error: r.error };
    });
  }

  async obtenerRollo(id: number, sucursal: number | undefined, soloDisponibles: boolean, historial: boolean) {
    let q = this.supabase.getClient().from('rollos').select(ROLLO + (historial ? ',ultimo_movimiento:movimientos_existencias(id_movimiento)' : '')).eq('id_rollo', id);
    if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
    if (soloDisponibles) q = q.gt('metros_disponibles', 0);
    if (historial) q = q.order('id_movimiento', { referencedTable: 'ultimo_movimiento', ascending: false }).limit(1, { referencedTable: 'ultimo_movimiento' });
    const { data, error } = await q.maybeSingle();
    return { data: data as unknown as RolloInventario | null, error };
  }

  async listarMovimientos(f: ConsultarMovimientosDto, sucursal?: number) {
    let q = this.supabase.getClient().from('movimientos_existencias').select(MOVIMIENTO, { count: 'exact' });
    if (sucursal !== undefined) q = q.eq('rollo.id_sucursal', sucursal);
    if (f.id_rollo !== undefined) q = q.eq('id_rollo', f.id_rollo);
    if (f.id_tela !== undefined) q = q.eq('rollo.id_tela', f.id_tela);
    if (f.tipo_movimiento) q = q.eq('tipo_movimiento', f.tipo_movimiento);
    if (f.fecha_desde) q = q.gte('fecha_registro', `${f.fecha_desde}T00:00:00-04:00`);
    if (f.fecha_hasta) q = q.lte('fecha_registro', `${f.fecha_hasta}T23:59:59.999999-04:00`);
    const inicio = ((f.pagina ?? 1) - 1) * (f.limite ?? 10);
    const { data, error, count } = await q.order('fecha_registro', { ascending: false }).order('id_movimiento', { ascending: false }).range(inicio, inicio + (f.limite ?? 10) - 1);
    return { data: data as unknown as MovimientoInventario[] | null, error, count };
  }

  async motivosDescarte() {
    const { data, error } = await this.supabase.getClient().from('motivos_descarte').select('id_motivo_descarte,codigo,nombre,requiere_descripcion').order('id_motivo_descarte');
    return { data: data as MotivoDescarte[] | null, error };
  }

  async registrarAjuste(dto: RegistrarAjusteDto, usuario: string) {
    const { data, error } = await this.supabase.getClient().rpc('clv_registrar_ajuste', { p_id_usuario: usuario, p_id_rollo: dto.id_rollo, p_id_ultimo_movimiento: dto.id_ultimo_movimiento, p_metros_fisicos: dto.metros_fisicos, p_motivo: dto.motivo, p_observaciones: dto.observaciones ?? null });
    return { data: data as ResultadoMovimiento | null, error };
  }

  async registrarDescarte(dto: RegistrarDescarteDto, usuario: string) {
    const { data, error } = await this.supabase.getClient().rpc('clv_registrar_descarte', { p_id_usuario: usuario, p_id_rollo: dto.id_rollo, p_id_ultimo_movimiento: dto.id_ultimo_movimiento, p_metros_descartados: dto.metros_descartados, p_id_motivo_descarte: dto.id_motivo_descarte, p_descripcion: dto.descripcion ?? null });
    return { data: data as ResultadoMovimiento | null, error };
  }
}
