import { useState } from 'react';
import { useAuth } from '../../context/useAuth';
import { Button } from '../../components/ui/Button/Button';
import { Badge } from '../../components/ui/Badge/Badge';
import { InputField } from '../../components/ui/InputField/InputField';
import { SelectField } from '../../components/ui/SelectField/SelectField';
import { useCatalog, money, Status } from '../mercaderia/shared';
import type { Branch, Fabric } from '../mercaderia/shared';
import type { ReactNode } from 'react';
import './comercial.css';
export type EstadoCaja = { id_sucursal: number; estado: 'ABIERTA' | 'CERRADA'; id_caja: number | null; codigo_caja: string | null; fecha_apertura: string | null };
export type Persona = { nombres: string; apellidos: string };
export type Caja = Omit<EstadoCaja, 'id_caja' | 'codigo_caja' | 'fecha_apertura'> & { id_caja: number; codigo_caja: string; fecha_apertura: string; monto_inicial: number; fecha_cierre: string | null; total_ventas_efectivo: number | null; total_ventas_qr: number | null; efectivo_esperado: number | null; efectivo_contado: number | null; diferencia: number | null; motivo_diferencia: string | null; total_ventas?: number; cantidad_ventas?: number; sucursal?: Branch; usuario_apertura?: Persona; usuario_cierre?: Persona | null };
export type Pago = { metodo_pago: 'EFECTIVO' | 'QR'; monto: number };
export type Detalle = { id_detalle_venta: number; id_rollo: number; codigo_rollo: string; id_tela: number; tela?: Fabric; metros_vendidos: number; precio_venta_metro: number; subtotal: number };
export type Venta = { id_venta: number; codigo_venta: string; id_caja: number; id_sucursal: number; referencia_cliente: string | null; total_venta: number; fecha_registro: string; pagos: Pago[]; detalles?: Detalle[]; sucursal?: Branch; usuario?: Persona; caja?: { codigo_caja: string }; solicitud_repetida?: boolean };
export const fechaHora = (s?: string | null) => s ? new Date(s).toLocaleString('es-BO', { timeZone: 'America/La_Paz' }) : '—';
export const nombrePersona = (p?: Persona | null) => p ? `${p.nombres} ${p.apellidos}` : '—';
export const importe = (n?: number | null) => n == null ? '—' : money(n);
export const metodo = (p: Pago[]) => p.length === 2 ? 'Mixto' : p[0]?.metodo_pago === 'QR' ? 'QR' : p[0]?.metodo_pago === 'EFECTIVO' ? 'Efectivo' : '—';
// Enteros de centésimas para evitar errores de coma flotante en los subtotales.
export function centesimas(v: string | number): bigint | null { const s = String(v); if (!/^\d+(\.\d{1,2})?$/.test(s)) return null; const [a,b=''] = s.split('.'); return BigInt(a)*100n + BigInt(b.padEnd(2,'0')); }
export const maxDinero = 99999999999999n;
export const maxMetros = 999999999999n;
export const decimal = (n: bigint) => Number(n)/100;
export const subtotalCentavos = (m: bigint, p: bigint) => (m*p+50n)/100n;
export function Estado({ estado }: { estado: EstadoCaja['estado'] }) { return <Badge variant={estado === 'ABIERTA' ? 'success' : 'neutral'}>{estado === 'ABIERTA' ? 'Caja abierta' : 'Caja cerrada'}</Badge>; }
export function SucursalActual({ children, bloqueada = false }: { children: (id: number) => ReactNode; bloqueada?: boolean }) { const { usuario } = useAuth(); const admin = usuario?.rol.codigo === 'ADMINISTRADOR'; const [id, setId] = useState(usuario?.sucursal.id_sucursal ?? 0); const branches = useCatalog<'sucursales', Branch>('/sucursales','sucursales',{estado:'ACTIVA'},admin); return <>{admin && <SelectField label="Sucursal activa" value={id} disabled={bloqueada} onChange={e=>setId(Number(e.target.value))}>{branches.data.map(b=><option key={b.id_sucursal} value={b.id_sucursal}>{b.nombre}</option>)}</SelectField>}{admin && <Status error={branches.error} loading={branches.loading}/>} {!admin && <p className="co-muted">Sucursal: {usuario?.sucursal.nombre}</p>}{id>0 && children(id)}</>; }
export type Filtros = { busqueda: string; id_sucursal: string; fecha_desde: string; fecha_hasta: string; estado: string; pagina: number };
export const filtrosIniciales: Filtros = { busqueda:'', id_sucursal:'', fecha_desde:'', fecha_hasta:'', estado:'', pagina:1 };
export function FiltrosComerciales({ value, onChange, cajas = false }: { value: Filtros; onChange: (v:Filtros)=>void; cajas?: boolean }) { const {usuario}=useAuth(); const admin=usuario?.rol.codigo==='ADMINISTRADOR'; const branches=useCatalog<'sucursales',Branch>('/sucursales','sucursales',{},admin); const update=(k:keyof Filtros,v:string)=>onChange({...value,[k]:v,pagina:1}); return <><div className="mc-filters"><InputField name="co-busqueda" label="Código" maxLength={40} value={value.busqueda} onChange={e=>update('busqueda',e.target.value.replace(/[^a-zA-Z0-9-]/g,''))}/>{admin&&<SelectField label="Sucursal" value={value.id_sucursal} onChange={e=>update('id_sucursal',e.target.value)}><option value="">Todas</option>{branches.data.map(b=><option key={b.id_sucursal} value={b.id_sucursal}>{b.nombre}</option>)}</SelectField>}{cajas&&<SelectField label="Estado" value={value.estado} onChange={e=>update('estado',e.target.value)}><option value="">Todas</option><option value="ABIERTA">Abiertas</option><option value="CERRADA">Cerradas</option></SelectField>}<InputField name="co-desde" label="Desde" type="date" value={value.fecha_desde} onChange={e=>update('fecha_desde',e.target.value)}/><InputField name="co-hasta" label="Hasta" type="date" value={value.fecha_hasta} onChange={e=>update('fecha_hasta',e.target.value)}/><Button variant="outline" onClick={()=>onChange({...filtrosIniciales})}>Limpiar filtros</Button></div><Status error={branches.error}/></>; }
export function Indicador({ label, value }: {label:string;value:ReactNode}) { return <div className="co-indicator"><span>{label}</span><strong>{value}</strong></div>; }
