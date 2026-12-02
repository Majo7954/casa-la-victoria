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

export interface TelaFila extends Omit<Tela, 'sucursales'> {
  asociaciones: { id_sucursal: number; sucursal: SucursalAsociada }[];
}

export interface UsuarioConsultaTelas {
  id_rol: number;
  id_sucursal: number;
}

export interface AlcanceTelas {
  idSucursal?: number;
  activo?: boolean;
  idTipoTela?: number;
}

export interface ResultadoTelas {
  telas: Tela[];
  paginacion: { pagina: number; limite: number; total: number; totalPaginas: number };
}

export interface ConsultaSucursalActiva {
  validarSucursalActiva(idSucursal: number): Promise<void>;
}

export const CONSULTA_SUCURSAL_ACTIVA = Symbol('CONSULTA_SUCURSAL_ACTIVA');
