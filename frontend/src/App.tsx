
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

import { SucursalesPage } from './features/sucursales/pages/SucursalesPage';
import { RegistroSucursalPage } from './features/sucursales/pages/RegistroSucursalPage';
import { EditarSucursalPage } from './features/sucursales/pages/EditarSucursalPage';
import { MiSucursalPage } from './features/sucursales/pages/MiSucursalPage';

import { TelasPage } from './features/telas/pages/TelasPage';
import { RegistroTelaPage } from './features/telas/pages/RegistroTelaPage';
import { EditarTelaPage } from './features/telas/pages/EditarTelaPage';

import { ProveedoresPage } from './features/proveedores/pages/ProveedoresPage';
import { RecepcionesPage, RegistroRecepcionPage, RecepcionDetallePage } from './features/recepciones/pages/RecepcionesPage';
import { InventarioPage, RolloDetallePage, MovimientosPage } from './features/inventario/pages/InventarioPage';
import { CajasPage, HistorialCajasPage, CajaDetallePage } from './features/cajas/pages/CajasPage';
import { VentasPage, RegistroVentaPage, VentaDetallePage } from './features/ventas/pages/VentasPage';
function RutaPersonalInventario({children}:{children:React.ReactNode}) {
  const {usuario}=useAuth();
  return usuario && usuario.rol.codigo !== 'VENDEDOR' ? <>{children}</> : <Navigate to="/app" replace/>;
}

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
          {/* GESTIÓN DE SUCURSALES */}
          <Route path="sucursales" element={<RutaSoloAdministrador><SucursalesPage /></RutaSoloAdministrador>} />
          <Route path="sucursales/nuevo" element={<RutaSoloAdministrador><RegistroSucursalPage /></RutaSoloAdministrador>} />
          <Route path="sucursales/:id/editar" element={<RutaSoloAdministrador><EditarSucursalPage /></RutaSoloAdministrador>} />
          <Route path="mi-sucursal" element={<MiSucursalPage />} />

          <Route path="proveedores" element={<RutaPersonalInventario><ProveedoresPage/></RutaPersonalInventario>}/>
          <Route path="recepciones" element={<RutaPersonalInventario><RecepcionesPage/></RutaPersonalInventario>}/>
          <Route path="recepciones/nueva" element={<RutaPersonalInventario><RegistroRecepcionPage/></RutaPersonalInventario>}/>
          <Route path="recepciones/:id" element={<RutaPersonalInventario><RecepcionDetallePage/></RutaPersonalInventario>}/>
          <Route path="inventario" element={<InventarioPage/>}/>
          <Route path="inventario/rollos/:id" element={<RolloDetallePage/>}/>
          <Route path="inventario/movimientos" element={<RutaPersonalInventario><MovimientosPage/></RutaPersonalInventario>}/>
          {/* GESTIÓN DE CAJA Y VENTAS */}
          <Route path="cajas" element={<CajasPage/>}/>
          <Route path="cajas/historial" element={<RutaPersonalInventario><HistorialCajasPage/></RutaPersonalInventario>}/>
          <Route path="cajas/:id" element={<RutaPersonalInventario><CajaDetallePage/></RutaPersonalInventario>}/>
          <Route path="ventas/nueva" element={<RegistroVentaPage/>}/>
          <Route path="ventas" element={<RutaPersonalInventario><VentasPage/></RutaPersonalInventario>}/>
          <Route path="ventas/:id" element={<RutaPersonalInventario><VentaDetallePage/></RutaPersonalInventario>}/>
          {/* GESTIÓN Y CONSULTA DE TELAS */}
          <Route path="telas" element={<TelasPage />} />
          <Route path="telas/nuevo" element={<RutaSoloAdministrador><RegistroTelaPage /></RutaSoloAdministrador>} />
          <Route path="telas/:id/editar" element={<RutaSoloAdministrador><EditarTelaPage /></RutaSoloAdministrador>} />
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
