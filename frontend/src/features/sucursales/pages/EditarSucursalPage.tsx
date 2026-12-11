import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../../../context/useAuth';
import { Card } from '../../../components/ui/Card/Card';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Icon } from '../../../components/ui/Icon/Icon';
import { SucursalForm } from '../components/SucursalForm';
import { obtenerSucursal, actualizarSucursal } from '../services/sucursales.service';
import type { Sucursal, CrearSucursalDatos, ActualizarSucursalDatos } from '../types/sucursal.types';
import './SucursalDetallePage.css';

export function EditarSucursalPage() {
  const { id } = useParams();
  const { usuario, accessToken } = useAuth();
  const idSucursal = Number(id);
  const valido = Number.isInteger(idSucursal) && idSucursal > 0 && idSucursal <= 2147483647;
  const esAdministrador = usuario?.rol.codigo === 'ADMINISTRADOR';
  const [carga, setCarga] = useState<{ id: number; sucursal?: Sucursal; error?: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');
  useEffect(() => {
    if (!accessToken || !valido || !esAdministrador) return;
    const controlador = new AbortController();
    void obtenerSucursal(accessToken, idSucursal, controlador.signal).then(sucursal => {
      if (!controlador.signal.aborted) setCarga({ id: idSucursal, sucursal });
    }).catch(e => {
      if (!controlador.signal.aborted) setCarga({ id: idSucursal, error: e instanceof Error ? e.message : 'No se pudo consultar la sucursal.' });
    });
    return () => controlador.abort();
  }, [accessToken, idSucursal, valido, esAdministrador]);
  const sucursal = carga?.id === idSucursal ? carga.sucursal : undefined;
  const errorCarga = carga?.id === idSucursal ? carga.error : undefined;
  if (!esAdministrador) return <Navigate to="/app" replace />;
  async function guardar(datos: CrearSucursalDatos) {
    if (!accessToken || !sucursal || guardando) return;
    const cambios: ActualizarSucursalDatos = {};
    if (datos.nombre !== sucursal.nombre) cambios.nombre = datos.nombre;
    if (datos.direccion !== sucursal.direccion) cambios.direccion = datos.direccion;
    if (datos.telefono !== sucursal.telefono) cambios.telefono = datos.telefono;
    if (!Object.keys(cambios).length) return;
    setGuardando(true); setError(''); setExito('');
    try {
      const respuesta = await actualizarSucursal(accessToken, idSucursal, cambios);
      setCarga({ id: idSucursal, sucursal: respuesta.sucursal });
      setExito(respuesta.mensaje);
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron guardar los cambios.'); }
    finally { setGuardando(false); }
  }
  return <div className="clv-sd-page">
    <header className="clv-sd-heading"><nav aria-label="Ruta de navegación"><Link to="/app/sucursales">Gestión de sucursales</Link><Icon nombre="chevron_right" /><span>Editar sucursal</span></nav><Link className="clv-sd-back" to="/app/sucursales"><Icon nombre="arrow_back" />Volver al listado</Link></header>
    {!valido || !accessToken || errorCarga ? <Alert variant="error">{errorCarga ?? 'No se pudo identificar la sucursal o la sesión.'}</Alert> : !sucursal ? <Card><p role="status">Cargando sucursal...</p></Card> : <div className="clv-sd-layout">
      <SucursalForm key={`${sucursal.id_sucursal}-${sucursal.fecha_actualizacion}`} sucursal={sucursal} onGuardar={guardar} guardando={guardando} error={error} exito={exito} />
      <aside className="clv-sd-aside"><Card titulo={sucursal.es_matriz ? 'Protección de Casa Matriz' : 'Estado de la sucursal'}><p>{sucursal.es_matriz ? 'Puede actualizar el nombre, dirección y teléfono. El estado activo y la condición de sede principal están protegidos.' : 'Puede modificar los datos generales. Para cambiar el estado, utilice las acciones del listado de sucursales.'}</p></Card></aside>
    </div>}
  </div>;
}
