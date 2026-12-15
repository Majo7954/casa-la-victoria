import { useEffect, useState } from 'react';
import { solicitarApi } from '../../services/api-client';
import { useAuth } from '../../context/useAuth';
import { Alert } from '../../components/ui/Alert/Alert';
import { Pagination } from '../../components/ui/Pagination/Pagination';
import type { ReactNode } from 'react';
import './mercaderia.css';
export type Page = {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
};
export type List<K extends string, T> = Record<K, T[]> & {
    paginacion: Page;
};
export const money = (n: number | string) => {
    if (typeof n === 'string' && /^\d+\.\d{2}$/.test(n)) {
        const [whole, cents] = n.split('.');
        return `Bs ${BigInt(whole).toLocaleString('es-BO')},${cents}`;
    }
    return `Bs ${Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
export const meters = (n: number) => `${Number(n).toFixed(2)} m`;
export const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const part = (type: string) => parts.find(p => p.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
};
export const errorText = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la operación.';
export function query(path: string, params: Record<string, string | number | undefined>) { const q = new URLSearchParams(); Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '')
    q.set(k, String(v)); }); return `${path}?${q}`; }
export function useApi<T>(path: string | null, revision = 0) { const { accessToken } = useAuth(); const [data, setData] = useState<T>(); const [error, setError] = useState(''); const [loading, setLoading] = useState(false); useEffect(() => { if (!path || !accessToken) {
    setData(undefined);
    setLoading(false);
    setError('');
    return;
} const c = new AbortController(); setLoading(true); setError(''); setData(undefined); solicitarApi<T>(path, accessToken, { signal: c.signal }).then(v => { if (!c.signal.aborted)
    setData(v); }).catch(e => { if (!c.signal.aborted)
    setError(errorText(e)); }).finally(() => { if (!c.signal.aborted)
    setLoading(false); }); return () => c.abort(); }, [path, accessToken, revision]); return { data, error, loading }; }
export async function allPages<K extends string, T>(path: string, key: K, token: string, params: Record<string, string | number | undefined> = {}, signal?: AbortSignal) { const out: T[] = []; let page = 1; while (true) {
    const r = await solicitarApi<List<K, T>>(query(path, { ...params, pagina: page, limite: 100 }), token, { signal });
    out.push(...r[key]);
    if (page >= r.paginacion.totalPaginas)
        return out;
    page++;
} }
export function useCatalog<K extends string, T>(path: string, key: K, params: Record<string, string | number | undefined> = {}, enabled = true) { const { accessToken } = useAuth(); const [data, setData] = useState<T[]>([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(false); const serialized = JSON.stringify(params); useEffect(() => { if (!accessToken || !enabled)
    return; const c = new AbortController(); setLoading(true); setError(''); allPages<K, T>(path, key, accessToken, JSON.parse(serialized), c.signal).then(r => { if (!c.signal.aborted)
    setData(r); }).catch(e => { if (!c.signal.aborted)
    setError(errorText(e)); }).finally(() => { if (!c.signal.aborted)
    setLoading(false); }); return () => c.abort(); }, [path, key, serialized, accessToken, enabled]); return { data, error, loading }; }
export function Heading({ title, description, actions }: {
    title: string;
    description: string;
    actions?: ReactNode;
}) { return <header className="mc-heading"><div><h2>{title}</h2><p>{description}</p></div><div className="mc-actions">{actions}</div></header>; }
export function Status({ error, loading }: {
    error?: string;
    loading?: boolean;
}) { return <>{error && <Alert variant="error">{error}</Alert>}{loading && <p role="status">Cargando información…</p>}</>; }
export function Pager({ page, onChange, loading }: {
    page?: Page;
    onChange: (p: number) => void;
    loading?: boolean;
}) { return page ? <Pagination {...page} onChange={onChange} loading={loading}/> : null; }
export type Branch = {
    id_sucursal: number;
    nombre: string;
};
export type Fabric = {
    id_tela: number;
    nombre: string;
    color: string;
    ancho: number;
    precio_venta?: number;
    activo?: boolean;
    tipo_tela?: {
        nombre: string;
    };
};
export type Provider = {
    id_proveedor: number;
    razon_social: string;
    nit: string | null;
    persona_contacto: string | null;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    observaciones: string | null;
    activo: boolean;
};
export type Roll = {
    id_rollo: number;
    codigo_rollo: string;
    id_tela: number;
    id_sucursal: number;
    tela: Fabric;
    sucursal: Branch;
    metros_disponibles: number;
    estado: 'DISPONIBLE' | 'AGOTADO';
    metros_iniciales?: number;
    referencia_proveedor?: string | null;
    id_ultimo_movimiento?: number;
};
export type Movement = {
    id_movimiento: number;
    id_rollo: number;
    tipo_movimiento: string;
    saldo_anterior: number;
    variacion_metros: number;
    saldo_resultante: number;
    fecha_registro: string;
    rollo: Roll;
    usuario: {
        nombres: string;
        apellidos: string;
    };
    ajuste?: {
        motivo: string;
        observaciones?: string;
    } | null;
    descarte?: {
        descripcion?: string;
        motivo: {
            nombre: string;
        };
    } | null;
};
export type Label = {
    id_rollo: number;
    codigo_rollo: string;
    codigo_recepcion: string;
    tela: string;
    color: string;
    ancho: number;
    metros_iniciales: number;
    sucursal: string;
    fecha_recepcion: string;
};
export function openLabelWindow() { const w = window.open('', '_blank', 'width=750,height=650'); if (!w)
    throw new Error('Permita las ventanas emergentes para imprimir las etiquetas.'); w.opener = null; w.document.body.textContent = 'Cargando etiquetas…'; return w; }
export function printLabels(labels: Label[], w: Window) { w.document.body.replaceChildren(); const doc = w.document; doc.title = 'Etiquetas de rollos'; const style = doc.createElement('style'); style.textContent = 'body{font:14px Arial;margin:20px}article{border:1px solid #315e48;padding:14px;margin:0 0 12px;break-inside:avoid}h2{font-size:22px;margin:8px 0;color:#315e48}p{margin:5px 0}@media print{button{display:none}}'; doc.head.append(style); const button = doc.createElement('button'); button.textContent = 'Imprimir'; button.onclick = () => w.print(); doc.body.append(button); for (const l of labels) {
    const a = doc.createElement('article');
    for (const [i, s] of ['Casa La Victoria', l.codigo_rollo, `${l.tela} · ${l.color} · Ancho ${l.ancho} m`, `Metraje inicial: ${meters(l.metros_iniciales)}`, `${l.sucursal} · ${l.codigo_recepcion} · ${l.fecha_recepcion}`].entries()) {
        const p = doc.createElement(i === 1 ? 'h2' : 'p');
        p.textContent = s;
        a.append(p);
    }
    doc.body.append(a);
} }
