
import {
  useEffect,
  useState,
} from 'react';

import type {
  FormEvent,
} from 'react';

import { Link } from 'react-router-dom';

import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';

import { useAuth } from '../../../context/useAuth';

import {
  consultarSucursalesRegistro,
  registrarUsuario,
} from '../services/registro-usuario.service';

import type {
  CodigoRol,
  RespuestaRegistro,
  SucursalOpcion,
} from '../services/registro-usuario.service';

import './RegistroUsuarioPage.css';

// ============================================================
// TIPOS
// ============================================================

type CampoError =
  | 'nombres'
  | 'apellidos'
  | 'correo'
  | 'rol'
  | 'sucursal';

type Errores = Partial<Record<CampoError, string>>;

// ============================================================
// ICONOS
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
// COMPONENTE PRINCIPAL
// ============================================================

export function RegistroUsuarioPage() {
  const { usuario, accessToken } = useAuth();

  // DATOS DEL FORMULARIO
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [correo, setCorreo] = useState('');

  const [rol, setRol] =
    useState<CodigoRol | ''>('');

  const [sucursalId, setSucursalId] =
    useState('');

  // SUCURSALES
  const [sucursales, setSucursales] =
    useState<SucursalOpcion[]>([]);

  const [cargaSucursalesPendiente, setCargandoSucursales] =
    useState(true);

  // ESTADOS DE LA INTERFAZ
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState('');

  const [resultado, setResultado] =
    useState<RespuestaRegistro | null>(null);

  const esAdministrador =
    usuario?.rol.codigo === 'ADMINISTRADOR';

  const cargandoSucursales =
    Boolean(accessToken && esAdministrador) && cargaSucursalesPendiente;

  // ==========================================================
  // CONSULTAR SUCURSALES
  // ==========================================================

  useEffect(() => {
    if (!accessToken || !esAdministrador) {
      return;
    }

    const controller = new AbortController();

    async function cargarSucursales() {
      try {
        const datos =
          await consultarSucursalesRegistro(
            accessToken!,
            controller.signal,
          );

        if (!controller.signal.aborted) {
          setSucursales(datos);
        }
      } catch {
        if (!controller.signal.aborted) {
          setErrorGeneral(
            'No se pudieron cargar las sucursales disponibles.',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setCargandoSucursales(false);
        }
      }
    }

    void cargarSucursales();

    return () => controller.abort();
  }, [accessToken, esAdministrador]);

  // ==========================================================
  // REGLAS DE SUCURSALES
  // ==========================================================

  const sucursalesActivas = sucursales.filter(
    (sucursal) => sucursal.activo,
  );

  const casaMatriz = sucursalesActivas.find(
    (sucursal) => sucursal.es_matriz === true,
  );

  const sucursalesDisponibles =
    rol === 'ADMINISTRADOR'
      ? sucursalesActivas.filter(
          (sucursal) => sucursal.es_matriz,
        )
      : sucursalesActivas;

  function cambiarRol(nuevoRol: CodigoRol | '') {
    setRol(nuevoRol);

    if (nuevoRol === 'ADMINISTRADOR' && casaMatriz) {
      setSucursalId(
        String(casaMatriz.id_sucursal),
      );
    } else {
      setSucursalId('');
    }

    setErrores((actuales) => ({
      ...actuales,
      rol: undefined,
      sucursal: undefined,
    }));
  }

  // ==========================================================
  // REINICIAR FORMULARIO
  // ==========================================================

  function reiniciarFormulario() {
    setNombres('');
    setApellidos('');
    setCorreo('');
    setRol('');
    setSucursalId('');

    setErrores({});
    setErrorGeneral('');
    setResultado(null);
  }

  // ==========================================================
  // VALIDAR Y REGISTRAR
  // ==========================================================

  async function guardar(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      guardando ||
      !accessToken ||
      !esAdministrador
    ) {
      return;
    }

    setErrorGeneral('');

    const nombresLimpios = nombres.trim();
    const apellidosLimpios = apellidos.trim();
    const correoLimpio = correo.trim().toLowerCase();

    const nuevosErrores: Errores = {};

    if (!nombresLimpios) {
      nuevosErrores.nombres =
        'Ingrese los nombres del trabajador.';
    }

    if (!apellidosLimpios) {
      nuevosErrores.apellidos =
        'Ingrese los apellidos del trabajador.';
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        correoLimpio,
      )
    ) {
      nuevosErrores.correo =
        'Ingrese un correo electrónico válido.';
    }

    if (!rol) {
      nuevosErrores.rol =
        'Seleccione un rol.';
    }

    const sucursalSeleccionada =
      sucursalesDisponibles.find(
        (sucursal) =>
          sucursal.id_sucursal === Number(sucursalId),
      );

    if (!sucursalSeleccionada) {
      nuevosErrores.sucursal =
        'Seleccione una sucursal activa.';
    }

    setErrores(nuevosErrores);

    if (
      Object.keys(nuevosErrores).length > 0 ||
      !rol ||
      !sucursalSeleccionada
    ) {
      return;
    }

    setGuardando(true);

    try {
      const respuesta = await registrarUsuario(
        accessToken,
        {
          nombres: nombresLimpios,
          apellidos: apellidosLimpios,
          correo: correoLimpio,
          codigo_rol: rol,
          id_sucursal:
            sucursalSeleccionada.id_sucursal,
        },
      );

      setResultado(respuesta);
    } catch (errorDesconocido) {
      setErrorGeneral(
        errorDesconocido instanceof Error
          ? errorDesconocido.message
          : 'No se pudo registrar al trabajador.',
      );
    } finally {
      setGuardando(false);
    }
  }

  // ==========================================================
  // SEGURIDAD VISUAL
  // ==========================================================

  if (!esAdministrador) {
    return (
      <section
        className="clv-reg-card clv-reg-no-access"
        role="alert"
      >
        No tiene permisos para registrar usuarios.
      </section>
    );
  }

  // ==========================================================
  // INTERFAZ
  // ==========================================================

  return (
    <div className="clv-reg-page">

      {/* ENCABEZADO */}

      <header className="clv-reg-heading">
        <div>
          <h1>Registro de usuario</h1>

          <p>
            Complete los datos del trabajador para
            darle acceso al sistema.
          </p>
        </div>

        <Link
          className="clv-reg-back"
          to="/app/usuarios"
        >
          <Icono nombre="arrow_back" />
          Volver a usuarios
        </Link>
      </header>

      <div className="clv-reg-layout">

        {/* FORMULARIO PRINCIPAL */}

        <section className="clv-reg-card clv-reg-main-card">
          <div className="clv-reg-card-header">
            <h2>Datos de la cuenta</h2>

            <p>
              Todos los campos marcados con * son
              obligatorios. El trabajador establecerá
              su contraseña desde el correo de invitación.
            </p>
          </div>

          {resultado ? (

            // ==============================================
            // REGISTRO COMPLETADO
            // ==============================================

            <div
              className="clv-reg-success"
              role="status"
            >
              <div className="clv-reg-message clv-reg-message--success">
                <Icono nombre="mark_email_read" />

                <div>
                  <strong>
                    Usuario registrado
                  </strong>

                  <p>
                    La cuenta está pendiente de activación.
                    Supabase aceptó la solicitud de invitación.
                    Compruebe la recepción del correo.
                  </p>
                </div>
              </div>

              <dl className="clv-reg-summary">
                <div>
                  <dt>Trabajador</dt>
                  <dd>
                    {resultado.usuario.nombres}{' '}
                    {resultado.usuario.apellidos}
                  </dd>
                </div>

                <div>
                  <dt>Correo</dt>
                  <dd>
                    {resultado.usuario.correo}
                  </dd>
                </div>

                <div>
                  <dt>Rol</dt>
                  <dd>
                    {resultado.usuario.rol}
                  </dd>
                </div>

                <div>
                  <dt>Sucursal</dt>
                  <dd>
                    {resultado.usuario.sucursal}
                  </dd>
                </div>
              </dl>

              <div className="clv-reg-actions">
                <Link
                  className="clv-reg-link-btn"
                  to="/app/usuarios"
                >
                  Ver usuarios
                </Link>

                <Button
                  type="button"
                  leftIcon={<Icono nombre="person_add" />}
                  onClick={reiniciarFormulario}
                >
                  Registrar otro usuario
                </Button>
              </div>
            </div>

          ) : (

            // ==============================================
            // FORMULARIO
            // ==============================================

            <form
              noValidate
              onSubmit={(evento) => {
                void guardar(evento);
              }}
            >
              <div className="clv-reg-fields">

                {errorGeneral && (
                  <div
                    className="clv-reg-message clv-reg-message--error"
                    role="alert"
                  >
                    <Icono nombre="error" />

                    <div>
                      <strong>
                        No se pudo completar el registro
                      </strong>

                      <p>{errorGeneral}</p>
                    </div>
                  </div>
                )}

                {/* NOMBRES Y APELLIDOS */}

                <div className="clv-reg-columns">
                  <InputField
                    id="reg-nombres"
                    label="Nombres"
                    required
                    maxLength={100}
                    autoComplete="given-name"
                    placeholder="Ej. Andrea Sofía"
                    value={nombres}
                    disabled={guardando}
                    error={errores.nombres}
                    onChange={(evento) => {
                      setNombres(evento.target.value);
                    }}
                  />

                  <InputField
                    id="reg-apellidos"
                    label="Apellidos"
                    required
                    maxLength={100}
                    autoComplete="family-name"
                    placeholder="Ej. Choquehuanca Flores"
                    value={apellidos}
                    disabled={guardando}
                    error={errores.apellidos}
                    onChange={(evento) => {
                      setApellidos(evento.target.value);
                    }}
                  />
                </div>

                {/* CORREO ELECTRÓNICO */}

                <InputField
                  id="reg-correo"
                  label="Correo electrónico"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  placeholder="trabajador@gmail.com"
                  value={correo}
                  disabled={guardando}
                  error={errores.correo}
                  leftIcon={<Icono nombre="mail" />}
                  hint={
                    'El administrador no establece ni conoce ' +
                    'la contraseña del trabajador.'
                  }
                  onChange={(evento) => {
                    setCorreo(evento.target.value);
                  }}
                />

                {/* ROL Y SUCURSAL */}

                <div className="clv-reg-columns clv-reg-columns--divider">
                  <div className="clv-reg-select-field">
                    <label htmlFor="reg-rol">
                      Rol del sistema *
                    </label>

                    <select
                      id="reg-rol"
                      value={rol}
                      required
                      disabled={guardando}
                      aria-invalid={Boolean(errores.rol)}
                      onChange={(evento) => {
                        cambiarRol(
                          evento.target.value as CodigoRol | '',
                        );
                      }}
                    >
                      <option value="">
                        Seleccione un rol...
                      </option>

                      <option value="VENDEDOR">
                        Vendedor
                      </option>

                      <option value="ENCARGADO">
                        Encargado de sucursal
                      </option>

                      <option value="ADMINISTRADOR">
                        Administrador
                      </option>
                    </select>

                    <small>
                      Roles predefinidos con permisos fijos.
                    </small>

                    {errores.rol && (
                      <p
                        className="clv-reg-field-error"
                        role="alert"
                      >
                        {errores.rol}
                      </p>
                    )}
                  </div>

                  <div className="clv-reg-select-field">
                    <label htmlFor="reg-sucursal">
                      Sucursal asignada *
                    </label>

                    <select
                      id="reg-sucursal"
                      value={sucursalId}
                      required
                      disabled={
                        guardando ||
                        !accessToken ||
                        cargandoSucursales ||
                        !rol ||
                        (
                          rol === 'ADMINISTRADOR' &&
                          Boolean(casaMatriz)
                        )
                      }
                      aria-invalid={Boolean(
                        errores.sucursal,
                      )}
                      onChange={(evento) => {
                        setSucursalId(evento.target.value);

                        setErrores((actuales) => ({
                          ...actuales,
                          sucursal: undefined,
                        }));
                      }}
                    >
                      <option value="">
                        {cargandoSucursales
                          ? 'Cargando sucursales...'
                          : 'Seleccione una sucursal...'}
                      </option>

                      {sucursalesDisponibles.map(
                        (sucursal) => (
                          <option
                            key={sucursal.id_sucursal}
                            value={sucursal.id_sucursal}
                          >
                            {sucursal.nombre}
                          </option>
                        ),
                      )}
                    </select>

                    <small>
                      {rol === 'ADMINISTRADOR'
                        ? 'Se asigna automáticamente Casa Matriz.'
                        : 'Solo se muestran sucursales activas.'}
                    </small>

                    {rol === 'ADMINISTRADOR' &&
                      !casaMatriz &&
                      !cargandoSucursales && (
                        <p className="clv-reg-field-error">
                          No se identificó Casa Matriz.
                          Revise el campo es_matriz
                          en la respuesta del backend.
                        </p>
                      )}

                    {errores.sucursal && (
                      <p
                        className="clv-reg-field-error"
                        role="alert"
                      >
                        {errores.sucursal}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* ACCIONES */}

              <footer className="clv-reg-footer">
                <Link
                  className="clv-reg-link-btn"
                  to="/app/usuarios"
                >
                  Cancelar
                </Link>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={guardando}
                  loadingLabel="Registrando usuario..."
                  leftIcon={<Icono nombre="send" />}
                  disabled={
                    cargandoSucursales ||
                    sucursalesActivas.length === 0 ||
                    !rol ||
                    !sucursalId ||
                    !accessToken
                  }
                >
                  Registrar y enviar invitación
                </Button>
              </footer>
            </form>
          )}
        </section>

        {/* PANEL INFORMATIVO DE STITCH */}

        <aside className="clv-reg-aside">
          <section className="clv-reg-card clv-reg-side-card">
            <h3>
              <Icono nombre="mark_email_unread" />
              Proceso de activación
            </h3>

            <p>
              <strong>1. Pendiente de activación:</strong>{' '}
              el administrador registra al trabajador
              y se envia un enlace
              mediante Gmail.
            </p>

            <p>
              <strong>2. Activa:</strong>{' '}
              el trabajador abre la invitación,
              establece su contraseña e inicia sesión.
            </p>
          </section>

          <section className="clv-reg-card clv-reg-side-card">
            <h3>
              <Icono nombre="admin_panel_settings" />
              Alcance de los roles
            </h3>

            <div>
              <strong>Administrador</strong>
              <p>
                Está asociado a Casa Matriz y gestiona
                las funciones autorizadas del sistema.
              </p>
            </div>

            <div>
              <strong>Encargado de sucursal</strong>
              <p>
                Gestiona las operaciones autorizadas
                de su sucursal.
              </p>
            </div>

            <div>
              <strong>Vendedor</strong>
              <p>
                Registra ventas y consulta los recursos
                autorizados de su sucursal.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
