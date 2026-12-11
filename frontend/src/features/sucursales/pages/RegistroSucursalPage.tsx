import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../../context/useAuth';
import { Card } from '../../../components/ui/Card/Card';
import { Icon } from '../../../components/ui/Icon/Icon';
import { Button } from '../../../components/ui/Button/Button';
import { Alert } from '../../../components/ui/Alert/Alert';
import { SucursalForm } from '../components/SucursalForm';
import { registrarSucursal } from '../services/sucursales.service';
import type { CrearSucursalDatos, Sucursal } from '../types/sucursal.types';
import './SucursalDetallePage.css';

export function RegistroSucursalPage() {
  const { usuario, accessToken } = useAuth();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<Sucursal | null>(null);
  if (usuario?.rol.codigo !== 'ADMINISTRADOR') return <Navigate to="/app" replace />;
  async function guardar(datos: CrearSucursalDatos) {
    if (!accessToken || guardando) return;
    setGuardando(true); setError('');
    try { setResultado((await registrarSucursal(accessToken, datos)).sucursal); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo registrar la sucursal.'); }
    finally { setGuardando(false); }
  }
  return <div className="clv-sd-page">
    <header className="clv-sd-heading"><nav aria-label="Ruta de navegación"><Link to="/app/sucursales">Gestión de sucursales</Link><Icon nombre="chevron_right" /><span>Registrar sucursal</span></nav><Link className="clv-sd-back" to="/app/sucursales"><Icon nombre="arrow_back" />Volver al listado</Link></header>
    <div className="clv-sd-layout">
      {resultado ? <Card titulo="Sucursal registrada"><div className="clv-sf-fields"><Alert variant="success" titulo="Sucursal registrada correctamente">{resultado.nombre} quedó registrada con estado activa.</Alert><div className="clv-sd-actions"><Link className="clv-sd-back" to="/app/sucursales">Ver sucursales</Link><Button onClick={() => setResultado(null)}>Registrar otra sucursal</Button></div></div></Card> : <SucursalForm onGuardar={guardar} guardando={guardando} error={error} exito="" />}
      <aside className="clv-sd-aside"><Card titulo="Estado inicial"><p>Toda nueva sucursal inicia activa para asociar telas y asignar personal.</p></Card><Card titulo="Casa Matriz única"><p>El sistema ya cuenta con una única Casa Matriz. Las nuevas ubicaciones se registran como sucursales operativas.</p></Card></aside>
    </div>
  </div>;
}
