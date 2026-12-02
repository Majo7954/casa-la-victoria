import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../../context/useAuth';
import { Card } from '../../../components/ui/Card/Card';
import { Button } from '../../../components/ui/Button/Button';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Icon } from '../../../components/ui/Icon/Icon';
import { TelaForm } from '../components/TelaForm';
import { useCatalogosTela } from '../hooks/useCatalogosTela';
import { registrarTela } from '../services/telas.service';
import type { CrearTelaDatos, RespuestaOperacionTela } from '../types/tela.types';
import './TelaDetallePage.css';

export function RegistroTelaPage() {
  const { usuario, accessToken } = useAuth();
  if (usuario?.rol.codigo !== 'ADMINISTRADOR' || !accessToken) return <Navigate to="/app" replace />;
  return <RegistroTela key={usuario.id} token={accessToken} />;
}

function RegistroTela({ token }: { token: string }) {
  const { datos, reintentar } = useCatalogosTela(token, true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<RespuestaOperacionTela | null>(null);
  async function guardar(campos: CrearTelaDatos) {
    if (guardando) return;
    setGuardando(true); setError('');
    try { setResultado(await registrarTela(token, campos)); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo registrar la tela.'); }
    finally { setGuardando(false); }
  }
  return <div className="clv-td-page">
    <header className="clv-td-heading"><nav aria-label="Ruta de navegación"><Link to="/app/telas">Gestión de telas</Link><Icon nombre="chevron_right"/><span>Registrar tela</span></nav><Link className="clv-td-back" to="/app/telas"><Icon nombre="arrow_back"/>Volver al listado</Link></header>
    <div className="clv-td-title"><h2>Registrar nueva tela</h2><p>Agregue una tela al catálogo comercial.</p></div>
    <div className="clv-td-layout">
      {resultado ? <Card titulo="Tela registrada"><div className="clv-td-stack"><Alert variant="success" titulo={resultado.mensaje}>Identificador asignado: {resultado.id_tela}.</Alert><div className="clv-td-actions"><Link className="clv-td-back" to="/app/telas">Ver catálogo</Link><Button onClick={() => { setResultado(null); reintentar(); }}>Registrar otra tela</Button></div></div></Card> : !datos ? <Card><p role="status">Cargando tipos de tela y sucursales...</p></Card> : datos.error ? <Card><div className="clv-td-stack"><Alert variant="error">{datos.error}</Alert><Button variant="outline" onClick={reintentar}>Reintentar</Button></div></Card> : <TelaForm accessToken={token} tipos={datos.tipos} sucursales={datos.sucursales} guardando={guardando} error={error} exito="" onGuardar={guardar}/>}
      <aside className="clv-td-aside"><Card titulo="Identificación de la tela"><p>El identificador se genera automáticamente. La combinación de tipo, nombre, color y ancho debe ser única.</p></Card><Card titulo="Estado inicial"><p>Las telas nuevas se registran activas. Puede cambiar su estado desde el catálogo administrativo.</p></Card><Card titulo="Existencias"><p>La asociación de sucursales es opcional y no implica el ingreso de mercadería.</p></Card></aside>
    </div>
  </div>;
}
