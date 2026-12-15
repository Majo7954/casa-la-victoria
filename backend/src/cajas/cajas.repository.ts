import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { AbrirCajaDto, CerrarCajaDto, ConsultarCajasDto } from './dto/cajas.dto';
import type { Caja, EstadoCaja } from './caja.interface';
const COLUMNAS = 'id_caja,codigo_caja,id_sucursal,id_usuario_apertura,fecha_apertura,monto_inicial,estado,id_usuario_cierre,fecha_cierre,total_ventas_efectivo,total_ventas_qr,efectivo_esperado,efectivo_contado,diferencia,motivo_diferencia,sucursal:sucursales(id_sucursal,nombre),usuario_apertura:usuarios!fk_caja_usuario_apertura(id_usuario,nombres,apellidos),usuario_cierre:usuarios!fk_caja_usuario_cierre(id_usuario,nombres,apellidos)';
@Injectable()
export class CajasRepository {
  constructor(private readonly supabase: SupabaseService) {}
  async abrir(dto: AbrirCajaDto, usuario: string) {
    const { data, error } = await this.supabase.getClient().rpc('clv_abrir_caja', { p_id_usuario: usuario, p_id_sucursal: dto.id_sucursal, p_monto_inicial: dto.monto_inicial });
    return { data: data as Caja | null, error };
  }
  async estado(idSucursal: number, usuario: string) {
    const { data, error } = await this.supabase.getClient().rpc('clv_consultar_estado_caja', { p_id_usuario: usuario, p_id_sucursal: idSucursal });
    return { data: data as EstadoCaja | null, error };
  }
  async resumen(idCaja: number, usuario: string) {
    const { data, error } = await this.supabase.getClient().rpc('clv_consultar_resumen_caja', { p_id_usuario: usuario, p_id_caja: idCaja });
    return { data: data as Caja | null, error };
  }
  async cerrar(idCaja: number, dto: CerrarCajaDto, usuario: string) {
    const { data, error } = await this.supabase.getClient().rpc('clv_cerrar_caja', { p_id_usuario: usuario, p_id_caja: idCaja, p_efectivo_contado: dto.efectivo_contado, p_motivo_diferencia: dto.motivo_diferencia ?? null });
    return { data: data as Caja | null, error };
  }
  async listar(f: ConsultarCajasDto, sucursal?: number) {
    let q = this.supabase.getClient().from('cajas').select(COLUMNAS, { count: 'exact' });
    if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
    if (f.estado) q = q.eq('estado', f.estado);
    if (f.busqueda) q = q.ilike('codigo_caja', `%${f.busqueda}%`);
    if (f.fecha_desde) q = q.gte('fecha_apertura', `${f.fecha_desde}T00:00:00-04:00`);
    if (f.fecha_hasta) q = q.lte('fecha_apertura', `${f.fecha_hasta}T23:59:59.999999-04:00`);
    const inicio = ((f.pagina ?? 1) - 1) * (f.limite ?? 10);
    const { data, error, count } = await q.order('fecha_apertura', { ascending: false }).order('id_caja', { ascending: false }).range(inicio, inicio + (f.limite ?? 10) - 1);
    return { data: data as unknown as Caja[] | null, error, count };
  }
  async obtener(id: number, sucursal?: number) {
    let q = this.supabase.getClient().from('cajas').select(COLUMNAS).eq('id_caja', id);
    if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
    const { data, error } = await q.maybeSingle();
    return { data: data as unknown as Caja | null, error };
  }
}
