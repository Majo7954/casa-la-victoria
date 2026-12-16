
import { NavLink, useLocation } from 'react-router';

import type {
  RolUsuario,
} from '../../services/auth.service';

// ============================================================
// 1. TIPOS
// ============================================================

interface SidebarProps {
  rol: RolUsuario['codigo'];
}

interface OpcionMenu {
  etiqueta: string;
  icono: string;
  ruta?: string;
}

interface SeccionMenu {
  titulo: string;
  opciones: OpcionMenu[];
}

// ============================================================
// 2. MENÚ DEL ADMINISTRADOR
// ============================================================

const MENU_ADMINISTRADOR: SeccionMenu[] = [
  {
    titulo: 'Resumen',
    opciones: [
      {
        etiqueta: 'Panel general',
        icono: 'dashboard',
        ruta: '/app',
      },
    ],
  },
  {
    titulo: 'Operaciones',
    opciones: [
      {
        etiqueta: 'Registro de venta',
        icono: 'point_of_sale',
        ruta: '/app/ventas/nueva',
      },
      { etiqueta: 'Gestión de caja', icono: 'account_balance_wallet', ruta: '/app/cajas' },
      {
        etiqueta: 'Historial de ventas', icono: 'receipt_long', ruta: '/app/ventas',
      },
      {
        etiqueta: 'Recepción de telas',
        icono: 'local_shipping',
        ruta: '/app/recepciones',
      },
      {
        etiqueta: 'Existencias de telas',
        icono: 'inventory_2',
        ruta: '/app/inventario',
      },
    ],
  },
  {
    titulo: 'Administración',
    opciones: [
      {
        etiqueta: 'Catálogo de telas',
        icono: 'texture',
        ruta: '/app/telas',
      },
      {
        etiqueta: 'Proveedores',
        icono: 'storefront',
        ruta: '/app/proveedores',
      },
      {
        etiqueta: 'Sucursales',
        icono: 'apartment',
        ruta: '/app/sucursales',
      },
      {
        etiqueta: 'Usuarios',
        icono: 'group',
        ruta: '/app/usuarios',
      },
    ],
  },
];

// ============================================================
// 3. MENÚ DEL ENCARGADO
// ============================================================

const MENU_ENCARGADO: SeccionMenu[] = [
  {
    titulo: 'Resumen',
    opciones: [
      {
        etiqueta: 'Inicio',
        icono: 'dashboard',
        ruta: '/app',
      },
    ],
  },
  {
    titulo: 'Operaciones de sucursal',
    opciones: [
      {
        etiqueta: 'Recepciones',
        icono: 'local_shipping',
        ruta: '/app/recepciones',
      },
      {
        etiqueta: 'Registro de venta',
        icono: 'point_of_sale',
        ruta: '/app/ventas/nueva',
      },
      { etiqueta: 'Gestión de caja', icono: 'account_balance_wallet', ruta: '/app/cajas' },
      {
        etiqueta: 'Historial de ventas', icono: 'receipt_long', ruta: '/app/ventas',
      },
      {
        etiqueta: 'Inventario',
        icono: 'inventory_2',
        ruta: '/app/inventario',
      },
    ],
  },
  {
    titulo: 'Consulta',
    opciones: [
      {
        etiqueta: 'Mi sucursal',
        icono: 'apartment',
        ruta: '/app/mi-sucursal',
      },
      {
        etiqueta: 'Telas',
        icono: 'texture',
        ruta: '/app/telas',
      },
      {
        etiqueta: 'Proveedores',
        icono: 'storefront',
        ruta: '/app/proveedores',
      },
    ],
  },
];

// ============================================================
// 4. MENÚ DEL VENDEDOR
// ============================================================

const MENU_VENDEDOR: SeccionMenu[] = [
  {
    titulo: 'Mi espacio',
    opciones: [
      {
        etiqueta: 'Inicio',
        icono: 'dashboard',
        ruta: '/app',
      },
      {
        etiqueta: 'Nueva venta',
        icono: 'point_of_sale',
        ruta: '/app/ventas/nueva',
      },
      {
        etiqueta: 'Estado de caja', icono: 'account_balance_wallet', ruta: '/app/cajas',
      },
    ],
  },
  {
    titulo: 'Consulta',
    opciones: [
      {
        etiqueta: 'Mi sucursal',
        icono: 'apartment',
        ruta: '/app/mi-sucursal',
      },
      {
        etiqueta: 'Catálogo de telas',
        icono: 'texture',
        ruta: '/app/telas',
      },
      {
        etiqueta: 'Existencias',
        icono: 'inventory_2',
        ruta: '/app/inventario',
      },
    ],
  },
];

// ============================================================
// 5. NOMBRES DE ROLES
// ============================================================

const NOMBRES_ROL = {
  ADMINISTRADOR: 'Administrador',
  ENCARGADO: 'Encargado de sucursal',
  VENDEDOR: 'Vendedor',
};

// ============================================================
// 6. ICONOS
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
// 7. COMPONENTE
// ============================================================

export function Sidebar({
  rol,
}: SidebarProps) {
  const { pathname } = useLocation();
  let secciones = MENU_VENDEDOR;

  if (rol === 'ADMINISTRADOR') {
    secciones = MENU_ADMINISTRADOR;
  } else if (rol === 'ENCARGADO') {
    secciones = MENU_ENCARGADO;
  }

  return (
    <aside className="clv-sidebar">
      <div className="clv-sidebar-brand">
        <img
          src="/logo-casa-la-victoria.png"
          alt="Logotipo de Casa La Victoria"
          className="clv-sidebar-logo"
        />

        <div className="clv-sidebar-brand-text">
          <strong>Casa La Victoria</strong>
          <span>Control de telas</span>
        </div>
      </div>

      <nav
        className="clv-sidebar-nav"
        aria-label="Menú principal"
      >
        {secciones.map((seccion) => (
          <div
            className="clv-sidebar-section"
            key={seccion.titulo}
          >
            <p className="clv-sidebar-section-title">
              {seccion.titulo}
            </p>

            <div className="clv-sidebar-links">
              {seccion.opciones.map((opcion) => {
                if (opcion.ruta) {
                  return (
                    <NavLink
                      key={opcion.etiqueta}
                      to={opcion.ruta}
                      end={opcion.ruta === "/app" || opcion.ruta === "/app/ventas"}
                      className={({ isActive }) =>
                        [
                          'clv-sidebar-link',
                          (isActive || (opcion.ruta === "/app/ventas" && /^\/app\/ventas\/\d+\/?$/.test(pathname)))
                            ? 'clv-sidebar-link--active'
                            : '',
                        ].join(' ')
                      }
                    >
                      <Icono nombre={opcion.icono} />
                      <span>{opcion.etiqueta}</span>
                    </NavLink>
                  );
                }

                return (
                  <span
                    key={opcion.etiqueta}
                    className={
                      'clv-sidebar-link ' +
                      'clv-sidebar-link--disabled'
                    }
                    title="Funcionalidad pendiente de implementación"
                    aria-disabled="true"
                  >
                    <Icono nombre={opcion.icono} />
                    <span>{opcion.etiqueta}</span>
                    <Icono nombre="lock" />
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="clv-sidebar-footer">
        <Icono nombre="shield_person" />
        <span>
          Rol: {NOMBRES_ROL[rol]}
        </span>
      </div>
    </aside>
  );
}
