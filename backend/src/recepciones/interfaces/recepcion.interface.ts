export interface RolloRecepcion {
  id_rollo: number;
  codigo_rollo: string;
  id_tela: number;
  metros_iniciales: number;
  metros_disponibles: number;
  referencia_proveedor: string | null;
  tela: { id_tela: number; nombre: string; color: string; ancho: number };
}
export interface DetalleRecepcion {
  id_detalle_recepcion: number;
  precio_compra_total?: number;
  rollo: RolloRecepcion | RolloRecepcion[] | null;
}
export interface Recepcion {
  id_recepcion: number;
  codigo_recepcion: string;
  id_proveedor: number;
  id_sucursal: number;
  id_usuario: string;
  fecha_recepcion: string;
  fecha_registro: string;
  referencia_compra: string | null;
  observaciones: string | null;
  proveedor: { id_proveedor: number; razon_social: string };
  sucursal: { id_sucursal: number; nombre: string };
  usuario: { id_usuario: string; nombres: string; apellidos: string };
  detalles: DetalleRecepcion[];
}
export interface ResultadoRegistro {
  id_recepcion: number;
  codigo_recepcion: string;
  id_solicitud: string;
  id_sucursal: number;
  cantidad_rollos: number;
  total_metros: number;
  solicitud_repetida: boolean;
  rollos: Array<{
    id_rollo: number; codigo_rollo: string; id_tela: number;
    metros_iniciales: number; metros_disponibles: number; id_ultimo_movimiento: number;
  }>;
}
