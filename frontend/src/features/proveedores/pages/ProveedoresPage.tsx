import { useState } from 'react';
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
import { Heading, Pager, Status, query, useApi, errorText } from '../../mercaderia/shared';
import type { List, Provider } from '../../mercaderia/shared';
const fields = [['razon_social', 'Razón social / nombre comercial', 150], ['nit', 'NIT', 50], ['persona_contacto', 'Persona de contacto', 150], ['telefono', 'Teléfono', 25], ['correo', 'Correo electrónico', 254], ['direccion', 'Dirección', 250], ['observaciones', 'Observaciones', 2000]] as const;
type Form = Record<typeof fields[number][0], string>;
const empty = () => Object.fromEntries(fields.map(([k]) => [k, ''])) as Form;
export function ProveedoresPage() {
    const { usuario, accessToken } = useAuth();
    const admin = usuario?.rol.codigo === 'ADMINISTRADOR';
    const [search, setSearch] = useState('');
    const [state, setState] = useState('');
    const [page, setPage] = useState(1);
    const [revision, refresh] = useState(0);
    const [form, setForm] = useState<Form>(empty);
    const [editing, setEditing] = useState<Provider | null | undefined>(undefined);
    const [detail, setDetail] = useState<Provider | null>(null);
    const [changing, setChanging] = useState<Provider | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const list = useApi<List<'proveedores', Provider>>(query('/proveedores', { busqueda: search, estado: state, pagina: page, limite: 10 }), revision);
    function open(p: Provider | null) { setError(''); setForm(p ? Object.fromEntries(fields.map(([k]) => [k, p[k] ?? ''])) as Form : empty()); setEditing(p); }
    async function save() { if (!accessToken || busy)
        return; setBusy(true); setError(''); try {
        await solicitarApi(editing ? `/proveedores/${editing.id_proveedor}` : '/proveedores', accessToken, { method: editing ? 'PATCH' : 'POST', body: Object.fromEntries(fields.map(([k]) => [k, form[k].trim() || null])) });
        setEditing(undefined);
        setSuccess('Proveedor guardado correctamente.');
        refresh(v => v + 1);
    }
    catch (e) {
        setError(errorText(e));
    }
    finally {
        setBusy(false);
    } }
    async function change() { if (!accessToken || !changing || busy)
        return; setBusy(true); setError(''); try {
        await solicitarApi(`/proveedores/${changing.id_proveedor}/estado`, accessToken, { method: 'PATCH', body: { activo: !changing.activo } });
        setChanging(null);
        setSuccess('Estado actualizado.');
        setPage(1);
        refresh(v => v + 1);
    }
    catch (e) {
        setError(errorText(e));
    }
    finally {
        setBusy(false);
    } }
    return <div className="mc-page"><Heading title="Proveedores" description="Catálogo de proveedores de mercadería." actions={admin && <Button onClick={() => open(null)}>+ Nuevo proveedor</Button>}/>{success && <Alert variant="success">{success}</Alert>}<Card><div className="mc-filters"><InputField name="buscar-proveedor" label="Buscar proveedor" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Nombre, NIT o contacto"/><SelectField label="Estado" value={state} onChange={e => { setState(e.target.value); setPage(1); }}><option value="">Todos</option><option value="ACTIVO">Activos</option><option value="INACTIVO">Inactivos</option></SelectField></div></Card><Card><Status {...list}/><Table label="Proveedores" rows={list.data?.proveedores ?? []} rowKey={p => p.id_proveedor} columns={[{ key: 'nombre', label: 'Proveedor', render: p => <strong>{p.razon_social}</strong> }, { key: 'nit', label: 'NIT', render: p => p.nit ?? '—' }, { key: 'contacto', label: 'Contacto', render: p => p.persona_contacto ?? '—' }, { key: 'telefono', label: 'Teléfono', render: p => p.telefono ?? '—' }, { key: 'estado', label: 'Estado', render: p => <Badge variant={p.activo ? 'success' : 'neutral'}>{p.activo ? 'Activo' : 'Inactivo'}</Badge> }, { key: 'acciones', label: 'Acciones', render: p => <div className="mc-table-actions"><Button size="sm" variant="outline" onClick={() => setDetail(p)}>Ver</Button>{admin && <><Button size="sm" variant="outline" onClick={() => open(p)}>Editar</Button><Button size="sm" variant={p.activo ? 'danger' : 'secondary'} onClick={() => { setError(''); setChanging(p); }}>{p.activo ? 'Desactivar' : 'Reactivar'}</Button></>}</div> }]}/><Pager page={list.data?.paginacion} onChange={setPage}/></Card><Modal open={editing !== undefined} titulo={editing ? 'Editar proveedor' : 'Nuevo proveedor'} busy={busy} onClose={() => setEditing(undefined)}><form className="mc-form" onSubmit={e => { e.preventDefault(); void save(); }}><Status error={error}/><fieldset disabled={busy} className="mc-grid">{fields.filter(([k]) => k !== 'observaciones').map(([k, l, max]) => <InputField key={k} name={`p-${k}`} label={l} type={k === 'correo' ? 'email' : 'text'} required={k === 'razon_social'} maxLength={max} value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))}/>)}</fieldset><label className="mc-textarea">Observaciones<textarea disabled={busy} maxLength={2000} value={form.observaciones} onChange={e => setForm(f => ({ ...f, observaciones: e.target.value }))}/></label><div className="mc-actions"><Button type="submit" isLoading={busy}>Guardar proveedor</Button><Button variant="outline" disabled={busy} onClick={() => setEditing(undefined)}>Cancelar</Button></div></form></Modal><Modal open={!!detail} titulo="Detalle del proveedor" onClose={() => setDetail(null)}>{detail && <dl className="mc-meta">{fields.map(([k, l]) => <div key={k}><dt>{l}</dt><dd>{detail[k] ?? '—'}</dd></div>)}</dl>}</Modal><Modal open={!!changing} titulo={changing?.activo ? 'Desactivar proveedor' : 'Reactivar proveedor'} busy={busy} onClose={() => setChanging(null)}><Status error={error}/><p>¿Confirma el cambio de estado de <strong>{changing?.razon_social}</strong>? El historial de recepciones se conservará.</p><div className="mc-actions"><Button variant={changing?.activo ? 'danger' : 'primary'} isLoading={busy} onClick={() => void change()}>Confirmar</Button><Button variant="outline" disabled={busy} onClick={() => setChanging(null)}>Cancelar</Button></div></Modal></div>;
}
