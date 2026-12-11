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

export type EstadoSucursal = 'ACTIVA' | 'INACTIVA';

export interface ConsultarSucursalesParams {
  busqueda?: string;
  estado?: EstadoSucursal;
  pagina?: number;
  limite?: number;
}

export interface PaginacionSucursales {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface RespuestaSucursales {
  sucursales: Sucursal[];
  paginacion: PaginacionSucursales;
}

export interface CrearSucursalDatos {
  nombre: string;
  direccion: string;
  telefono?: string | null;
}

export type ActualizarSucursalDatos = Partial<CrearSucursalDatos>;

export interface RespuestaSucursal {
  sucursal: Sucursal;
}

export interface RespuestaOperacionSucursal extends RespuestaSucursal {
  mensaje: string;
}
