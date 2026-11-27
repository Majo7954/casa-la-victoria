
import { useState } from 'react';

import {
  Outlet,
  useNavigate,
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
  // TÍTULO SEGÚN EL ROL
  // ==========================================================

  const titulos = {
    ADMINISTRADOR: 'Panel del administrador',
    ENCARGADO: 'Panel de sucursal',
    VENDEDOR: 'Inicio del vendedor',
  };

  return (
    <div className="clv-app-layout">
      <Sidebar rol={usuario.rol.codigo} />

      <div className="clv-app-main">
        <Topbar
          usuario={usuario}
          titulo={titulos[usuario.rol.codigo]}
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
