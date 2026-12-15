import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { CrearRecepcionDto } from './dto/crear-recepcion.dto';
import type { ConsultarRecepcionesDto } from './dto/consultar-recepciones.dto';
import type { Recepcion, ResultadoRegistro, RolloRecepcion, DetalleRecepcion } from './interfaces/recepcion.interface';

type RolloConsulta = Omit<RolloRecepcion, 'tela'> & {
  existencia: { tela: RolloRecepcion['tela'] } | null;
};
type DetalleConsulta = Omit<DetalleRecepcion, 'rollo'> & {
  rollo: RolloConsulta | RolloConsulta[] | null;
};
type RecepcionConsulta = Omit<Recepcion, 'detalles'> & {
  detalles: DetalleConsulta[];
};

@Injectable()
export class RecepcionesRepository {
  constructor(private readonly supabaseService: SupabaseService) {}

  private columnas(costos: boolean): string {
    return `id_recepcion,codigo_recepcion,id_proveedor,id_sucursal,id_usuario,fecha_recepcion,fecha_registro,referencia_compra,observaciones,proveedor:proveedores(id_proveedor,razon_social),sucursal:sucursales(id_sucursal,nombre),usuario:usuarios(id_usuario,nombres,apellidos),detalles:detalles_recepcion(id_detalle_recepcion${costos ? ',precio_compra_total' : ''},rollo:rollos(id_rollo,codigo_rollo,id_tela,metros_iniciales,metros_disponibles,referencia_proveedor,existencia:existencias_sucursal(tela:telas(id_tela,nombre,color,ancho))))`;
  }

  private normalizarRollo(rollo: RolloConsulta): RolloRecepcion {
    const { existencia, ...datos } = rollo;
    // El servicio conserva la validación de integridad de la tela asociada.
    return { ...datos, tela: existencia?.tela ?? null } as RolloRecepcion;
  }

  private normalizarRecepcion(recepcion: RecepcionConsulta): Recepcion {
    return {
      ...recepcion,
      detalles: recepcion.detalles.map(detalle => ({
        ...detalle,
        rollo: Array.isArray(detalle.rollo)
          ? detalle.rollo.map(rollo => this.normalizarRollo(rollo))
          : detalle.rollo ? this.normalizarRollo(detalle.rollo) : null,
      })),
    };
  }

  async catalogoTelas(pagina: number, limite: number) {
    const inicio = (pagina - 1) * limite;
    return this.supabaseService.getClient().from('telas')
      .select('id_tela,nombre,color,ancho', { count: 'exact' })
      .eq('activo', true).order('nombre').order('id_tela')
      .range(inicio, inicio + limite - 1);
  }

  async registrar(dto: CrearRecepcionDto, usuario: string) {
    const { data, error } = await this.supabaseService.getClient().rpc('clv_registrar_recepcion', {
      p_id_usuario: usuario,
      p_id_proveedor: dto.id_proveedor,
      p_id_sucursal: dto.id_sucursal,
      p_fecha_recepcion: dto.fecha_recepcion,
      p_id_solicitud: dto.id_solicitud,
      p_referencia_compra: dto.referencia_compra ?? null,
      p_observaciones: dto.observaciones ?? null,
      p_rollos: dto.rollos.map(r => ({ id_tela: r.id_tela, metros_iniciales: r.metros_iniciales,
        precio_compra_total: r.precio_compra_total, referencia_proveedor: r.referencia_proveedor ?? null })),
    });
    return { data: data as ResultadoRegistro | null, error };
  }

  async listar(filtros: ConsultarRecepcionesDto, sucursal: number | undefined, costos: boolean) {
    let q = this.supabaseService.getClient().from('recepciones').select(this.columnas(costos), { count: 'exact' });
    if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
    if (filtros.id_proveedor !== undefined) q = q.eq('id_proveedor', filtros.id_proveedor);
    if (filtros.fecha_desde) q = q.gte('fecha_recepcion', filtros.fecha_desde);
    if (filtros.fecha_hasta) q = q.lte('fecha_recepcion', filtros.fecha_hasta);
    if (filtros.busqueda) q = q.ilike('codigo_recepcion', `%${filtros.busqueda}%`);
    const inicio = ((filtros.pagina ?? 1) - 1) * (filtros.limite ?? 10);
    const { data, error, count } = await q.order('fecha_recepcion', { ascending: false }).order('id_recepcion', { ascending: false })
      .range(inicio, inicio + (filtros.limite ?? 10) - 1);
    return { data: !error && data ? (data as unknown as RecepcionConsulta[]).map(r => this.normalizarRecepcion(r)) : null, error, count };
  }

  async obtener(id: number, sucursal: number | undefined, costos: boolean) {
    let q = this.supabaseService.getClient().from('recepciones').select(this.columnas(costos)).eq('id_recepcion', id);
    if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
    const { data, error } = await q.maybeSingle();
    return { data: !error && data ? this.normalizarRecepcion(data as unknown as RecepcionConsulta) : null, error };
  }

  async buscarRecepcionPorRollo(id: number, sucursal: number | undefined) {
    let q = this.supabaseService.getClient().from('rollos')
      .select('id_rollo,detalle:detalles_recepcion(id_recepcion)').eq('id_rollo', id);
    if (sucursal !== undefined) q = q.eq('id_sucursal', sucursal);
    const { data, error } = await q.maybeSingle();
    return { data: data as unknown as { id_rollo: number; detalle: { id_recepcion: number } } | null, error };
  }
}
