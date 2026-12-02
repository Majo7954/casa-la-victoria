export interface TipoTela {
  id_tipo_tela: number;
  nombre: string;
  fecha_creacion: string;
}

export interface SucursalAsociada {
  id_sucursal: number;
  nombre: string;
  activo: boolean;
}

export interface Tela {
  id_tela: number;
  id_tipo_tela: number;
  nombre: string;
  color: string;
  ancho: number;
  precio_venta: number;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
  tipo_tela: TipoTela;
  sucursales: SucursalAsociada[];
}

export type EstadoTela = 'ACTIVA' | 'INACTIVA';

export interface ConsultarTelasParams {
  busqueda?: string;
  id_tipo_tela?: number;
  id_sucursal?: number;
  estado?: EstadoTela;
  pagina?: number;
  limite?: number;
}

export interface PaginacionTelas {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface RespuestaTelas {
  telas: Tela[];
  paginacion: PaginacionTelas;
}

export interface RespuestaTela {
  tela: Tela;
}

export interface CrearTelaDatos {
  id_tipo_tela: number;
  nombre: string;
  color: string;
  ancho: number;
  precio_venta: number;
  ids_sucursales: number[];
}

export type ActualizarTelaDatos = Partial<Omit<CrearTelaDatos, 'precio_venta'>>;

export interface RespuestaOperacionTela {
  mensaje: string;
  id_tela: number;
}

export interface RespuestaEstadoTela {
  mensaje: string;
  tela: Pick<Tela, 'id_tela' | 'activo' | 'fecha_actualizacion'>;
}

export interface RespuestaPrecioTela {
  mensaje: string;
  tela: Pick<Tela, 'id_tela' | 'precio_venta' | 'fecha_actualizacion'>;
}

export interface RespuestaTiposTela {
  tipos_tela: TipoTela[];
}

export interface CrearTipoTelaDatos {
  nombre: string;
}

export interface RespuestaRegistroTipoTela {
  mensaje: string;
  tipo_tela: TipoTela;
}
