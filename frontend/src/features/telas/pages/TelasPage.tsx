import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/useAuth';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Badge } from '../../../components/ui/Badge/Badge';
import { Button } from '../../../components/ui/Button/Button';
import { Card } from '../../../components/ui/Card/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog/ConfirmDialog';
import { Icon } from '../../../components/ui/Icon/Icon';
import { InputField } from '../../../components/ui/InputField/InputField';
import { SelectField } from '../../../components/ui/SelectField/SelectField';
import { Pagination } from '../../../components/ui/Pagination/Pagination';
import { Table } from '../../../components/ui/Table/Table';
import type { TableColumn } from '../../../components/ui/Table/Table';
import { listarSucursales } from '../../sucursales/services/sucursales.service';
import type { Sucursal } from '../../sucursales/types/sucursal.types';
import { listarTelas, cambiarEstadoTela } from '../services/telas.service';
import { listarTiposTela } from '../services/tipos-tela.service';
import type { Tela, TipoTela, EstadoTela, RespuestaTelas } from '../types/tela.types';
import { ActualizarPrecioModal } from '../components/ActualizarPrecioModal';
import './TelasPage.css';

const moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ancho = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const mensaje = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la solicitud.';

type Consulta = { clave: string; datos: RespuestaTelas | null; error: string };
type Opciones = { clave: string; tipos: TipoTela[]; sucursales: Sucursal[]; error: string };

async function obtenerSucursales(token: string, signal: AbortSignal) {
  const todas: Sucursal[] = [];
  let pagina = 1;
  while (!signal.aborted) {
    const respuesta = await listarSucursales(token, { pagina, limite: 100 }, signal);
    todas.push(...respuesta.sucursales);
    if (pagina >= respuesta.paginacion.totalPaginas) break;
    pagina += 1;
  }
  return todas;
}

export function TelasPage() {
  const { usuario, accessToken } = useAuth();
  const rol = usuario?.rol.codigo;
  const admin = rol === 'ADMINISTRADOR';
  const autorizado = admin || rol === 'ENCARGADO' || rol === 'VENDEDOR';
  const [texto, setTexto] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [sucursal, setSucursal] = useState('');
  const [estado, setEstado] = useState<EstadoTela | ''>('');
  const [pagina, setPagina] = useState(1);
  const [recarga, setRecarga] = useState(0);
  const [resultado, setResultado] = useState<Consulta | null>(null);
  const [opciones, setOpciones] = useState<Opciones | null>(null);
  const [seleccion, setSeleccion] = useState<Tela | null>(null);
  const [precio, setPrecio] = useState<Tela | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorOperacion, setErrorOperacion] = useState('');
  const [exito, setExito] = useState('');
  const claveOpciones = JSON.stringify([accessToken, rol, recarga]);
  const clave = JSON.stringify([claveOpciones, usuario?.sucursal.id_sucursal, busqueda, tipo, admin ? sucursal : '', admin ? estado : '', pagina]);

  useEffect(() => {
    if (!accessToken || !autorizado) return;
    const control = new AbortController();
    const token = accessToken;
    void Promise.all([listarTiposTela(token, control.signal), admin ? obtenerSucursales(token, control.signal) : Promise.resolve([])])
      .then(([tipos, sucursales]) => { if (!control.signal.aborted) setOpciones({ clave: claveOpciones, tipos, sucursales, error: '' }); })
      .catch(e => { if (!control.signal.aborted) setOpciones({ clave: claveOpciones, tipos: [], sucursales: [], error: mensaje(e) }); });
    return () => control.abort();
  }, [accessToken, autorizado, admin, claveOpciones]);

  useEffect(() => {
    if (!accessToken || !autorizado) return;
    const control = new AbortController();
    void listarTelas(accessToken, { busqueda, id_tipo_tela: tipo ? Number(tipo) : undefined,
      id_sucursal: admin && sucursal ? Number(sucursal) : undefined, estado: admin && estado ? estado : undefined, pagina, limite: 10 }, control.signal)
      .then(datos => {
        if (control.signal.aborted) return;
        const ultima = Math.max(1, datos.paginacion.totalPaginas);
        if (pagina > ultima) { setPagina(ultima); return; }
        setResultado({ clave, datos, error: '' });
      }).catch(e => { if (!control.signal.aborted) setResultado({ clave, datos: null, error: mensaje(e) }); });
    return () => control.abort();
  }, [accessToken, autorizado, admin, busqueda, tipo, sucursal, estado, pagina, clave]);

  const vigente = resultado && resultado.clave === clave ? resultado : null;
  const catalogos = opciones && opciones.clave === claveOpciones ? opciones : null;
  const cargar = () => setRecarga(n => n + 1);
  function limpiar() { setTexto(''); setBusqueda(''); setTipo(''); setSucursal(''); setEstado(''); setPagina(1); }
  function operacionExitosa(textoExito: string) { setExito(textoExito); setSeleccion(null); setPrecio(null); cargar(); }
  async function confirmar() {
    if (!accessToken || !admin || !seleccion || busy) return;
    setBusy(true); setErrorOperacion('');
    try { const r = await cambiarEstadoTela(accessToken, seleccion.id_tela, !seleccion.activo); operacionExitosa(r.mensaje); }
    catch (e) { setErrorOperacion(mensaje(e)); }
    finally { setBusy(false); }
  }

  const columnas: TableColumn<Tela>[] = [
    { key: 'id', label: 'ID', render: t => t.id_tela },
    { key: 'nombre', label: 'Nombre de tela', render: t => <strong className="clv-tela-name">{t.nombre}</strong> },
    { key: 'tipo', label: 'Tipo de tela', render: t => t.tipo_tela.nombre },
    { key: 'color', label: 'Color', render: t => t.color },
    { key: 'ancho', label: 'Ancho (m)', render: t => ancho.format(t.ancho) },
    { key: 'precio', label: 'Precio (Bs/m)', render: t => <strong className="clv-tela-money">Bs {moneda.format(t.precio_venta)}</strong> },
  ];
  if (admin) columnas.push(
    { key: 'sucursales', label: 'Sucursales asociadas', render: t => <div className="clv-tela-branches">{t.sucursales.length ? t.sucursales.map(s => <Badge key={s.id_sucursal} variant={s.activo ? 'neutral' : 'warning'}>{s.nombre}{!s.activo && ' (inactiva)'}</Badge>) : <small>Sin sucursales asociadas</small>}</div> },
    { key: 'estado', label: 'Estado', render: t => <Badge variant={t.activo ? 'success' : 'error'} dot>{t.activo ? 'Activa' : 'Inactiva'}</Badge> },
    { key: 'acciones', label: 'Acciones', render: t => <div className="clv-tela-actions">
      <Link to={`/app/telas/${t.id_tela}/editar`} title="Editar tela" aria-label={`Editar ${t.nombre}`}><Icon nombre="edit" /></Link>
      <button type="button" title="Modificar precio" aria-label={`Modificar precio de ${t.nombre}`} onClick={() => { setExito(''); setPrecio(t); }}><Icon nombre="sell" /></button>
      <button type="button" className={t.activo ? 'clv-tela-danger' : ''} title={t.activo ? 'Desactivar tela' : 'Reactivar tela'} aria-label={`${t.activo ? 'Desactivar' : 'Reactivar'} ${t.nombre}`} onClick={() => { setExito(''); setErrorOperacion(''); setSeleccion(t); }}><Icon nombre={t.activo ? 'block' : 'check_circle'} /></button>
    </div> },
  );

  if (!autorizado || !accessToken) return <Alert variant="error">No tiene acceso al catálogo de telas.</Alert>;
  return <div className="clv-telas-page">
    <header className="clv-telas-heading"><div><h2>{admin ? 'Gestión de telas' : 'Catálogo de telas'}</h2><p>{admin ? 'Administre el catálogo de telas, sus características, precios de venta y sucursales asociadas.' : `Consulte las telas comercializadas en ${usuario?.sucursal.nombre ?? 'su sucursal'}.`}</p></div>{admin && <Link className="clv-telas-register" to="/app/telas/nuevo"><Icon nombre="add" />Registrar tela</Link>}</header>
    {exito && <div className="clv-telas-feedback"><Alert variant="success">{exito}</Alert><button type="button" aria-label="Cerrar mensaje" onClick={() => setExito('')}><Icon nombre="close" /></button></div>}
    <Card className="clv-telas-filters" aria-label="Búsqueda y filtros de telas">
      <form className="clv-telas-search" onSubmit={e => { e.preventDefault(); setBusqueda(texto.trim().replace(/\s+/g, ' ')); setPagina(1); }}>
        <InputField id="buscar-telas" label="Buscar telas" type="search" maxLength={150} placeholder="Buscar por ID, nombre o color" leftIcon={<Icon nombre="search" />} value={texto} onChange={e => { setTexto(e.target.value); if (!e.target.value) { setBusqueda(''); setPagina(1); } }} />
        <Button type="submit">Buscar</Button>
      </form>
      <div className="clv-telas-filter-grid">
        <SelectField label="Tipo de tela" value={tipo} disabled={!catalogos || !!catalogos.error} onChange={e => { setTipo(e.target.value); setPagina(1); }}><option value="">Todos los tipos</option>{catalogos?.tipos.map(t => <option key={t.id_tipo_tela} value={t.id_tipo_tela}>{t.nombre}</option>)}</SelectField>
        {admin && <><SelectField label="Sucursal" value={sucursal} disabled={!catalogos || !!catalogos.error} onChange={e => { setSucursal(e.target.value); setPagina(1); }}><option value="">Todas las sucursales</option>{catalogos?.sucursales.map(s => <option key={s.id_sucursal} value={s.id_sucursal}>{s.nombre}{s.activo ? '' : ' (inactiva)'}</option>)}</SelectField><SelectField label="Estado" value={estado} onChange={e => { setEstado(e.target.value as EstadoTela | ''); setPagina(1); }}><option value="">Todos los estados</option><option value="ACTIVA">Activas</option><option value="INACTIVA">Inactivas</option></SelectField></>}
        <div className="clv-telas-filter-actions"><Button variant="outline" leftIcon={<Icon nombre="filter_alt_off" />} onClick={limpiar}>Limpiar filtros</Button><Button variant="outline" leftIcon={<Icon nombre="refresh" />} onClick={cargar}>Actualizar</Button></div>
      </div>
      {catalogos?.error && <Alert variant="error" titulo="No se pudieron cargar los filtros">{catalogos.error}</Alert>}
    </Card>
    <Card className={`clv-telas-list ${admin ? 'clv-telas-list--admin' : ''}`} aria-label="Listado de telas">
      {!vigente ? <p className="clv-telas-message" role="status">Cargando telas...</p> : vigente.error ? <div className="clv-telas-message"><Alert variant="error">{vigente.error}</Alert><Button variant="outline" onClick={cargar}>Reintentar</Button></div> : vigente.datos && <>
        <Table columns={columnas} rows={vigente.datos.telas} rowKey={t => t.id_tela} label="Telas registradas" emptyMessage="No se encontraron telas con los filtros aplicados." />
        {!vigente.datos.telas.length && <div className="clv-telas-message"><p>Pruebe limpiando los filtros o buscando por otro identificador, nombre o color.</p><Button variant="outline" onClick={limpiar}>Limpiar filtros</Button></div>}
        <Pagination {...vigente.datos.paginacion} onChange={setPagina} />
      </>}
    </Card>
    {admin && seleccion && <ConfirmDialog open titulo={seleccion.activo ? 'Desactivar tela' : 'Reactivar tela'} confirmLabel={seleccion.activo ? 'Desactivar tela' : 'Reactivar tela'} danger={seleccion.activo} busy={busy} onClose={() => { if (!busy) setSeleccion(null); }} onConfirm={() => { void confirmar(); }}><p>¿{seleccion.activo ? 'Está seguro de desactivar' : 'Desea reactivar'} la tela <strong>{seleccion.nombre}</strong>?</p><p>{seleccion.activo ? 'Dejará de estar disponible para nuevas operaciones. Se conservará su historial.' : 'Volverá a estar disponible en las sucursales activas asociadas.'}</p>{errorOperacion && <Alert variant="error">{errorOperacion}</Alert>}</ConfirmDialog>}
    {admin && precio && <ActualizarPrecioModal key={precio.id_tela} tela={precio} accessToken={accessToken} onClose={() => setPrecio(null)} onSuccess={operacionExitosa} />}
  </div>;
}
