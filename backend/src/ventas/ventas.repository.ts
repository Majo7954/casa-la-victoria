import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { ConsultarVentasDto, CrearVentaDto } from './dto/ventas.dto';
import type { ResultadoVenta, VentaConsulta } from './interfaces/venta.interface';
const BASE = 'id_venta,codigo_venta,id_caja,id_usuario,referencia_cliente,total_venta,fecha_registro,caja:cajas!inner(id_caja,codigo_caja,id_sucursal,sucursal:sucursales(id_sucursal,nombre)),usuario:usuarios(id_usuario,nombres,apellidos),pagos:pagos_venta(metodo_pago,monto)';
const DETALLES = ',detalles:detalles_venta(id_detalle_venta,id_rollo,id_movimiento,metros_vendidos,precio_venta_metro,subtotal,rollo:rollos(id_rollo,codigo_rollo,id_tela,existencia:existencias_sucursal(tela:telas(id_tela,nombre,color,ancho))))';
@Injectable()
export class VentasRepository {
  constructor(private readonly supabase: SupabaseService) {}
  async registrar(dto: CrearVentaDto, usuario: string) {
    const { data, error } = await this.supabase.getClient().rpc('clv_registrar_venta', {
      p_id_usuario: usuario, p_id_caja: dto.id_caja, p_id_solicitud: dto.id_solicitud,
      p_referencia_cliente: dto.referencia_cliente ?? null,
      p_detalles: dto.detalles.map(d => ({ id_rollo: d.id_rollo, metros_vendidos: d.metros_vendidos, precio_venta_metro: d.precio_venta_metro })),
      p_pagos: dto.pagos.map(p => ({ metodo_pago: p.metodo_pago, monto: p.monto })),
    });
    return { data: data as ResultadoVenta | null, error };
  }
  async listar(f: ConsultarVentasDto, sucursal?: number) {
    let q = this.supabase.getClient().from('ventas').select(BASE, { count: 'exact' });
    if (sucursal !== undefined) q = q.eq('caja.id_sucursal', sucursal);
    if (f.id_caja !== undefined) q = q.eq('id_caja', f.id_caja);
    if (f.busqueda) q = q.ilike('codigo_venta', `%${f.busqueda}%`);
    if (f.fecha_desde) q = q.gte('fecha_registro', `${f.fecha_desde}T00:00:00-04:00`);
    if (f.fecha_hasta) q = q.lte('fecha_registro', `${f.fecha_hasta}T23:59:59.999999-04:00`);
    const inicio = ((f.pagina ?? 1) - 1) * (f.limite ?? 10);
    const { data, error, count } = await q.order('fecha_registro', { ascending: false }).order('id_venta', { ascending: false }).range(inicio, inicio + (f.limite ?? 10) - 1);
    return { data: data as unknown as VentaConsulta[] | null, error, count };
  }
  async obtener(id: number, sucursal?: number) {
    let q = this.supabase.getClient().from('ventas').select(BASE + DETALLES).eq('id_venta', id);
    if (sucursal !== undefined) q = q.eq('caja.id_sucursal', sucursal);
    const { data, error } = await q.maybeSingle();
    return { data: data as unknown as VentaConsulta | null, error };
  }
}
