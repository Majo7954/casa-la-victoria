import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/useAuth';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Badge } from '../../../components/ui/Badge/Badge';
import { Button } from '../../../components/ui/Button/Button';
import { Card } from '../../../components/ui/Card/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog/ConfirmDialog';
import { Icon } from '../../../components/ui/Icon/Icon';
import { InputField } from '../../../components/ui/InputField/InputField';
import { Pagination } from '../../../components/ui/Pagination/Pagination';
import { Table } from '../../../components/ui/Table/Table';
import type { TableColumn } from '../../../components/ui/Table/Table';
import { cambiarEstadoSucursal, listarSucursales } from '../services/sucursales.service';
import type { EstadoSucursal, RespuestaSucursales, Sucursal } from '../types/sucursal.types';
import './SucursalesPage.css';

const LIMITE = 10;
const FILTROS: { valor: EstadoSucursal | ''; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todas' },
  { valor: 'ACTIVA', etiqueta: 'Activas' },
  { valor: 'INACTIVA', etiqueta: 'Inactivas' },
];

type ResultadoConsulta = {
  clave: string;
  token: string;
  datos: RespuestaSucursales | null;
  error: string;
};

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'No se pudo completar la solicitud.';
}

export function SucursalesPage() {
  const { usuario, accessToken } = useAuth();
  const esAdministrador = usuario?.rol.codigo === 'ADMINISTRADOR';
  const [textoBusqueda, setTextoBusqueda] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<EstadoSucursal | ''>('');
  const [pagina, setPagina] = useState(1);
  const [recarga, setRecarga] = useState(0);
  const [resultado, setResultado] = useState<ResultadoConsulta | null>(null);
  const [seleccionada, setSeleccionada] = useState<Sucursal | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorOperacion, setErrorOperacion] = useState('');
  const [exito, setExito] = useState('');
  const clave = JSON.stringify([busqueda, estado, pagina, recarga]);

  // El estado de carga se deriva de la consulta vigente, no se actualiza
  // sincrónicamente dentro del efecto. Se descartan respuestas anteriores.
  useEffect(() => {
    if (!accessToken || !esAdministrador) return;
    const controlador = new AbortController();
    const token = accessToken;
    async function cargar() {
      try {
        const datos = await listarSucursales(token, {
          busqueda, estado: estado || undefined, pagina, limite: LIMITE,
        }, controlador.signal);
        if (controlador.signal.aborted) return;
        if (pagina > Math.max(1, datos.paginacion.totalPaginas)) {
          setPagina(Math.max(1, datos.paginacion.totalPaginas));
          return;
        }
        setResultado({ clave, token, datos, error: '' });
      } catch (error) {
        if (!controlador.signal.aborted) {
          setResultado({ clave, token, datos: null, error: mensajeError(error) });
        }
      }
    }
    void cargar();
    return () => controlador.abort();
  }, [accessToken, esAdministrador, busqueda, estado, pagina, clave]);

  const vigente = resultado?.clave === clave && resultado.token === accessToken ? resultado : null;
  const cargando = !!accessToken && !vigente;
  const datos = vigente?.datos;
  const errorCarga = vigente?.error;

  function aplicarBusqueda(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setPagina(1);
    setBusqueda(textoBusqueda.trim().replace(/\s+/g, ' '));
  }

  function limpiarFiltros() {
    setTextoBusqueda('');
    setBusqueda('');
    setEstado('');
    setPagina(1);
  }

  function abrirConfirmacion(sucursal: Sucursal) {
    if (guardando || sucursal.es_matriz) return;
    setErrorOperacion('');
    setExito('');
    setSeleccionada(sucursal);
  }

  function cerrarConfirmacion() {
    if (guardando) return;
    setSeleccionada(null);
    setErrorOperacion('');
  }

  async function confirmarEstado() {
    if (!accessToken || !esAdministrador || !seleccionada || guardando || seleccionada.es_matriz) return;
    setGuardando(true);
    setErrorOperacion('');
    try {
      const respuesta = await cambiarEstadoSucursal(accessToken, seleccionada.id_sucursal, !seleccionada.activo);
      setExito(respuesta.mensaje);
      setSeleccionada(null);
      setRecarga(valor => valor + 1);
    } catch (error) {
      setErrorOperacion(mensajeError(error));
    } finally {
      setGuardando(false);
    }
  }

  const columnas: TableColumn<Sucursal>[] = [
    { key: 'nombre', label: 'Nombre de sucursal', render: sucursal => (
      <div className="clv-branches-name"><strong>{sucursal.nombre}</strong>
        {sucursal.es_matriz && <Badge>Casa Matriz</Badge>}
      </div>
    ) },
    { key: 'direccion', label: 'Dirección', render: sucursal => sucursal.direccion },
    { key: 'telefono', label: 'Teléfono', render: sucursal => sucursal.telefono || 'Sin teléfono' },
    { key: 'estado', label: 'Estado', render: sucursal => <Badge variant={sucursal.activo ? 'success' : 'error'} dot>{sucursal.activo ? 'Activa' : 'Inactiva'}</Badge> },
    { key: 'acciones', label: 'Acciones', render: sucursal => (
      <div className="clv-branches-actions">
        <Link className="clv-branches-edit" to={`/app/sucursales/${sucursal.id_sucursal}/editar`} aria-label={`Editar ${sucursal.nombre}`}><Icon nombre="edit" />Editar</Link>
        <button type="button" className={`clv-branches-state ${sucursal.activo ? 'clv-branches-state--danger' : ''}`}
          disabled={sucursal.es_matriz || guardando} title={sucursal.es_matriz ? 'Casa Matriz no puede desactivarse' : undefined}
          aria-label={`${sucursal.activo ? 'Desactivar' : 'Reactivar'} ${sucursal.nombre}`}
          onClick={() => abrirConfirmacion(sucursal)}>
          <Icon nombre={sucursal.es_matriz ? 'shield_lock' : sucursal.activo ? 'domain_disabled' : 'domain_add'} />
          {sucursal.activo ? 'Desactivar' : 'Reactivar'}
        </button>
      </div>
    ) },
  ];

  if (!esAdministrador || !accessToken) return <Alert variant="error">No tiene acceso a la gestión administrativa de sucursales.</Alert>;

  return (
    <div className="clv-branches-page">
      <header className="clv-branches-heading">
        <div><h2>Gestión de sucursales</h2><p>Administre la información, teléfonos de contacto y estado operativo de la Casa Matriz y las sucursales.</p></div>
        <Link className="clv-branches-register" to="/app/sucursales/nuevo"><Icon nombre="add_business" />Registrar sucursal</Link>
      </header>
      {exito && <div className="clv-branches-feedback"><Alert variant="success" titulo="Operación realizada con éxito">{exito}</Alert><button type="button" className="clv-branches-dismiss" aria-label="Cerrar mensaje de éxito" onClick={() => setExito('')}><Icon nombre="close" /></button></div>}
      <Card className="clv-branches-filters" aria-label="Búsqueda y filtros de sucursales">
        <form className="clv-branches-search" role="search" onSubmit={aplicarBusqueda}>
          <InputField id="buscar-sucursales" label="Buscar sucursales" type="search" maxLength={250} placeholder="Buscar por nombre o dirección" value={textoBusqueda} leftIcon={<Icon nombre="search" />} onChange={evento => { const valor = evento.target.value; setTextoBusqueda(valor); if (!valor) { setBusqueda(''); setPagina(1); } }} />
          <Button type="submit">Buscar</Button>
        </form>
        <div className="clv-branches-filter-row">
          <div className="clv-branches-tabs" role="group" aria-label="Filtrar por estado">
            {FILTROS.map(filtro => <button key={filtro.valor} type="button" aria-pressed={estado === filtro.valor} onClick={() => { setEstado(filtro.valor); setPagina(1); }}>{filtro.etiqueta}</button>)}
          </div>
          <Button variant="outline" size="sm" disabled={cargando} leftIcon={<Icon nombre="refresh" />} onClick={() => setRecarga(valor => valor + 1)}>Actualizar</Button>
        </div>
      </Card>
      <Card className="clv-branches-list" aria-label="Listado de sucursales">
        {cargando ? <p className="clv-branches-message" role="status">Cargando sucursales...</p> : errorCarga ? (
          <div className="clv-branches-message"><Alert variant="error" titulo="No se pudieron consultar las sucursales">{errorCarga}</Alert><Button variant="outline" onClick={() => setRecarga(valor => valor + 1)}>Reintentar</Button></div>
        ) : datos && <>
          <Table columns={columnas} rows={datos.sucursales} rowKey={sucursal => sucursal.id_sucursal} label="Sucursales registradas" emptyMessage="No se encontraron sucursales" />
          {datos.sucursales.length === 0 && <div className="clv-branches-empty"><Icon nombre="search_off" /><p>Ninguna sucursal coincide con los criterios de búsqueda o el filtro aplicado.</p>{(busqueda || estado) && <Button variant="outline" onClick={limpiarFiltros}>Limpiar filtros y mostrar todas</Button>}</div>}
          <Pagination {...datos.paginacion} onChange={setPagina} />
        </>}
      </Card>
      {seleccionada && <ConfirmDialog open titulo={seleccionada.activo ? 'Desactivar sucursal' : 'Reactivar sucursal'} confirmLabel={seleccionada.activo ? 'Desactivar sucursal' : 'Reactivar sucursal'} danger={seleccionada.activo} busy={guardando} onClose={cerrarConfirmacion} onConfirm={() => { void confirmarEstado(); }}>
        <p>¿{seleccionada.activo ? 'Está seguro de desactivar' : 'Desea reactivar'} la sucursal <strong>{seleccionada.nombre}</strong>?</p>
        <p>{seleccionada.activo ? 'No podrá utilizarse en nuevas operaciones ni asignaciones de usuarios mientras permanezca inactiva. Sus registros históricos se conservarán.' : 'La sucursal volverá a estar disponible para las operaciones autorizadas en el sistema.'}</p>
        {errorOperacion && <Alert variant="error" titulo="No se pudo cambiar el estado">{errorOperacion}</Alert>}
      </ConfirmDialog>}
    </div>
  );
}
