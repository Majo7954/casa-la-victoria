import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import { CrearTelaDto } from './dto/crear-tela.dto';
import { ActualizarTelaDto } from './dto/actualizar-tela.dto';
import type { AlcanceTelas, TelaFila } from './interfaces/tela.interface';

@Injectable()
export class TelasRepository {
  constructor(private readonly supabaseService: SupabaseService) {}

  private columnas(restringida: boolean): string {
    return `id_tela,id_tipo_tela,nombre,color,ancho,precio_venta,activo,fecha_creacion,fecha_actualizacion,
      tipo_tela:tipos_tela(id_tipo_tela,nombre,fecha_creacion),
      asociaciones:existencias_sucursal${restringida ? '!inner' : ''}(id_sucursal,sucursal:sucursales(id_sucursal,nombre,activo))`;
  }

  async obtenerCodigoRol(idRol: number) {
    return this.supabaseService.getClient().from('roles').select('codigo').eq('id_rol', idRol).maybeSingle();
  }

  private consulta(alcance: AlcanceTelas) {
    let consulta = this.supabaseService.getClient().from('telas')
      .select(this.columnas(alcance.idSucursal !== undefined));
    if (alcance.idSucursal !== undefined) consulta = consulta.eq('asociaciones.id_sucursal', alcance.idSucursal);
    if (alcance.activo !== undefined) consulta = consulta.eq('activo', alcance.activo);
    if (alcance.idTipoTela !== undefined) consulta = consulta.eq('id_tipo_tela', alcance.idTipoTela);
    return consulta;
  }

  async listar(alcance: AlcanceTelas) {
    const filas: TelaFila[] = [];
    const bloque = 100;
    for (let inicio = 0; ; inicio += bloque) {
      const { data, error } = await this.consulta(alcance).order('nombre').order('id_tela').range(inicio, inicio + bloque - 1);
      if (error) return { data: null, error };
      const registros = (data ?? []) as unknown as TelaFila[];
      filas.push(...registros);
      if (registros.length < bloque) return { data: filas, error: null };
    }
  }

  async obtenerPorId(id: number, alcance: AlcanceTelas = {}) {
    return this.consulta(alcance).eq('id_tela', id).maybeSingle<TelaFila>();
  }

  async registrar(dto: CrearTelaDto) {
    return this.supabaseService.getClient().rpc('clv_registrar_tela', {
      p_id_tipo_tela: dto.id_tipo_tela, p_nombre: dto.nombre, p_color: dto.color,
      p_ancho: dto.ancho, p_precio_venta: dto.precio_venta, p_ids_sucursales: dto.ids_sucursales,
    });
  }

  async actualizar(id: number, dto: ActualizarTelaDto) {
    return this.supabaseService.getClient().rpc('clv_actualizar_tela', {
      p_id_tela: id, p_id_tipo_tela: dto.id_tipo_tela ?? null,
      p_nombre: dto.nombre ?? null, p_color: dto.color ?? null,
      p_ancho: dto.ancho ?? null, p_ids_sucursales: dto.ids_sucursales ?? null,
    });
  }

  async cambiarEstado(id: number, actual: boolean, activo: boolean) {
    return this.supabaseService.getClient().from('telas').update({ activo })
      .eq('id_tela', id).eq('activo', actual).select('id_tela,activo,fecha_actualizacion').maybeSingle();
  }

  async actualizarPrecio(id: number, precio_venta: number) {
    return this.supabaseService.getClient().from('telas').update({ precio_venta })
      .eq('id_tela', id).select('id_tela,precio_venta,fecha_actualizacion').maybeSingle();
  }
}
