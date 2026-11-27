
import {
  Navigate,
  Route,
  Routes,
} from 'react-router';

import { useAuth } from './context/useAuth';

import { AppLayout } from './components/layout/AppLayout';

import { LoginPage } from './features/auth/pages/LoginPage';

import { DashboardPage } from './features/dashboard/pages/DashboardPage';

import { ProtectedRoute } from './routes/ProtectedRoute';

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
// 2. RUTA DE INICIO DE SESIÓN
// ============================================================

function RutaLogin() {
  const { estaAutenticado } = useAuth();

  if (estaAutenticado) {
    return (
      <Navigate
        to="/app"
        replace
      />
    );
  }

  return <LoginPage />;
}

// ============================================================
// 3. RUTAS DEL SISTEMA
// ============================================================

export default function App() {
  return (
    <Routes>
      {/* Redirección inicial */}
      <Route
        path="/"
        element={<RutaInicial />}
      />

      {/* Login público */}
      <Route
        path="/login"
        element={<RutaLogin />}
      />

      {/* Rutas autenticadas */}
      <Route element={<ProtectedRoute />}>
        <Route
          path="/app"
          element={<AppLayout />}
        >
          <Route
            index
            element={<DashboardPage />}
          />
        </Route>
      </Route>

      {/* Rutas desconocidas */}
      <Route
        path="*"
        element={<RutaInicial />}
      />
    </Routes>
  );
}
