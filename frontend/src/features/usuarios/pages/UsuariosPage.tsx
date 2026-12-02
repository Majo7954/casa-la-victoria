import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { Link } from 'react-router-dom';

import { useAuth } from '../../../context/useAuth';
import { ApiError } from '../../../services/auth.service';

import {
  listarSucursalesParaFiltro,
  listarUsuarios,
  relacionUnica,
} from '../services/usuarios.service';

import type {
  CodigoRol,
  ConsultarUsuariosParams,
  EstadoUsuario,
  RespuestaUsuarios,
  SucursalFiltro,
  UsuarioListado,
} from '../services/usuarios.service';

import './UsuariosPage.css';

// ============================================================
// 1. CONSTANTES
// ============================================================

const LIMITE = 10;

const ESTADOS: Record<EstadoUsuario, string> = {
  ACTIVO: 'Activo',
  INACTIVO: 'Inactivo',
  PENDIENTE_ACTIVACION: 'Pendiente de activación',
};

type CodigoRolFiltro = CodigoRol | '';
type EstadoFiltro = EstadoUsuario | '';

// ============================================================
// 2. ICONOS
// ============================================================

function Icono({ nombre }: { nombre: string }) {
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
// 3. ESTADO VISUAL DEL USUARIO
// ============================================================

function EstadoCuenta({
  estado,
}: {
  estado: EstadoUsuario;
}) {
  const clases: Record<EstadoUsuario, string> = {
    ACTIVO: 'clv-users-status--active',
    INACTIVO: 'clv-users-status--inactive',
    PENDIENTE_ACTIVACION:
      'clv-users-status--pending',
  };

  return (
    <span
      className={`clv-users-status ${clases[estado]}`}
    >
      <span className="clv-users-status-dot" />
      {ESTADOS[estado]}
    </span>
  );
}

// ============================================================
// 4. FILA DEL LISTADO
// ============================================================

function FilaUsuario({
  usuario,
}: {
  usuario: UsuarioListado;
}) {
  const rol = relacionUnica(usuario.rol);
  const sucursal = relacionUnica(usuario.sucursal);

  const nombre = [
    usuario.nombres,
    usuario.apellidos,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <tr>
      <td>
        <div className="clv-users-person">
          <span className="clv-users-avatar">
            <Icono nombre="person" />
          </span>

          <strong>
            {nombre || 'Sin nombre registrado'}
          </strong>
        </div>
      </td>

      <td className="clv-users-email">
        {usuario.correo ?? 'No disponible'}
      </td>

      <td>{rol?.nombre ?? 'Sin rol'}</td>

      <td>{sucursal?.nombre ?? 'Sin sucursal'}</td>

      <td>
        <EstadoCuenta estado={usuario.estado} />
      </td>

      {/* Edición: solo accesible desde la ruta de administrador */}
      <td>
        <Link
          to={`/app/usuarios/${usuario.id_usuario}/editar`}
          className="clv-users-edit-action"
          aria-label={`Editar usuario ${nombre || 'sin nombre'}`}
          title="Editar usuario"
        >
          <Icono nombre="edit_square" />
          Editar
        </Link>
      </td>
    </tr>
  );
}

// ============================================================
// 5. PÁGINA DE USUARIOS
// ============================================================

export function UsuariosPage() {
  const { accessToken } = useAuth();

  // ==========================================================
  // 6. BÚSQUEDA Y FILTROS
  // ==========================================================

  const [textoBusqueda, setTextoBusqueda] =
    useState('');

  const [busqueda, setBusqueda] =
    useState('');

  const [codigoRol, setCodigoRol] =
    useState<CodigoRolFiltro>('');

  const [idSucursal, setIdSucursal] =
    useState('');

  const [estado, setEstado] =
    useState<EstadoFiltro>('');

  const [pagina, setPagina] =
    useState(1);

  const [recarga, setRecarga] =
    useState(0);

  // ==========================================================
  // 7. DATOS DEL BACKEND
  // ==========================================================

  const [respuesta, setRespuesta] =
    useState<RespuestaUsuarios | null>(null);

  const [sucursales, setSucursales] =
    useState<SucursalFiltro[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [cargandoSucursales, setCargandoSucursales] =
    useState(true);

  const [error, setError] =
    useState('');

  const [errorSucursales, setErrorSucursales] =
    useState('');

  // ==========================================================
  // 8. CONSULTAR SUCURSALES REALES
  // ==========================================================

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const controlador = new AbortController();

    async function cargarSucursales() {
      setCargandoSucursales(true);
      setErrorSucursales('');

      try {
        const resultado =
          await listarSucursalesParaFiltro(
            accessToken!,
            controlador.signal,
          );

        if (!controlador.signal.aborted) {
          setSucursales(resultado.sucursales);
        }
      } catch {
        if (!controlador.signal.aborted) {
          setSucursales([]);

          setErrorSucursales(
            'No se pudieron cargar las sucursales.',
          );
        }
      } finally {
        if (!controlador.signal.aborted) {
          setCargandoSucursales(false);
        }
      }
    }

    void cargarSucursales();

    return () => {
      controlador.abort();
    };
  }, [accessToken]);

  // ==========================================================
  // 9. CONSULTAR USUARIOS CON FILTROS
  // ==========================================================

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const controlador = new AbortController();

    async function cargarUsuarios() {
      setCargando(true);
      setError('');

      const filtros: ConsultarUsuariosParams = {
        pagina,
        limite: LIMITE,
      };

      if (busqueda) {
        filtros.busqueda = busqueda;
      }

      if (codigoRol) {
        filtros.codigo_rol = codigoRol;
      }

      if (idSucursal) {
        filtros.id_sucursal = Number(idSucursal);
      }

      if (estado) {
        filtros.estado = estado;
      }

      try {
        const resultado = await listarUsuarios(
          accessToken!,
          filtros,
          controlador.signal,
        );

        if (controlador.signal.aborted) {
          return;
        }

        setRespuesta(resultado);
      } catch (errorDesconocido) {
        if (controlador.signal.aborted) {
          return;
        }

        setRespuesta(null);

        if (errorDesconocido instanceof ApiError) {
          if (errorDesconocido.status === 403) {
            setError(
              'No tiene permisos para consultar usuarios.',
            );
          } else if (
            errorDesconocido.status === 401
          ) {
            setError(
              'Su sesión no está autorizada. ' +
              'Vuelva a iniciar sesión.',
            );
          } else {
            setError(errorDesconocido.message);
          }
        } else {
          setError(
            'No fue posible consultar los usuarios.',
          );
        }
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarUsuarios();

    return () => {
      controlador.abort();
    };
  }, [
    accessToken,
    pagina,
    busqueda,
    codigoRol,
    idSucursal,
    estado,
    recarga,
  ]);

  // ==========================================================
  // 10. ACCIONES DE FILTROS
  // ==========================================================

  function aplicarBusqueda(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    setPagina(1);
    setBusqueda(textoBusqueda.trim());
  }

  function limpiarFiltros() {
    setTextoBusqueda('');
    setBusqueda('');
    setCodigoRol('');
    setIdSucursal('');
    setEstado('');
    setPagina(1);
    setRecarga((actual) => actual + 1);
  }

  const hayFiltros =
    busqueda !== '' ||
    codigoRol !== '' ||
    idSucursal !== '' ||
    estado !== '';

  // ==========================================================
  // 11. PAGINACIÓN
  // ==========================================================

  const usuarios = respuesta?.usuarios ?? [];

  const paginacion = respuesta?.paginacion;

  const total = paginacion?.total ?? 0;

  const totalPaginas =
    paginacion?.total_paginas ?? 0;

  const desde =
    total === 0
      ? 0
      : (pagina - 1) * LIMITE + 1;

  const hasta =
    Math.min(pagina * LIMITE, total);

  const puedeRetroceder =
    !cargando && pagina > 1;

  const puedeAvanzar =
    !cargando && pagina < totalPaginas;

  // ==========================================================
  // 12. INTERFAZ PRINCIPAL
  // ==========================================================

  return (
    <div className="clv-users-page">
      {/* =====================================================
          ENCABEZADO
          ===================================================== */}

      <div className="clv-users-heading">
        <div>
          <h2>Gestión de usuarios</h2>

          <p>
            Administre y consulte las cuentas,
            roles y sucursales del personal.
          </p>
        </div>

        {/* NUEVO: ACCIONES DEL ENCABEZADO */}

        <div className="clv-users-heading-actions">
          <button
            type="button"
            className="clv-users-refresh"
            disabled={cargando}
            onClick={() => {
              setRecarga((valor) => valor + 1);
            }}
          >
            <Icono nombre="refresh" />
            Actualizar
          </button>

          <Link
            to="/app/usuarios/nuevo"
            className="clv-users-register-button"
          >
            <Icono nombre="person_add" />
            Registrar usuario
          </Link>
        </div>
      </div>

      {/* =====================================================
          FILTROS
          ===================================================== */}

      <section
        className="clv-users-filters"
        aria-label="Búsqueda y filtros"
      >
        <form
          className="clv-users-search-form"
          onSubmit={aplicarBusqueda}
          role="search"
        >
          <label
            className="clv-users-visually-hidden"
            htmlFor="buscar-usuarios"
          >
            Buscar usuarios
          </label>

          <div className="clv-users-search-input">
            <Icono nombre="search" />

            <input
              id="buscar-usuarios"
              type="search"
              placeholder="Buscar por nombre, apellido o correo"
              value={textoBusqueda}
              onChange={(evento) => {
                const valor = evento.target.value;

                setTextoBusqueda(valor);

                if (!valor && busqueda) {
                  setBusqueda('');
                  setPagina(1);
                }
              }}
            />
          </div>

          <button
            type="submit"
            className="clv-users-search-button"
          >
            Buscar
          </button>
        </form>

        <div className="clv-users-filter-controls">
          {/* ROL */}

          <div className="clv-users-filter-field">
            <label htmlFor="filtro-rol">
              Rol
            </label>

            <select
              id="filtro-rol"
              value={codigoRol}
              onChange={(evento) => {
                setCodigoRol(
                  evento.target.value as CodigoRolFiltro,
                );

                setPagina(1);
              }}
            >
              <option value="">
                Todos los roles
              </option>

              <option value="ADMINISTRADOR">
                Administrador
              </option>

              <option value="ENCARGADO">
                Encargado de sucursal
              </option>

              <option value="VENDEDOR">
                Vendedor
              </option>
            </select>
          </div>

          {/* SUCURSAL */}

          <div className="clv-users-filter-field">
            <label htmlFor="filtro-sucursal">
              Sucursal
            </label>

            <select
              id="filtro-sucursal"
              value={idSucursal}
              disabled={
                cargandoSucursales ||
                Boolean(errorSucursales)
              }
              onChange={(evento) => {
                setIdSucursal(evento.target.value);
                setPagina(1);
              }}
            >
              <option value="">
                {cargandoSucursales
                  ? 'Cargando sucursales...'
                  : 'Todas las sucursales'}
              </option>

              {sucursales.map((sucursal) => (
                <option
                  key={sucursal.id_sucursal}
                  value={sucursal.id_sucursal}
                >
                  {sucursal.nombre}
                  {!sucursal.activo
                    ? ' (Inactiva)'
                    : ''}
                </option>
              ))}
            </select>
          </div>

          {/* ESTADO */}

          <div className="clv-users-filter-field">
            <label htmlFor="filtro-estado">
              Estado
            </label>

            <select
              id="filtro-estado"
              value={estado}
              onChange={(evento) => {
                setEstado(
                  evento.target.value as EstadoFiltro,
                );

                setPagina(1);
              }}
            >
              <option value="">
                Todos los estados
              </option>

              <option value="ACTIVO">
                Activo
              </option>

              <option value="PENDIENTE_ACTIVACION">
                Pendiente de activación
              </option>

              <option value="INACTIVO">
                Inactivo
              </option>
            </select>
          </div>

          <button
            type="button"
            className="clv-users-clear-button"
            onClick={limpiarFiltros}
            disabled={!hayFiltros && !textoBusqueda}
          >
            <Icono nombre="filter_alt_off" />
            Limpiar filtros
          </button>
        </div>

        {errorSucursales && (
          <p
            className="clv-users-filter-error"
            role="alert"
          >
            {errorSucursales}
          </p>
        )}
      </section>

      {/* =====================================================
          TABLA
          ===================================================== */}

      <section
        className="clv-users-card"
        aria-label="Listado de trabajadores"
      >
        <div className="clv-users-card-header">
          <div>
            <h3>Trabajadores registrados</h3>

            <p>
              Información obtenida del sistema.
            </p>
          </div>

          {respuesta && !cargando && (
            <span className="clv-users-count">
              {total}{' '}
              {total === 1
                ? 'resultado'
                : 'resultados'}
            </span>
          )}
        </div>

        {/* ERROR */}

        {error ? (
          <div
            className="clv-users-error"
            role="alert"
          >
            <Icono nombre="error" />
            {error}
          </div>
        ) : cargando ? (
          /* CARGANDO */

          <div
            className="clv-users-empty"
            role="status"
          >
            <Icono nombre="progress_activity" />

            <strong>
              Consultando trabajadores...
            </strong>

            <p>
              Recuperando los registros del servidor.
            </p>
          </div>
        ) : usuarios.length === 0 ? (
          /* SIN RESULTADOS */

          <div className="clv-users-empty">
            <Icono nombre="search_off" />

            <strong>
              {hayFiltros
                ? 'No se encontraron usuarios'
                : 'No hay usuarios registrados'}
            </strong>

            <p>
              {hayFiltros
                ? 'Ninguna cuenta coincide con los ' +
                  'criterios de búsqueda o los ' +
                  'filtros seleccionados.'
                : 'No existen registros disponibles ' +
                  'en el listado de trabajadores.'}
            </p>

            {hayFiltros && (
              <button
                type="button"
                className="clv-users-refresh"
                onClick={limpiarFiltros}
              >
                Limpiar filtros y mostrar todos
              </button>
            )}

            {!hayFiltros && pagina > 1 && (
              <button
                type="button"
                className="clv-users-refresh"
                onClick={() => setPagina(1)}
              >
                Ir a la primera página
              </button>
            )}
          </div>
        ) : (
          /* DATOS REALES */

          <div className="clv-users-table-scroll">
            <table className="clv-users-table">
              <thead>
                <tr>
                  <th scope="col">
                    Nombre completo
                  </th>
                  <th scope="col">
                    Correo electrónico
                  </th>
                  <th scope="col">
                    Rol
                  </th>
                  <th scope="col">
                    Sucursal
                  </th>
                  <th scope="col">
                    Estado
                  </th>
                  <th scope="col">
                    Acciones
                  </th>
                </tr>
              </thead>

              <tbody>
                {usuarios.map((usuario) => (
                  <FilaUsuario
                    key={usuario.id_usuario}
                    usuario={usuario}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* =================================================
            PAGINACIÓN
            ================================================= */}

        {!error &&
          !cargando &&
          respuesta &&
          total > 0 && (
            <div className="clv-users-pagination">
              <p>
                Mostrando {desde}–{hasta} de {total}
              </p>

              <div className="clv-users-pagination-actions">
                <button
                  type="button"
                  disabled={!puedeRetroceder}
                  onClick={() => {
                    setPagina((valor) =>
                      Math.max(1, valor - 1),
                    );
                  }}
                >
                  <Icono nombre="chevron_left" />
                  Anterior
                </button>

                <span>
                  Página {pagina} de {totalPaginas}
                </span>

                <button
                  type="button"
                  disabled={!puedeAvanzar}
                  onClick={() => {
                    setPagina((valor) => valor + 1);
                  }}
                >
                  Siguiente
                  <Icono nombre="chevron_right" />
                </button>
              </div>
            </div>
          )}
      </section>
    </div>
  );
}
