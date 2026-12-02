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

export interface UsuarioConsultaSucursales {
  id_rol: number;
  id_sucursal: number;
}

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