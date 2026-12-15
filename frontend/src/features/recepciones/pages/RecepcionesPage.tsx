import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '../../../context/useAuth';
import { solicitarApi } from '../../../services/api-client';
import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';
import { SelectField } from '../../../components/ui/SelectField/SelectField';
import { Card } from '../../../components/ui/Card/Card';
import { Table } from '../../../components/ui/Table/Table';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Heading, Pager, Status, query, useApi, useCatalog, errorText, meters, money, today, printLabels, openLabelWindow } from '../../mercaderia/shared';
import type { List, Provider, Branch, Fabric, Label } from '../../mercaderia/shared';
type ReceiptRoll = {
    id_rollo: number;
    codigo_rollo: string;
    tela: Fabric;
    metros_iniciales: number;
    metros_disponibles: number;
    referencia_proveedor: string | null;
    precio_compra_total?: number;
    precio_compra_metro?: number;
};
type Receipt = {
    id_recepcion: number;
    codigo_recepcion: string;
    fecha_recepcion: string;
    fecha_registro: string;
    proveedor: Provider;
    sucursal: Branch;
    usuario: {
        nombres: string;
        apellidos: string;
    };
    cantidad_rollos: number;
    total_metros: number;
    total_compra?: string;
    referencia_compra: string | null;
    observaciones: string | null;
    rollos?: ReceiptRoll[];
};
export function RecepcionesPage() { const { usuario } = useAuth(); const admin = usuario?.rol.codigo === 'ADMINISTRADOR'; const [search, S] = useState(''); const [branch, B] = useState(''); const [provider, P] = useState(''); const [from, F] = useState(''); const [to, T] = useState(''); const [page, setPage] = useState(1); const branches = useCatalog<'sucursales', Branch>('/sucursales', 'sucursales', {}, admin); const providers = useCatalog<'proveedores', Provider>('/proveedores', 'proveedores'); const list = useApi<List<'recepciones', Receipt>>(query('/recepciones', { busqueda: search, id_sucursal: branch, id_proveedor: provider, fecha_desde: from, fecha_hasta: to, pagina: page, limite: 10 })); return <div className="mc-page"><Heading title="Recepción de mercadería" description="Historial de ingresos y rollos registrados." actions={<Link className="mc-primary-link" to="/app/recepciones/nueva">+ Nueva recepción</Link>}/><Card><div className="mc-filters"><InputField name="rec-buscar" label="Código de recepción" value={search} onChange={e => { S(e.target.value); setPage(1); }}/>{admin && <SelectField label="Sucursal" value={branch} onChange={e => { B(e.target.value); setPage(1); }}><option value="">Todas</option>{branches.data.map(b => <option key={b.id_sucursal} value={b.id_sucursal}>{b.nombre}</option>)}</SelectField>}<SelectField label="Proveedor" value={provider} onChange={e => { P(e.target.value); setPage(1); }}><option value="">Todos</option>{providers.data.map(p => <option key={p.id_proveedor} value={p.id_proveedor}>{p.razon_social}</option>)}</SelectField><InputField name="rec-desde" type="date" label="Desde" value={from} onChange={e => { F(e.target.value); setPage(1); }}/><InputField name="rec-hasta" type="date" label="Hasta" value={to} onChange={e => { T(e.target.value); setPage(1); }}/></div><Status error={branches.error || providers.error}/></Card><Card><Status {...list}/><Table label="Recepciones" rows={list.data?.recepciones ?? []} rowKey={r => r.id_recepcion} columns={[{ key: 'codigo', label: 'Código', render: r => <strong>{r.codigo_recepcion}</strong> }, { key: 'fecha', label: 'Fecha', render: r => r.fecha_recepcion }, { key: 'proveedor', label: 'Proveedor', render: r => r.proveedor.razon_social }, { key: 'sucursal', label: 'Sucursal', render: r => r.sucursal.nombre }, { key: 'rollos', label: 'Rollos', render: r => r.cantidad_rollos }, { key: 'metros', label: 'Metros', render: r => meters(r.total_metros) }, ...(admin ? [{ key: 'costo', label: 'Total compra', render: (r: Receipt) => r.total_compra == null ? '—' : money(r.total_compra) }] : []), { key: 'detalle', label: 'Acción', render: r => <Link to={`/app/recepciones/${r.id_recepcion}`}>Ver detalle</Link> }]}/><Pager page={list.data?.paginacion} onChange={setPage}/></Card></div>; }
type DraftRoll = {
    key: string;
    id_tela: string;
    metros: string;
    costo: string;
    referencia: string;
};
const newRoll = (): DraftRoll => ({ key: crypto.randomUUID(), id_tela: '', metros: '', costo: '', referencia: '' });
type Payload = {
    id_solicitud: string;
    id_sucursal: number;
    id_proveedor: number;
    fecha_recepcion: string;
    referencia_compra: string | null;
    observaciones: string | null;
    rollos: {
        id_tela: number;
        metros_iniciales: number;
        precio_compra_total: number;
        referencia_proveedor: string | null;
    }[];
};
export function RegistroRecepcionPage() {
    const { usuario, accessToken } = useAuth();
    const admin = usuario?.rol.codigo === 'ADMINISTRADOR';
    const navigate = useNavigate();
    const [branch, B] = useState(String(usuario?.sucursal.id_sucursal ?? ''));
    const [provider, P] = useState('');
    const [date, D] = useState(today);
    const [reference, R] = useState('');
    const [notes, N] = useState('');
    const [rolls, setRolls] = useState<DraftRoll[]>(() => [newRoll()]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [pending, setPending] = useState<Payload | null>(null);
    useEffect(() => { if (!pending)
        return; const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [pending]);
    const providers = useCatalog<'proveedores', Provider>('/proveedores', 'proveedores', { estado: 'ACTIVO' });
    const branches = useCatalog<'sucursales', Branch>('/sucursales', 'sucursales', { estado: 'ACTIVA' }, admin);
    const fabrics = useCatalog<'telas', Fabric>('/recepciones/catalogo-telas', 'telas');
    const totalM = rolls.reduce((s, r) => s + Math.round(Number(r.metros) * 100), 0) / 100;
    const totalC = rolls.reduce((s, r) => s + Math.round(Number(r.costo) * 100), 0) / 100;
    function update(key: string, field: keyof DraftRoll, value: string) { setRolls(rs => rs.map(r => r.key === key ? { ...r, [field]: value } : r)); }
    async function save() { if (!accessToken || busy)
        return; setError(''); const body = pending ?? { id_solicitud: crypto.randomUUID(), id_sucursal: Number(branch), id_proveedor: Number(provider), fecha_recepcion: date, referencia_compra: reference.trim() || null, observaciones: notes.trim() || null, rollos: rolls.map(r => ({ id_tela: Number(r.id_tela), metros_iniciales: Number(r.metros), precio_compra_total: Number(r.costo), referencia_proveedor: r.referencia.trim() || null })) }; if (!pending && !window.confirm(`Confirmar recepción de ${rolls.length} rollos y ${meters(totalM)}? No podrá editarla posteriormente.`))
        return; setPending(body); setBusy(true); try {
        const r = await solicitarApi<{
            recepcion: {
                id_recepcion: number;
            };
        }>('/recepciones', accessToken, { method: 'POST', body });
        navigate(`/app/recepciones/${r.recepcion.id_recepcion}`, { replace: true });
    }
    catch (e) {
        setError(errorText(e));
        if (e instanceof Error && 'status' in e && [400, 403, 404].includes(Number(e.status)))
            setPending(null);
    }
    finally {
        setBusy(false);
    } }
    return <div className="mc-page"><Heading title="Registrar recepción" description="Registra los rollos individuales y su metraje de ingreso." actions={!pending && <Link to="/app/recepciones">Volver al historial</Link>}/><Status error={error || providers.error || branches.error || fabrics.error} loading={providers.loading || branches.loading || fabrics.loading}/>{pending && !busy && <Alert variant="warning">No se confirmó el resultado de la solicitud. No abandones la página: reintenta con los mismos datos para evitar duplicados.</Alert>}<form className="mc-form" onSubmit={e => { e.preventDefault(); void save(); }}><fieldset disabled={busy || !!pending} className="mc-form"><Card titulo="Datos de recepción"><div className="mc-grid"><SelectField label="Proveedor" required value={provider} onChange={e => P(e.target.value)}><option value="">Seleccionar proveedor</option>{providers.data.map(p => <option key={p.id_proveedor} value={p.id_proveedor}>{p.razon_social}</option>)}</SelectField>{admin ? <SelectField label="Sucursal de destino" required value={branch} onChange={e => B(e.target.value)}><option value="">Seleccionar sucursal</option>{branches.data.map(b => <option key={b.id_sucursal} value={b.id_sucursal}>{b.nombre}</option>)}</SelectField> : <InputField name="rec-sucursal" label="Sucursal" value={usuario?.sucursal.nombre ?? ''} readOnly/>}<InputField name="rec-fecha" label="Fecha de recepción" type="date" required max={today()} value={date} onChange={e => D(e.target.value)}/><InputField name="rec-ref" label="Referencia de compra (opcional)" maxLength={150} value={reference} onChange={e => R(e.target.value)}/></div><label className="mc-textarea">Observaciones<textarea maxLength={2000} value={notes} onChange={e => N(e.target.value)}/></label></Card><Card titulo="Detalle de rollos" descripcion="Cada rollo tendrá un código alfanumérico individual." acciones={<Button variant="outline" disabled={rolls.length >= 500} onClick={() => setRolls(r => [...r, newRoll()])}>+ Añadir rollo</Button>}><div className="mc-stack">{rolls.map((r, i) => <section key={r.key} className="mc-roll-row"><div className="mc-roll-head"><strong>Rollo {i + 1}</strong><Button size="sm" variant="danger" disabled={rolls.length === 1} onClick={() => setRolls(rs => rs.filter(x => x.key !== r.key))}>Quitar</Button></div><div className="mc-grid"><SelectField label="Tela" required value={r.id_tela} onChange={e => update(r.key, 'id_tela', e.target.value)}><option value="">Seleccionar tela</option>{fabrics.data.map(f => <option key={f.id_tela} value={f.id_tela}>{f.nombre} · {f.color} · {f.ancho} m</option>)}</SelectField><InputField name={`metros-${r.key}`} label="Metraje inicial (m)" type="number" min="0.01" max="9999999999.99" step="0.01" required value={r.metros} onChange={e => update(r.key, 'metros', e.target.value)}/><InputField name={`costo-${r.key}`} label="Precio de compra total (Bs)" type="number" min="0.01" max="999999999999.99" step="0.01" required value={r.costo} onChange={e => update(r.key, 'costo', e.target.value)}/><InputField name={`unidad-${r.key}`} label="Compra por metro" readOnly value={Number(r.metros) > 0 ? money(Number(r.costo) / Number(r.metros)) : '—'}/><InputField name={`ref-${r.key}`} label="Referencia del proveedor" maxLength={150} value={r.referencia} onChange={e => update(r.key, 'referencia', e.target.value)}/></div></section>)}</div></Card></fieldset><div className="mc-total">{rolls.length} rollos · {meters(totalM)} · Total compra: {money(totalC)}</div><div className="mc-actions"><Button type="submit" isLoading={busy} disabled={providers.loading || fabrics.loading || branches.loading}>{pending ? 'Reintentar misma solicitud' : 'Confirmar recepción'}</Button>{!pending && <Link to="/app/recepciones">Cancelar</Link>}</div></form></div>;
}
export function RecepcionDetallePage() { const { id } = useParams(); const { accessToken, usuario } = useAuth(); const admin = usuario?.rol.codigo === 'ADMINISTRADOR'; const data = useApi<{
    recepcion: Receipt;
}>(id ? `/recepciones/${id}` : null); const [error, E] = useState(''); const [busy, B] = useState(false); const r = data.data?.recepcion; async function labels(roll?: number) { if (!accessToken || busy)
    return; E(''); B(true); let w: Window | undefined; try {
    w = openLabelWindow();
    if (roll) {
        const x = await solicitarApi<{
            etiqueta: Label;
        }>(`/recepciones/rollos/${roll}/etiqueta`, accessToken);
        printLabels([x.etiqueta], w);
    }
    else {
        const x = await solicitarApi<{
            etiquetas: Label[];
        }>(`/recepciones/${id}/etiquetas`, accessToken);
        printLabels(x.etiquetas, w);
    }
}
catch (e) {
    w?.close();
    E(errorText(e));
}
finally {
    B(false);
} } return <div className="mc-page"><Heading title={r?.codigo_recepcion ?? 'Detalle de recepción'} description="Recepción confirmada · historial inalterable" actions={<><Link to="/app/recepciones">Volver al historial</Link>{r && <Button isLoading={busy} onClick={() => void labels()}>Imprimir etiquetas</Button>}</>}/><Status error={data.error || error} loading={data.loading}/>{r && <><Card titulo="Información de recepción"><dl className="mc-meta">{[['Proveedor', r.proveedor.razon_social], ['Sucursal', r.sucursal.nombre], ['Fecha de recepción', r.fecha_recepcion], ['Responsable', `${r.usuario.nombres} ${r.usuario.apellidos}`], ['Referencia', r.referencia_compra ?? '—'], ['Observaciones', r.observaciones ?? '—'], ['Total rollos', r.cantidad_rollos], ['Metraje recibido', meters(r.total_metros)], ...(admin && r.total_compra != null ? [['Total de compra', money(r.total_compra)]] : [])].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card><Card titulo="Rollos recibidos"><Table label="Rollos recibidos" rows={r.rollos ?? []} rowKey={x => x.id_rollo} columns={[{ key: 'codigo', label: 'Código', render: x => <Link to={`/app/inventario/rollos/${x.id_rollo}`}>{x.codigo_rollo}</Link> }, { key: 'tela', label: 'Tela', render: x => `${x.tela.nombre} · ${x.tela.color}` }, { key: 'inicial', label: 'Metraje inicial', render: x => meters(x.metros_iniciales) }, { key: 'saldo', label: 'Saldo actual', render: x => meters(x.metros_disponibles) }, ...(admin ? [{ key: 'costo', label: 'Compra total', render: (x: ReceiptRoll) => x.precio_compra_total == null ? '—' : money(x.precio_compra_total) }, { key: 'unitario', label: 'Compra/m', render: (x: ReceiptRoll) => x.precio_compra_metro == null ? '—' : money(x.precio_compra_metro) }] : []), { key: 'etiqueta', label: 'Etiqueta', render: x => <Button size="sm" variant="outline" disabled={busy} onClick={() => void labels(x.id_rollo)}>Imprimir</Button> }]}/></Card></>}</div>; }
