import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { ConsultaProveedores, DatosCrearProveedor, DatosActualizarProveedor, Proveedor } from './interfaces/proveedor.interface';

@Injectable()
export class ProveedoresRepository {
  private readonly columnas = 'id_proveedor,razon_social,nit,persona_contacto,telefono,correo,direccion,observaciones,activo,fecha_creacion,fecha_actualizacion';

  constructor(private readonly supabaseService: SupabaseService) {}

  async listar(filtros: ConsultaProveedores) {
    const proveedores: Proveedor[] = [];
    const tamanoBloque = 100;
    let inicio = 0;
    while (true) {
      let consulta = this.supabaseService.getClient().from('proveedores').select(this.columnas);
      if (filtros.activo !== undefined) {
        consulta = consulta.eq('activo', filtros.activo);
      }
      const { data, error } = await consulta
        .order('razon_social', { ascending: true })
        .order('id_proveedor', { ascending: true })
        .range(inicio, inicio + tamanoBloque - 1);
      if (error) return { data: null, error };
      const registros = (data ?? []) as Proveedor[];
      proveedores.push(...registros);
      if (registros.length < tamanoBloque) break;
      inicio += registros.length;
    }
    return { data: proveedores, error: null };
  }

  async obtenerPorId(id: number) {
    return this.supabaseService.getClient().from('proveedores')
      .select(this.columnas).eq('id_proveedor', id).maybeSingle<Proveedor>();
  }

  async crear(datos: DatosCrearProveedor) {
    return this.supabaseService.getClient().from('proveedores')
      .insert({ ...datos, activo: true }).select(this.columnas).single<Proveedor>();
  }

  async actualizar(id: number, datos: DatosActualizarProveedor) {
    return this.supabaseService.getClient().from('proveedores')
      .update(datos).eq('id_proveedor', id).select(this.columnas).maybeSingle<Proveedor>();
  }

  async cambiarEstado(id: number, estadoActual: boolean, nuevoEstado: boolean) {
    return this.supabaseService.getClient().from('proveedores')
      .update({ activo: nuevoEstado }).eq('id_proveedor', id)
      .eq('activo', estadoActual).select(this.columnas).maybeSingle<Proveedor>();
  }
}
