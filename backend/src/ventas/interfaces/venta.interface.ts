import type { PagoVentaDto } from '../dto/ventas.dto';
export interface DetalleVenta {
  id_detalle_venta: number;
  id_rollo: number;
  id_movimiento?: number;
  codigo_rollo: string;
  id_tela: number;
  metros_vendidos: number;
  precio_venta_metro: number;
  subtotal: number;
  tela?: { id_tela: number; nombre: string; color: string; ancho: number };
}
export interface VentaBase {
  id_venta: number;
  codigo_venta: string;
  id_caja: number;
  id_usuario: string;
  referencia_cliente: string | null;
  total_venta: number;
  fecha_registro: string;
  pagos: PagoVentaDto[];
}
export interface ResultadoVenta extends VentaBase {
  id_sucursal: number;
  solicitud_repetida: boolean;
  detalles: DetalleVenta[];
}
export interface VentaConsulta extends VentaBase {
  caja: { id_caja: number; codigo_caja: string; id_sucursal: number; sucursal: { id_sucursal: number; nombre: string } };
  usuario: { id_usuario: string; nombres: string; apellidos: string };
  detalles?: (Omit<DetalleVenta, 'codigo_rollo' | 'id_tela' | 'tela'> & {
    rollo: { id_rollo: number; codigo_rollo: string; id_tela: number; existencia: { tela: NonNullable<DetalleVenta['tela']> } };
  })[];
}
