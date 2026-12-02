import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../../../context/useAuth';
import { Card } from '../../../components/ui/Card/Card';
import { Button } from '../../../components/ui/Button/Button';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Icon } from '../../../components/ui/Icon/Icon';
import { TelaForm } from '../components/TelaForm';
import { useCatalogosTela } from '../hooks/useCatalogosTela';
import { obtenerTela, actualizarTela } from '../services/telas.service';
import type { ActualizarTelaDatos, Tela } from '../types/tela.types';
import './TelaDetallePage.css';

export function EditarTelaPage() {
  const { id } = useParams();
  const { usuario, accessToken } = useAuth();
  const idTela = Number(id);
  if (usuario?.rol.codigo !== 'ADMINISTRADOR' || !accessToken) return <Navigate to="/app" replace />;
  if (!id || !/^\d+$/.test(id) || !Number.isInteger(idTela) || idTela < 1 || idTela > 2147483647) return <Alert variant="error">Identificador de tela inválido. <Link to="/app/telas">Volver al listado</Link></Alert>;
  return <EditarTela key={`${usuario.id}-${idTela}`} token={accessToken} idTela={idTela}/>;
}

function EditarTela({ token, idTela }: { token: string; idTela: number }) {
  const { datos, reintentar } = useCatalogosTela(token, true);
  const [intento, setIntento] = useState(0);
  const [carga, setCarga] = useState<{ intento: number; tela: Tela | null; error: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');
  useEffect(() => {
    const control = new AbortController();
    void obtenerTela(token, idTela, control.signal).then(tela => {
      if (!control.signal.aborted) setCarga(anterior => anterior?.intento === intento && anterior.tela ? anterior : { intento, tela, error: '' });
    }).catch(e => {
      if (!control.signal.aborted) setCarga(anterior => anterior?.intento === intento && anterior.tela ? anterior : { intento, tela: null, error: e instanceof Error ? e.message : 'No se pudo consultar la tela.' });
    });
    return () => control.abort();
  }, [token, idTela, intento]);
  const actual = carga?.intento === intento ? carga : null;
  async function guardar(campos: ActualizarTelaDatos) {
    if (guardando || !actual?.tela || !Object.keys(campos).length) return;
    setGuardando(true); setError(''); setExito('');
    try {
      const respuesta = await actualizarTela(token, idTela, campos);
      setExito(respuesta.mensaje);
      setIntento(n => n + 1);
      reintentar();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron guardar los cambios.'); }
    finally { setGuardando(false); }
  }
  function precioActualizado(mensaje: string, precio: number, fechaActualizacion: string) {
    setCarga(anterior => anterior?.tela ? { ...anterior, tela: { ...anterior.tela, precio_venta: precio, fecha_actualizacion: fechaActualizacion } } : anterior);
    setExito(mensaje);
  }
  return <div className="clv-td-page">
    <header className="clv-td-heading"><nav aria-label="Ruta de navegación"><Link to="/app/telas">Gestión de telas</Link><Icon nombre="chevron_right"/><span>Editar tela</span></nav><Link className="clv-td-back" to="/app/telas"><Icon nombre="arrow_back"/>Volver al listado</Link></header>
    <div className="clv-td-title"><h2>Editar tela</h2><p>Actualice las características y sucursales asociadas.</p></div>
    {exito && <Alert variant="success">{exito}</Alert>}
    <div className="clv-td-layout">
      {actual?.error || datos?.error ? <Card><div className="clv-td-stack"><Alert variant="error">{actual?.error || datos?.error}</Alert><Button variant="outline" onClick={() => { setIntento(n => n + 1); reintentar(); }}>Reintentar consulta</Button></div></Card> : !actual?.tela || !datos ? <Card><p role="status">Cargando información de la tela...</p></Card> : <TelaForm key={intento} tela={actual.tela} accessToken={token} tipos={datos.tipos} sucursales={datos.sucursales} guardando={guardando} error={error} exito="" onGuardar={guardar} onPrecioActualizado={precioActualizado}/>}
      <aside className="clv-td-aside"><Card titulo="Precio de venta"><p>El precio se modifica mediante una operación independiente y se aplica a todas las sucursales.</p></Card><Card titulo="Estado de la tela"><p>Para desactivar o reactivar una tela, utilice las acciones del catálogo administrativo.</p></Card><Card titulo="Sucursales asociadas"><p>Solo se pueden crear nuevas asociaciones con sucursales activas y telas activas. Las asociaciones no representan cantidades disponibles.</p></Card></aside>
    </div>
  </div>;
}
