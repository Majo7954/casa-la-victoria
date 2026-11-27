
import { useAuth } from '../../../context/useAuth';

// ============================================================
// 1. CONFIGURACIÓN DEL CONTENIDO SEGÚN ROL
// ============================================================

const CONTENIDO_POR_ROL = {
  ADMINISTRADOR: {
    titulo: 'Resumen general',
    descripcion:
      'Espacio de administración y supervisión ' +
      'de Casa La Victoria.',
    tituloPanel: 'Indicadores generales',
    descripcionPanel:
      'Los indicadores de inventario, ventas y ' +
      'sucursales se mostrarán cuando estos ' +
      'módulos estén implementados y conectados ' +
      'con sus datos reales.',
  },

  ENCARGADO: {
    titulo: 'Resumen de sucursal',
    descripcion:
      'Espacio de seguimiento de las operaciones ' +
      'de la sucursal asignada.',
    tituloPanel: 'Indicadores de sucursal',
    descripcionPanel:
      'Los indicadores de existencias, recepciones ' +
      'y ventas de esta sucursal se mostrarán ' +
      'cuando sus módulos estén disponibles.',
  },

  VENDEDOR: {
    titulo: 'Mi espacio de trabajo',
    descripcion:
      'Espacio de consulta y registro comercial ' +
      'de Casa La Victoria.',
    tituloPanel: 'Información comercial',
    descripcionPanel:
      'La información de sus ventas y las consultas ' +
      'de existencias se mostrarán cuando ' +
      'estos módulos estén implementados.',
  },
};

// ============================================================
// 2. DASHBOARD
// ============================================================

export function DashboardPage() {
  const { usuario } = useAuth();

  if (!usuario) {
    return null;
  }

  const contenido =
    CONTENIDO_POR_ROL[usuario.rol.codigo];

  return (
    <div className="clv-dashboard">
      {/* Encabezado */}
      <div className="clv-dashboard-intro">
        <h2>
          Bienvenido, {usuario.nombres}
        </h2>

        <p>{contenido.descripcion}</p>
      </div>

      {/* Información sobre indicadores pendientes */}
      <section
        className="clv-dashboard-panel"
        aria-labelledby="dashboard-panel-titulo"
      >
        <div className="clv-dashboard-panel-header">
          <div className="clv-dashboard-panel-icon">
            <span
              className="material-symbols-outlined"
              aria-hidden="true"
            >
              monitoring
            </span>
          </div>

          <h3 id="dashboard-panel-titulo">
            {contenido.tituloPanel}
          </h3>
        </div>

        <p>
          {contenido.descripcionPanel}
        </p>
      </section>
    </div>
  );
}
