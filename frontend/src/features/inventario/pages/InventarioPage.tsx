import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../../../context/useAuth';
import { solicitarApi } from '../../../services/api-client';
import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';
import { SelectField } from '../../../components/ui/SelectField/SelectField';
import { Card } from '../../../components/ui/Card/Card';
import { Table } from '../../../components/ui/Table/Table';
import { Badge } from '../../../components/ui/Badge/Badge';
import { Modal } from '../../../components/ui/Modal/Modal';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Heading, Pager, Status, query, useApi, useCatalog, errorText, meters, money, printLabels, openLabelWindow } from '../../mercaderia/shared';
import type { List, Fabric, Branch, Roll, Movement, Label } from '../../mercaderia/shared';
type Stock = {
    id_tela: number;
    id_sucursal: number;
    tela: Fabric;
    sucursal: Branch;
    metros_disponibles: number;
    rollos_disponibles: number;
    rollos_agotados?: number;
};
type Reason = {
    id_motivo_descarte: number;
    codigo: string;
    nombre: string;
    requiere_descripcion: boolean;
};
export function InventarioPage() { const { usuario } = useAuth(); const admin = usuario?.rol.codigo === 'ADMINISTRADOR'; const seller = usuario?.rol.codigo === 'VENDEDOR'; const [params, setParams] = useSearchParams(); const tab = params.get('vista') === 'rollos' ? 'rollos' : 'existencias'; const fabric = params.get('id_tela') ?? ''; const [search, S] = useState(''); const [branch, B] = useState(params.get('id_sucursal') ?? ''); const [state, T] = useState(''); const [page, P] = useState(1); const branches = useCatalog<'sucursales', Branch>('/sucursales', 'sucursales', {}, admin); const filters = { busqueda: search, id_sucursal: admin ? branch : undefined, id_tela: fabric, pagina: page, limite: 10 }; const stocks = useApi<List<'existencias', Stock>>(tab === 'existencias' ? query('/inventario/existencias', filters) : null); const rolls = useApi<List<'rollos', Roll>>(tab === 'rollos' ? query('/inventario/rollos', { ...filters, estado: state }) : null); const total = tab === 'existencias' ? stocks.data?.paginacion : rolls.data?.paginacion; return <div className="mc-page"><Heading title="Existencias de telas" description="Consulta de disponibilidad por tela, sucursal y rollo." actions={!seller && <Link to="/app/inventario/movimientos">Historial de movimientos</Link>}/><div className="mc-tabs"><Button variant={tab === 'existencias' ? 'primary' : 'outline'} onClick={() => { setParams({}); P(1); }}>Existencias por tela</Button><Button variant={tab === 'rollos' ? 'primary' : 'outline'} onClick={() => { setParams({ vista: 'rollos' }); P(1); }}>Rollos individuales</Button></div><Card><div className="mc-filters"><InputField name="inv-buscar" label="Buscar tela, color o código" value={search} onChange={e => { S(e.target.value); P(1); }}/>{admin && <SelectField label="Sucursal" value={branch} onChange={e => { B(e.target.value); P(1); }}><option value="">Todas</option>{branches.data.map(b => <option key={b.id_sucursal} value={b.id_sucursal}>{b.nombre}</option>)}</SelectField>}{tab === 'rollos' && !seller && <SelectField label="Estado" value={state} onChange={e => { T(e.target.value); P(1); }}><option value="">Todos</option><option value="DISPONIBLE">Disponibles</option><option value="AGOTADO">Agotados</option></SelectField>}{fabric && <Button variant="outline" onClick={() => { setParams({ vista: tab }); P(1); }}>Quitar filtro de tela</Button>}</div><Status error={branches.error}/></Card><Card><Status error={tab === 'existencias' ? stocks.error : rolls.error} loading={tab === 'existencias' ? stocks.loading : rolls.loading}/>{tab === 'existencias' ? <Table label="Existencias por tela" rows={stocks.data?.existencias ?? []} rowKey={x => `${x.id_sucursal}:${x.id_tela}`} columns={[{ key: 'tela', label: 'Tela', render: x => <strong>{x.tela.nombre}</strong> }, { key: 'color', label: 'Color / ancho', render: x => `${x.tela.color} / ${x.tela.ancho} m` }, { key: 'sucursal', label: 'Sucursal', render: x => x.sucursal.nombre }, { key: 'saldo', label: 'Disponible', render: x => meters(x.metros_disponibles) }, { key: 'rollos', label: 'Rollos disponibles', render: x => x.rollos_disponibles }, ...(!seller ? [{ key: 'agotados', label: 'Agotados', render: (x: Stock) => x.rollos_agotados ?? 0 }] : []), { key: 'precio', label: 'Precio/m', render: x => money(x.tela.precio_venta ?? 0) }, { key: 'accion', label: 'Acción', render: x => <Button size="sm" variant="outline" onClick={() => { B(String(x.id_sucursal)); setParams({ vista: 'rollos', id_tela: String(x.id_tela), id_sucursal: String(x.id_sucursal) }); S(''); T(''); P(1); }}>Ver rollos</Button> }]}/> : <Table label="Rollos" rows={rolls.data?.rollos ?? []} rowKey={x => x.id_rollo} columns={[{ key: 'codigo', label: 'Código', render: x => <Link to={`/app/inventario/rollos/${x.id_rollo}`}>{x.codigo_rollo}</Link> }, { key: 'tela', label: 'Tela', render: x => `${x.tela.nombre} · ${x.tela.color}` }, { key: 'sucursal', label: 'Sucursal', render: x => x.sucursal.nombre }, { key: 'saldo', label: 'Disponible', render: x => meters(x.metros_disponibles) }, { key: 'precio', label: 'Precio/m', render: x => money(x.tela.precio_venta ?? 0) }, { key: 'estado', label: 'Estado', render: x => <Badge variant={x.estado === 'DISPONIBLE' ? 'success' : 'neutral'}>{x.estado}</Badge> }, { key: 'detalle', label: 'Acción', render: x => <Link to={`/app/inventario/rollos/${x.id_rollo}`}>Ver detalle</Link> }]}/>}<Pager page={total} onChange={P}/></Card></div>; }
const typeLabel: Record<string, string> = { RECEPCION: 'Recepción', AJUSTE_POSITIVO: 'Ajuste positivo', AJUSTE_NEGATIVO: 'Ajuste negativo', DESCARTE: 'Descarte', VENTA: 'Venta' };
function History({ id, revision = 0 }: {
    id?: string;
    revision?: number;
}) { const { usuario } = useAuth(); const admin = usuario?.rol.codigo === 'ADMINISTRADOR'; const [type, T] = useState(''); const [branch, B] = useState(''); const [from, F] = useState(''); const [to, D] = useState(''); const [page, P] = useState(1); const branches = useCatalog<'sucursales', Branch>('/sucursales', 'sucursales', {}, admin && !id); const list = useApi<List<'movimientos', Movement>>(query(id ? `/inventario/rollos/${id}/movimientos` : '/inventario/movimientos', { tipo_movimiento: type, id_sucursal: !id && admin ? branch : undefined, fecha_desde: from, fecha_hasta: to, pagina: page, limite: 10 }), revision); return <Card titulo="Historial de movimientos"><div className="mc-filters"><SelectField label="Tipo de movimiento" value={type} onChange={e => { T(e.target.value); P(1); }}><option value="">Todos</option>{Object.entries(typeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</SelectField>{admin && !id && <SelectField label="Sucursal" value={branch} onChange={e => { B(e.target.value); P(1); }}><option value="">Todas</option>{branches.data.map(b => <option key={b.id_sucursal} value={b.id_sucursal}>{b.nombre}</option>)}</SelectField>}<InputField name="hist-desde" label="Desde" type="date" value={from} onChange={e => { F(e.target.value); P(1); }}/><InputField name="hist-hasta" label="Hasta" type="date" value={to} onChange={e => { D(e.target.value); P(1); }}/></div><Status error={list.error || branches.error} loading={list.loading}/><Table label="Movimientos" rows={list.data?.movimientos ?? []} rowKey={x => x.id_movimiento} columns={[{ key: 'fecha', label: 'Fecha', render: x => new Date(x.fecha_registro).toLocaleString('es-BO', { timeZone: 'America/La_Paz' }) }, ...(!id ? [{ key: 'rollo', label: 'Rollo', render: (x: Movement) => <Link to={`/app/inventario/rollos/${x.id_rollo}`}>{x.rollo.codigo_rollo}</Link> }] : []), { key: 'tipo', label: 'Tipo', render: x => <Badge variant={x.variacion_metros > 0 ? 'success' : 'neutral'}>{typeLabel[x.tipo_movimiento] ?? x.tipo_movimiento}</Badge> }, { key: 'antes', label: 'Anterior', render: x => meters(x.saldo_anterior) }, { key: 'variacion', label: 'Variación', render: x => `${x.variacion_metros > 0 ? '+' : ''}${meters(x.variacion_metros)}` }, { key: 'saldo', label: 'Resultante', render: x => meters(x.saldo_resultante) }, { key: 'responsable', label: 'Responsable', render: x => `${x.usuario.nombres} ${x.usuario.apellidos}` }, { key: 'motivo', label: 'Motivo', render: x => x.ajuste ? `${x.ajuste.motivo}${x.ajuste.observaciones ? ` · ${x.ajuste.observaciones}` : ''}` : x.descarte ? `${x.descarte.motivo.nombre}${x.descarte.descripcion ? ` · ${x.descarte.descripcion}` : ''}` : x.tipo_movimiento === 'VENTA' ? 'Salida por venta' : 'Ingreso de mercadería' }]}/><Pager page={list.data?.paginacion} onChange={P}/></Card>; }
export function MovimientosPage() { return <div className="mc-page"><Heading title="Movimientos de existencias" description="Trazabilidad de ingresos, ventas, ajustes y descartes." actions={<Link to="/app/inventario">Volver a existencias</Link>}/><History /></div>; }
export function RolloDetallePage() {
    const { id } = useParams();
    const { usuario, accessToken } = useAuth();
    const seller = usuario?.rol.codigo === 'VENDEDOR';
    const [revision, R] = useState(0);
    const list = useApi<{
        rollo: Roll;
    }>(id ? `/inventario/rollos/${id}` : null, revision);
    const [mode, M] = useState<'ajuste' | 'descarte' | null>(null);
    const [snapshot, S] = useState<Roll | null>(null);
    const [quantity, Q] = useState('');
    const [reason, Re] = useState('');
    const [notes, N] = useState('');
    const [busy, B] = useState(false);
    const [error, E] = useState('');
    const [success, Su] = useState('');
    const [uncertain, U] = useState(false);
    const reasons = useApi<{
        motivos: Reason[];
    }>(!seller && mode === 'descarte' ? '/inventario/motivos-descarte' : null);
    const r = list.data?.rollo;
    const selected = reasons.data?.motivos.find(x => String(x.id_motivo_descarte) === reason);
    function open(m: 'ajuste' | 'descarte') { if (!r)
        return; S(r); M(m); Q(m === 'ajuste' ? String(r.metros_disponibles) : ''); Re(''); N(''); E(''); U(false); }
    async function save() { if (!accessToken || !snapshot || !snapshot.id_ultimo_movimiento || !mode || busy || uncertain)
        return; B(true); E(''); const body = { id_rollo: snapshot.id_rollo, id_ultimo_movimiento: snapshot.id_ultimo_movimiento, ...(mode === 'ajuste' ? { metros_fisicos: Number(quantity), motivo: reason.trim(), observaciones: notes.trim() || null } : { metros_descartados: Number(quantity), id_motivo_descarte: Number(reason), descripcion: notes.trim() || null }) }; try {
        await solicitarApi(`/inventario/${mode === 'ajuste' ? 'ajustes' : 'descartes'}`, accessToken, { method: 'POST', body });
        M(null);
        Su('Movimiento registrado correctamente.');
        R(x => x + 1);
    }
    catch (e) {
        E(errorText(e));
        U(true);
        R(x => x + 1);
    }
    finally {
        B(false);
    } }
    async function label() { if (!accessToken || busy)
        return; B(true); E(''); let w: Window | undefined; try {
        w = openLabelWindow();
        const x = await solicitarApi<{
            etiqueta: Label;
        }>(`/recepciones/rollos/${id}/etiqueta`, accessToken);
        printLabels([x.etiqueta], w);
    }
    catch (e) {
        w?.close();
        E(errorText(e));
    }
    finally {
        B(false);
    } }
    return <div className="mc-page"><Heading title={r?.codigo_rollo ?? 'Detalle de rollo'} description="Seguimiento individual de existencias." actions={<Link to="/app/inventario?vista=rollos">Volver a rollos</Link>}/><Status error={list.error || (!mode ? error : '')} loading={list.loading}/>{success && <Alert variant="success">{success}</Alert>}{r && <><Card titulo={`${r.tela.nombre} · ${r.tela.color}`} acciones={<Badge variant={r.estado === 'DISPONIBLE' ? 'success' : 'neutral'}>{r.estado}</Badge>}><dl className="mc-meta">{[['Sucursal', r.sucursal.nombre], ['Ancho', meters(r.tela.ancho)], ['Metros disponibles', meters(r.metros_disponibles)], ['Precio de venta por metro', money(r.tela.precio_venta ?? 0)], ...(!seller ? [['Metros iniciales', meters(r.metros_iniciales ?? 0)], ['Referencia del proveedor', r.referencia_proveedor ?? '—']] : [])].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{!seller && <div className="mc-actions" style={{ marginTop: 20 }}><Button disabled={busy} onClick={() => open('ajuste')}>Registrar ajuste</Button><Button variant="outline" disabled={busy || r.metros_disponibles <= 0} onClick={() => open('descarte')}>Registrar descarte</Button><Button variant="outline" disabled={busy} onClick={() => void label()}>Imprimir etiqueta</Button></div>}</Card>{!seller && <History id={id} revision={revision}/>}</>}<Modal open={!!mode} titulo={mode === 'ajuste' ? 'Registrar ajuste de existencias' : 'Registrar descarte'} busy={busy} onClose={() => { M(null); E(''); }}>{mode && snapshot && <form className="mc-form" onSubmit={e => { e.preventDefault(); void save(); }}><Status error={error || reasons.error} loading={reasons.loading}/><p>Rollo <strong>{snapshot.codigo_rollo}</strong> · Saldo actual: {meters(snapshot.metros_disponibles)}</p>{uncertain && <Alert variant="warning">Consulta el saldo actualizado. Cierra el formulario y revisa el historial antes de registrar una nueva operación.</Alert>}<fieldset className="mc-form" disabled={busy || uncertain}><InputField name="mov-cantidad" label={mode === 'ajuste' ? 'Metros físicos actuales' : 'Metros a descartar'} type="number" step="0.01" min={mode === 'ajuste' ? '0' : '0.01'} max={mode === 'ajuste' ? '9999999999.99' : String(snapshot.metros_disponibles)} required value={quantity} onChange={e => Q(e.target.value)}/>{mode === 'ajuste' ? <InputField name="mov-motivo" label="Motivo del ajuste" required maxLength={2000} value={reason} onChange={e => Re(e.target.value)}/> : <SelectField label="Motivo de descarte" required value={reason} onChange={e => Re(e.target.value)}><option value="">Seleccionar motivo</option>{reasons.data?.motivos.map(x => <option key={x.id_motivo_descarte} value={x.id_motivo_descarte}>{x.nombre}</option>)}</SelectField>}<label className="mc-textarea">{mode === 'ajuste' ? 'Observaciones' : 'Descripción'}{selected?.requiere_descripcion ? ' *' : ''}<textarea maxLength={2000} required={mode === 'descarte' && selected?.requiere_descripcion} value={notes} onChange={e => N(e.target.value)}/></label><div className="mc-total">Saldo resultante: {meters(mode === 'ajuste' ? Number(quantity) : snapshot.metros_disponibles - Number(quantity))}</div></fieldset><div className="mc-actions"><Button type="submit" isLoading={busy} disabled={uncertain || reasons.loading || (mode === 'ajuste' && Number(quantity) === snapshot.metros_disponibles)}>Confirmar movimiento</Button><Button variant="outline" disabled={busy} onClick={() => { M(null); E(''); }}>Cerrar</Button></div></form>}</Modal></div>;
}
