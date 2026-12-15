export interface DatosCrearProveedor {
  razon_social: string;
  nit: string | null;
  persona_contacto: string | null;
  telefono: string | null;
  correo: string | null;
  direccion: string | null;
  observaciones: string | null;
}

export type DatosActualizarProveedor = Partial<DatosCrearProveedor>;

export interface Proveedor extends DatosCrearProveedor {
  id_proveedor: number;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface ConsultaProveedores {
  activo?: boolean;
}

export interface ResultadoProveedores {
  proveedores: Proveedor[];
  paginacion: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
