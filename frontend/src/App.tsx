
import {
  Navigate,
  Route,
  Routes,
} from 'react-router';

import { useAuth } from './context/useAuth';

import { AppLayout } from './components/layout/AppLayout';

import { LoginPage } from './features/auth/pages/LoginPage';

import { DashboardPage } from './features/dashboard/pages/DashboardPage';

import { UsuariosPage } from './features/usuarios/pages/UsuariosPage';

import { RegistroUsuarioPage } from './features/usuarios/pages/RegistroUsuarioPage';

import { ActivarCuentaPage } from './features/auth/pages/ActivarCuentaPage';

import { ProtectedRoute } from './routes/ProtectedRoute';

import { EditarUsuarioPage } from './features/usuarios/pages/EditarUsuarioPage';

import { RecuperarContrasenaPage } from './features/auth/pages/RecuperarContrasenaPage';

import { RestablecerContrasenaPage } from './features/auth/pages/RestablecerContrasenaPage';

// ============================================================
// 1. RUTA INICIAL
// ============================================================

function RutaInicial() {
  const { estaAutenticado } = useAuth();

  return (
    <Navigate
      to={estaAutenticado ? '/app' : '/login'}
      replace
    />
  );
}

// ============================================================
// 2. RUTA DE LOGIN
// ============================================================

function RutaLogin() {
  const { estaAutenticado } = useAuth();

  if (estaAutenticado) {
    return (
      <Navigate to="/app" replace />
    );
  }

  return <LoginPage />;
}

// ============================================================
// 3. PROTECCIÓN DEL MÓDULO DE USUARIOS
// ============================================================

function RutaSoloAdministrador({
  children,
}: {
  children: React.ReactNode;
}) {
  const { usuario } = useAuth();

  if (
    !usuario ||
    usuario.rol.codigo !== 'ADMINISTRADOR'
  ) {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

// ============================================================
// 4. RUTAS DE LA APLICACIÓN
// ============================================================

export default function App() {
  return (
    <Routes>
      {/* ======================================================
          RUTA INICIAL
          ====================================================== */}

      <Route
        path="/"
        element={<RutaInicial />}
      />

      {/* ======================================================
          LOGIN
          ====================================================== */}

      <Route
        path="/login"
        element={<RutaLogin />}
      />

      {/* ======================================================
          ACTIVACIÓN DE CUENTA
          RUTA PÚBLICA: NO NECESITA LOGIN
          ====================================================== */}

      <Route
        path="/activar-cuenta"
        element={<ActivarCuentaPage />}
      />

      <Route
        path="/recuperar-contrasena"
        element={<RecuperarContrasenaPage />}
      />

      <Route
        path="/restablecer-contrasena"
        element={<RestablecerContrasenaPage />}
      />

      {/* ======================================================
          RUTAS PRIVADAS
          ====================================================== */}

      <Route element={<ProtectedRoute />}>
        <Route
          path="/app"
          element={<AppLayout />}
        >
          {/* DASHBOARD */}

          <Route
            index
            element={<DashboardPage />}
          />

          {/* ================================================
              GESTIÓN DE USUARIOS
              SOLO ADMINISTRADOR
              ================================================ */}

          <Route
            path="usuarios"
            element={
              <RutaSoloAdministrador>
                <UsuariosPage />
              </RutaSoloAdministrador>
            }
          />

          {/* ================================================
              REGISTRO DE USUARIO
              SOLO ADMINISTRADOR
              ================================================ */}

          <Route
            path="usuarios/nuevo"
            element={
              <RutaSoloAdministrador>
                <RegistroUsuarioPage />
              </RutaSoloAdministrador>
            }
          />

          <Route
            path="usuarios/:id/editar"
            element={
              <RutaSoloAdministrador>
                <EditarUsuarioPage />
              </RutaSoloAdministrador>
            }
          />
        </Route>
      </Route>

      {/* ======================================================
          RUTA NO ENCONTRADA
          ====================================================== */}

      <Route
        path="*"
        element={<RutaInicial />}
      />
    </Routes>
  );
}
