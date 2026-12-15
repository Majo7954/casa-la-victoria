export interface EstadoCaja {
  id_sucursal: number;
  estado: 'ABIERTA' | 'CERRADA';
  id_caja: number | null;
  codigo_caja: string | null;
  fecha_apertura: string | null;
}
export interface Caja extends Omit<EstadoCaja, 'id_caja' | 'codigo_caja' | 'fecha_apertura'> {
  id_caja: number;
  codigo_caja: string;
  fecha_apertura: string;
  id_usuario_apertura: string;
  monto_inicial: number;
  id_usuario_cierre: string | null;
  fecha_cierre: string | null;
  total_ventas_efectivo: number | null;
  total_ventas_qr: number | null;
  efectivo_esperado: number | null;
  efectivo_contado: number | null;
  diferencia: number | null;
  motivo_diferencia: string | null;
  total_ventas?: number;
  cantidad_ventas?: number;
  sucursal?: { id_sucursal: number; nombre: string };
  usuario_apertura?: { id_usuario: string; nombres: string; apellidos: string };
  usuario_cierre?: { id_usuario: string; nombres: string; apellidos: string } | null;
}
