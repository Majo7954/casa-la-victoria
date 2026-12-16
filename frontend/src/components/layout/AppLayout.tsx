
import { useState } from 'react';

import {
  Outlet,
  useNavigate,
  useLocation,
  matchPath,
} from 'react-router';

import { useAuth } from '../../context/useAuth';

import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

import './AppLayout.css';

// ============================================================
// LAYOUT PRINCIPAL DEL SISTEMA
// ============================================================

export function AppLayout() {
  const {
    usuario,
    cerrarSesionUsuario,
  } = useAuth();

  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [cerrandoSesion, setCerrandoSesion] =
    useState(false);

  const [errorSesion, setErrorSesion] =
    useState('');

  // ==========================================================
  // CERRAR SESIÓN EN NESTJS
  // ==========================================================

  async function manejarCerrarSesion() {
    if (cerrandoSesion) {
      return;
    }

    setCerrandoSesion(true);
    setErrorSesion('');

    try {
      await cerrarSesionUsuario();

      navigate('/login', {
        replace: true,
      });
    } catch {
      setErrorSesion(
        'No se pudo confirmar el cierre de sesión. ' +
        'Verifique su conexión e intente nuevamente.',
      );
    } finally {
      setCerrandoSesion(false);
    }
  }

  if (!usuario) {
    return null;
  }

  // ==========================================================
  // TÍTULO SEGÚN LA RUTA ACTUAL
  // ==========================================================

  const titulos = {
    ADMINISTRADOR: 'Panel del administrador',
    ENCARGADO: 'Panel de sucursal',
    VENDEDOR: 'Inicio del vendedor',
  };

  const rutas: Array<[string, string]> = [
    ['/app/usuarios/nuevo', 'Registrar usuario'],
    ['/app/usuarios/:id/editar', 'Editar usuario'],
    ['/app/usuarios', 'Gestión de usuarios'],
    ['/app/sucursales/nuevo', 'Registrar sucursal'],
    ['/app/sucursales/:id/editar', 'Editar sucursal'],
    ['/app/sucursales', 'Gestión de sucursales'],
    ['/app/mi-sucursal', 'Mi sucursal'],
    ['/app/telas/nuevo', 'Registrar tela'],
    ['/app/telas/:id/editar', 'Editar tela'],
    ['/app/telas', 'Catálogo de telas'],
    ['/app/proveedores', 'Gestión de proveedores'],
    ['/app/recepciones/nueva', 'Registro de recepción'],
    ['/app/recepciones/:id', 'Detalle de recepción'],
    ['/app/recepciones', 'Historial de recepciones'],
    ['/app/inventario/movimientos', 'Movimientos de existencias'],
    ['/app/inventario/rollos/:id', 'Detalle de rollo'],
    ['/app/inventario', 'Existencias de telas'],
    ['/app/cajas/historial', 'Historial de cajas'],
    ['/app/cajas/:id', 'Detalle de caja'],
    ['/app/cajas', usuario.rol.codigo === 'VENDEDOR' ? 'Estado de caja' : 'Gestión de caja'],
    ['/app/ventas/nueva', 'Registro de venta'],
    ['/app/ventas/:id', 'Detalle de venta'],
    ['/app/ventas', 'Historial de ventas'],
  ];
  const titulo = rutas.find(([ruta]) => matchPath({ path: ruta, end: true }, pathname))?.[1]
    ?? titulos[usuario.rol.codigo];

  return (
    <div className="clv-app-layout">
      <Sidebar rol={usuario.rol.codigo} />

      <div className="clv-app-main">
        <Topbar
          usuario={usuario}
          titulo={titulo}
          cerrandoSesion={cerrandoSesion}
          onCerrarSesion={() => {
            void manejarCerrarSesion();
          }}
        />

        {errorSesion && (
          <div
            className="clv-layout-error"
            role="alert"
          >
            {errorSesion}
          </div>
        )}

        <main className="clv-app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
