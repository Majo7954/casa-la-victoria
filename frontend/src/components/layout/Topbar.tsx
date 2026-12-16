
import type {
  UsuarioSesion,
} from '../../services/auth.service';

// ============================================================
// 1. PROPIEDADES
// ============================================================

interface TopbarProps {
  usuario: UsuarioSesion;
  titulo: string;
  cerrandoSesion: boolean;
  onCerrarSesion: () => void;
}

// ============================================================
// 2. ICONO
// ============================================================

function Icono({
  nombre,
}: {
  nombre: string;
}) {
  return (
    <span
      className="material-symbols-outlined"
      aria-hidden="true"
    >
      {nombre}
    </span>
  );
}

// ============================================================
// 3. BARRA SUPERIOR
// ============================================================

export function Topbar({
  usuario,
  titulo,
  cerrandoSesion,
  onCerrarSesion,
}: TopbarProps) {
  const nombreCompleto = [
    usuario.nombres,
    usuario.apellidos,
  ].filter(Boolean).join(' ');

  return (
    <header className="clv-topbar">
      <div className="clv-topbar-heading">
        <h1>{titulo}</h1>
      </div>

      <div className="clv-topbar-actions">
        {/* Sucursal asignada */}
        <div className="clv-topbar-branch">
          <Icono nombre={usuario.rol.codigo === 'ADMINISTRADOR' ? 'apartment' : 'storefront'} />

          <span>
            {usuario.rol.codigo === 'ADMINISTRADOR' ? 'Vista global · Todas las sucursales' : `Sucursal asignada: ${usuario.sucursal.nombre}`}
          </span>
        </div>

        {/* Trabajador autenticado */}
        <div className="clv-topbar-user">
          <div className="clv-topbar-user-avatar">
            <Icono nombre="person" />
          </div>

          <div className="clv-topbar-user-details">
            <strong>
              {nombreCompleto}
            </strong>

            <span>
              {usuario.rol.nombre}
            </span>
          </div>
        </div>

        {/* Cerrar sesión */}
        <button
          type="button"
          className="clv-topbar-logout"
          onClick={onCerrarSesion}
          disabled={cerrandoSesion}
        >
          <Icono nombre="logout" />

          <span>
            {cerrandoSesion
              ? 'Cerrando...'
              : 'Cerrar sesión'}
          </span>
        </button>
      </div>
    </header>
  );
}
