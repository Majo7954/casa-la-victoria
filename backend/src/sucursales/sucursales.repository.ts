import { Injectable } from '@nestjs/common';

import { SupabaseService } from '../supabase/supabase.service';

import type {
  ConsultaSucursales,
  DatosCrearSucursal,
  DatosActualizarSucursal,
  Sucursal,
} from './interfaces/sucursal.interface';

@Injectable()
export class SucursalesRepository {
  private readonly columnas = `
    id_sucursal,
    nombre,
    direccion,
    telefono,
    es_matriz,
    activo,
    fecha_creacion,
    fecha_actualizacion
  `;

  constructor(
    private readonly supabaseService: SupabaseService,
  ) {}

  async obtenerCodigoRol(idRol: number) {
    return this.supabaseService
      .getClient()
      .from('roles')
      .select('codigo')
      .eq('id_rol', idRol)
      .maybeSingle();
  }

  async listar(filtros: ConsultaSucursales) {
    const sucursales: Sucursal[] = [];
    const tamanoBloque = 100;

    let inicio = 0;

    while (true) {
      let consulta = this.supabaseService
        .getClient()
        .from('sucursales')
        .select(this.columnas);

      if (filtros.idSucursal !== undefined) {
        consulta = consulta.eq(
          'id_sucursal',
          filtros.idSucursal,
        );
      }

      if (filtros.activo !== undefined) {
        consulta = consulta.eq(
          'activo',
          filtros.activo,
        );
      }

      const { data, error } = await consulta
        .order('es_matriz', { ascending: false })
        .order('nombre', { ascending: true })
        .order('id_sucursal', { ascending: true })
        .range(inicio, inicio + tamanoBloque - 1);

      if (error) {
        return {
          data: null,
          error,
        };
      }

      const registros = (data ?? []) as Sucursal[];

      sucursales.push(...registros);

      if (registros.length < tamanoBloque) {
        break;
      }

      inicio += registros.length;
    }

    return {
      data: sucursales,
      error: null,
    };
  }

  async obtenerPorId(idSucursal: number) {
    return this.supabaseService
      .getClient()
      .from('sucursales')
      .select(this.columnas)
      .eq('id_sucursal', idSucursal)
      .maybeSingle<Sucursal>();
  }

  async crear(datos: DatosCrearSucursal) {
    return this.supabaseService
      .getClient()
      .from('sucursales')
      .insert({
        nombre: datos.nombre,
        direccion: datos.direccion,
        telefono: datos.telefono,
        es_matriz: false,
        activo: true,
      })
      .select(this.columnas)
      .single<Sucursal>();
  }

  async actualizar(
    idSucursal: number,
    datos: DatosActualizarSucursal,
  ) {
    return this.supabaseService
      .getClient()
      .from('sucursales')
      .update(datos)
      .eq('id_sucursal', idSucursal)
      .select(this.columnas)
      .maybeSingle<Sucursal>();
  }

  async cambiarEstado(
    idSucursal: number,
    estadoActual: boolean,
    nuevoEstado: boolean,
  ) {
    return this.supabaseService
      .getClient()
      .from('sucursales')
      .update({
        activo: nuevoEstado,
      })
      .eq('id_sucursal', idSucursal)
      .eq('activo', estadoActual)
      .select(this.columnas)
      .maybeSingle<Sucursal>();
  }
}