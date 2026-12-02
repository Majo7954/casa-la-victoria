import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { TipoTela } from './interfaces/tela.interface';

@Injectable()
export class TiposTelaRepository {
  constructor(private readonly supabaseService: SupabaseService) {}

  async listar() {
    const tipos: TipoTela[] = [];
    const bloque = 100;
    for (let inicio = 0; ; inicio += bloque) {
      const { data, error } = await this.supabaseService.getClient()
        .from('tipos_tela').select('id_tipo_tela,nombre,fecha_creacion')
        .order('nombre').order('id_tipo_tela').range(inicio, inicio + bloque - 1);
      if (error) return { data: null, error };
      const filas = (data ?? []) as TipoTela[];
      tipos.push(...filas);
      if (filas.length < bloque) return { data: tipos, error: null };
    }
  }

  async crear(nombre: string) {
    return this.supabaseService.getClient().from('tipos_tela')
      .insert({ nombre }).select('id_tipo_tela,nombre,fecha_creacion').single<TipoTela>();
  }
}
