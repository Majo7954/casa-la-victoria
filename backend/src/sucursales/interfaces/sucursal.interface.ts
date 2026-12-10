import type { UsuarioConsulta } from '../../auth/alcance-consulta';

export interface Sucursal {
  id_sucursal: number;
  nombre: string;
  direccion: string;
  telefono: string | null;
  es_matriz: boolean;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export type UsuarioConsultaSucursales = UsuarioConsulta;

export interface DatosCrearSucursal {
  nombre: string;
  direccion: string;
  telefono: string | null;
}

export interface DatosActualizarSucursal {
  nombre?: string;
  direccion?: string;
  telefono?: string | null;
}

export interface ConsultaSucursales {
  idSucursal?: number;
  activo?: boolean;
}

export interface ResultadoSucursales {
  sucursales: Sucursal[];
  paginacion: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}