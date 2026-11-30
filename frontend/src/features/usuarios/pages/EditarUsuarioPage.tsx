
import {
  useEffect,
  useState,
} from 'react';

import type {
  FormEvent,
} from 'react';

import {
  Link,
  useParams,
} from 'react-router-dom';

import { useAuth } from '../../../context/useAuth';

import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';

import {
  obtenerUsuarioEdicion,
  obtenerSucursalesEdicion,
  actualizarUsuario,
} from '../services/editar-usuario.service';

import type {
  CodigoRolEdicion,
  SucursalEdicion,
  UsuarioEdicion,
  ActualizarUsuarioDatos,
} from '../services/editar-usuario.service';

import './EditarUsuarioPage.css';

// ============================================================
// TIPOS
// ============================================================

interface ErroresFormulario {
  nombres?: string;
  apellidos?: string;
  sucursal?: string;
}

interface FormularioEdicion {
  nombres: string;
  apellidos: string;
  codigoRol: CodigoRolEdicion;
  idSucursal: string;
}

const NOMBRE_ROL: Record<CodigoRolEdicion, string> = {
  ADMINISTRADOR: 'Administrador',
  ENCARGADO: 'Encargado de sucursal',
  VENDEDOR: 'Vendedor',
};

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

function nombreCompleto(usuario: UsuarioEdicion) {
  return `${usuario.nombres} ${usuario.apellidos}`.trim();
}

// ============================================================
// PÁGINA
// ============================================================

export function EditarUsuarioPage() {
  const { id } = useParams<{ id: string }>();
  const { accessToken } = useAuth();

  const [usuario, setUsuario] =
    useState<UsuarioEdicion | null>(null);

  const [sucursales, setSucursales] =
    useState<SucursalEdicion[]>([]);

  const [formulario, setFormulario] =
    useState<FormularioEdicion | null>(null);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [errorCarga, setErrorCarga] = useState('');
  const [errorGuardado, setErrorGuardado] = useState('');
  const [mensajeExito, setMensajeExito] = useState('');

  const [errores, setErrores] =
    useState<ErroresFormulario>({});

  const [confirmacionAbierta, setConfirmacionAbierta] =
    useState(false);

  // ==========================================================
  // CARGAR USUARIO Y SUCURSALES
  // ==========================================================

  useEffect(() => {
    if (!id || !accessToken) {
      setCargando(false);
      setErrorCarga('No se pudo identificar al usuario.');
      return;
    }

    const controlador = new AbortController();

    async function cargar() {
      setCargando(true);
      setErrorCarga('');

      try {
        const [datosUsuario, datosSucursales] =
          await Promise.all([
            obtenerUsuarioEdicion(
              accessToken!,
              id!,
              controlador.signal,
            ),
            obtenerSucursalesEdicion(
              accessToken!,
              controlador.signal,
            ),
          ]);

        if (controlador.signal.aborted) return;

        setUsuario(datosUsuario);
        setSucursales(datosSucursales);

        setFormulario({
          nombres: datosUsuario.nombres,
          apellidos: datosUsuario.apellidos,
          codigoRol: datosUsuario.rol.codigo,
          idSucursal: String(
            datosUsuario.sucursal.id_sucursal,
          ),
        });
      } catch (errorDesconocido) {
        if (controlador.signal.aborted) return;

        setErrorCarga(
          errorDesconocido instanceof Error
            ? errorDesconocido.message
            : 'No se pudo cargar la información.',
        );
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargar();

    return () => controlador.abort();
  }, [id, accessToken]);

  // ==========================================================
  // SUCURSALES DISPONIBLES
  // ==========================================================

  const sucursalesActivas = sucursales.filter(
    (sucursal) => sucursal.activo,
  );

  const matriz = sucursalesActivas.find(
    (sucursal) => sucursal.es_matriz,
  );

  const sucursalActual = usuario
    ? sucursales.find(
        (sucursal) =>
          sucursal.id_sucursal ===
          usuario.sucursal.id_sucursal,
      )
    : undefined;

  // Conservar la sucursal actual en el selector,
  // incluso si fue inactivada posteriormente.
  const sucursalesSeleccionables = sucursales.filter(
    (sucursal) =>
      sucursal.activo ||
      sucursal.id_sucursal ===
        usuario?.sucursal.id_sucursal,
  );

  function cambiarRol(rol: CodigoRolEdicion) {
    if (!formulario) return;

    setMensajeExito('');
    setErrorGuardado('');

    setFormulario({
      ...formulario,
      codigoRol: rol,
      idSucursal:
        rol === 'ADMINISTRADOR'
          ? String(matriz?.id_sucursal ?? '')
          : formulario.codigoRol === 'ADMINISTRADOR'
            ? ''
            : formulario.idSucursal,
    });
  }

  // ==========================================================
  // DETECTAR CAMBIOS
  // ==========================================================

  function construirCambios():
    ActualizarUsuarioDatos | null {
    if (!formulario || !usuario) return null;

    const cambios: ActualizarUsuarioDatos = {};

    const nombres = formulario.nombres.trim();
    const apellidos = formulario.apellidos.trim();

    if (nombres !== usuario.nombres) {
      cambios.nombres = nombres;
    }

    if (apellidos !== usuario.apellidos) {
      cambios.apellidos = apellidos;
    }

    if (formulario.codigoRol !== usuario.rol.codigo) {
      cambios.codigo_rol = formulario.codigoRol;
    }

    if (
      Number(formulario.idSucursal) !==
      usuario.sucursal.id_sucursal
    ) {
      cambios.id_sucursal =
        Number(formulario.idSucursal);
    }

    return cambios;
  }

  const cambiosActuales = construirCambios();

  const hayCambios =
    cambiosActuales !== null &&
    Object.keys(cambiosActuales).length > 0;

  const cambiaAsignacion =
    formulario !== null &&
    usuario !== null &&
    (
      formulario.codigoRol !== usuario.rol.codigo ||
      Number(formulario.idSucursal) !==
        usuario.sucursal.id_sucursal
    );

  // ==========================================================
  // VALIDACIONES
  // ==========================================================

  function validar() {
    if (!formulario || !usuario) return false;

    const nuevosErrores: ErroresFormulario = {};

    if (!formulario.nombres.trim()) {
      nuevosErrores.nombres =
        'Los nombres son obligatorios.';
    }

    if (!formulario.apellidos.trim()) {
      nuevosErrores.apellidos =
        'Los apellidos son obligatorios.';
    }

    const idSucursal = Number(formulario.idSucursal);

    const seleccionada = sucursales.find(
      (sucursal) =>
        sucursal.id_sucursal === idSucursal,
    );

    if (
      !seleccionada ||
      !(
        seleccionada.activo ||
        (
          seleccionada.id_sucursal ===
            usuario.sucursal.id_sucursal &&
          formulario.codigoRol === usuario.rol.codigo
        )
      )
    ) {
      nuevosErrores.sucursal =
        'Seleccione una sucursal válida y activa.';
    }

    if (
      formulario.codigoRol === 'ADMINISTRADOR' &&
      !seleccionada?.es_matriz
    ) {
      nuevosErrores.sucursal =
        'El administrador debe pertenecer a Casa Matriz.';
    }

    setErrores(nuevosErrores);

    return Object.keys(nuevosErrores).length === 0;
  }

  // ==========================================================
  // GUARDAR
  // ==========================================================

  async function guardarCambios() {
    if (!id || !accessToken || guardando) return;

    const cambios = construirCambios();

    if (!cambios || Object.keys(cambios).length === 0) {
      setConfirmacionAbierta(false);
      return;
    }

    setGuardando(true);
    setErrorGuardado('');
    setMensajeExito('');

    try {
      await actualizarUsuario(
        accessToken,
        id,
        cambios,
      );

      // Recuperar los datos reales después de guardar.
      const actualizado = await obtenerUsuarioEdicion(
        accessToken,
        id,
      );

      setUsuario(actualizado);

      setFormulario({
        nombres: actualizado.nombres,
        apellidos: actualizado.apellidos,
        codigoRol: actualizado.rol.codigo,
        idSucursal: String(
          actualizado.sucursal.id_sucursal,
        ),
      });

      setMensajeExito(
        'Los cambios se guardaron correctamente.',
      );

      setConfirmacionAbierta(false);
    } catch (errorDesconocido) {
      setConfirmacionAbierta(false);

      setErrorGuardado(
        errorDesconocido instanceof Error
          ? errorDesconocido.message
          : 'No se pudieron guardar los cambios.',
      );
    } finally {
      setGuardando(false);
    }
  }

  function enviar(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    setErrorGuardado('');
    setMensajeExito('');

    if (!validar()) return;

    if (!hayCambios) {
      setMensajeExito(
        'No se detectaron cambios para guardar.',
      );
      return;
    }

    // La confirmación es obligatoria cuando cambian
    // el rol o la sucursal.
    if (cambiaAsignacion) {
      setConfirmacionAbierta(true);
      return;
    }

    void guardarCambios();
  }

  // ==========================================================
  // ESTADOS DE CARGA
  // ==========================================================

  if (cargando) {
    return (
      <div className="clv-edit-loading" role="status">
        <Icono nombre="progress_activity" />
        Cargando información del usuario...
      </div>
    );
  }

  if (errorCarga || !usuario || !formulario) {
    return (
      <section className="clv-edit-card clv-edit-error-page">
        <h2>No se pudo abrir la edición</h2>
        <p>{errorCarga || 'Usuario no disponible.'}</p>

        <Link to="/app/usuarios">
          Volver al listado
        </Link>
      </section>
    );
  }

  // ==========================================================
  // INTERFAZ BASADA EN STITCH
  // ==========================================================

  return (
    <div className="clv-edit-page">
      {/* NAVEGACIÓN */}

      <div className="clv-edit-navigation">
        <nav aria-label="Ruta de navegación">
          <Link to="/app/usuarios">Usuarios</Link>
          <Icono nombre="chevron_right" />
          <span>
            Editar: {nombreCompleto(usuario)}
          </span>
        </nav>

        <Link
          to="/app/usuarios"
          className="clv-edit-back"
        >
          <Icono nombre="arrow_back" />
          Volver al listado
        </Link>
      </div>

      <div className="clv-edit-layout">
        <div className="clv-edit-main-column">
          {/* ================================================
              INFORMACIÓN PERSONAL Y ASIGNACIÓN
              ================================================ */}

          <section className="clv-edit-card">
            <div className="clv-edit-card-heading">
              <div>
                <h2>
                  Información personal y asignación
                </h2>
                <p>
                  Edite nombres, apellidos, rol o sucursal
                  asignada.
                </p>
              </div>

              <span
                className={`clv-edit-status clv-edit-status--${usuario.estado.toLowerCase()}`}
              >
                {usuario.estado === 'ACTIVO'
                  ? 'Cuenta activa'
                  : usuario.estado === 'INACTIVO'
                    ? 'Cuenta inactiva'
                    : 'Pendiente de activación'}
              </span>
            </div>

            <form noValidate onSubmit={enviar}>
              <div className="clv-edit-fields">
                {mensajeExito && (
                  <div
                    className="clv-edit-message clv-edit-message--success"
                    role="status"
                  >
                    <Icono nombre="check_circle" />
                    <span>{mensajeExito}</span>
                  </div>
                )}

                {errorGuardado && (
                  <div
                    className="clv-edit-message clv-edit-message--error"
                    role="alert"
                  >
                    <Icono nombre="error" />
                    <span>{errorGuardado}</span>
                  </div>
                )}

                <div className="clv-edit-two-columns">
                  <InputField
                    id="editar-nombres"
                    label="Nombres"
                    required
                    maxLength={100}
                    value={formulario.nombres}
                    disabled={guardando}
                    error={errores.nombres}
                    onChange={(evento) => {
                      setFormulario({
                        ...formulario,
                        nombres: evento.target.value,
                      });
                      setMensajeExito('');
                    }}
                  />

                  <InputField
                    id="editar-apellidos"
                    label="Apellidos"
                    required
                    maxLength={100}
                    value={formulario.apellidos}
                    disabled={guardando}
                    error={errores.apellidos}
                    onChange={(evento) => {
                      setFormulario({
                        ...formulario,
                        apellidos: evento.target.value,
                      });
                      setMensajeExito('');
                    }}
                  />
                </div>

                <div className="clv-edit-two-columns clv-edit-assignment">
                  <div className="clv-edit-select-field">
                    <label htmlFor="editar-rol">
                      Rol del sistema *
                    </label>

                    <select
                      id="editar-rol"
                      value={formulario.codigoRol}
                      disabled={guardando}
                      onChange={(evento) => {
                        cambiarRol(
                          evento.target.value as CodigoRolEdicion,
                        );
                      }}
                    >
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
                  </div>

                  <div className="clv-edit-select-field">
                    <label htmlFor="editar-sucursal">
                      Sucursal asignada *
                    </label>

                    <select
                      id="editar-sucursal"
                      value={formulario.idSucursal}
                      disabled={
                        guardando ||
                        formulario.codigoRol === 'ADMINISTRADOR'
                      }
                      aria-invalid={Boolean(errores.sucursal)}
                      onChange={(evento) => {
                        setFormulario({
                          ...formulario,
                          idSucursal: evento.target.value,
                        });
                        setMensajeExito('');
                      }}
                    >
                      <option value="">
                        Seleccione una sucursal...
                      </option>

                      {(formulario.codigoRol === 'ADMINISTRADOR'
                        ? sucursalesSeleccionables.filter(
                            (sucursal) => sucursal.es_matriz,
                          )
                        : sucursalesSeleccionables
                      ).map((sucursal) => (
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

                    <small>
                      {formulario.codigoRol === 'ADMINISTRADOR'
                        ? 'El administrador pertenece a Casa Matriz.'
                        : 'Determina su contexto de inventario y ventas.'}
                    </small>

                    {errores.sucursal && (
                      <span className="clv-edit-field-error">
                        {errores.sucursal}
                      </span>
                    )}

                    {sucursalActual &&
                      !sucursalActual.activo && (
                        <small className="clv-edit-warning-text">
                          La sucursal actual está inactiva.
                          Para cambiar la asignación,
                          seleccione una sucursal activa.
                        </small>
                      )}
                  </div>
                </div>
              </div>

              <footer className="clv-edit-card-footer">
                <Link
                  to="/app/usuarios"
                  className="clv-edit-outline-link"
                >
                  Cancelar
                </Link>

                <Button
                  type="submit"
                  leftIcon={<Icono nombre="save" />}
                  isLoading={guardando}
                  loadingLabel="Guardando cambios..."
                  disabled={!hayCambios}
                >
                  Guardar cambios
                </Button>
              </footer>
            </form>
          </section>

          {/* ================================================
              CORREO ELECTRÓNICO
              ================================================ */}

          <section className="clv-edit-card">
            <div className="clv-edit-card-heading">
              <div>
                <h2>Correo electrónico de acceso</h2>
                <p>
                  El cambio de correo requerirá verificar
                  la nueva dirección antes de aplicarse.
                </p>
              </div>
            </div>

            <div className="clv-edit-fields">
              <div className="clv-edit-email-current">
                <Icono nombre="mail" />

                <div>
                  <small>Correo de acceso actual</small>
                  <strong>{usuario.correo}</strong>
                </div>
              </div>

              <div className="clv-edit-info-notice">
                <Icono nombre="info" />
                <p>
                  Solo el administrador podrá solicitar
                  cambios de correo. El correo actual
                  permanecerá vigente hasta que el
                  trabajador verifique la nueva dirección.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                disabled
                leftIcon={<Icono nombre="forward_to_inbox" />}
                title="Pendiente de implementar el proceso de verificación"
              >
                Solicitar cambio de correo
              </Button>

              <small className="clv-edit-feature-note">
                Esta operación se conectará por separado
                a un flujo de verificación de correo.
              </small>
            </div>
          </section>
        </div>

        {/* ==================================================
            PANELES LATERALES DE STITCH
            ================================================== */}

        <aside className="clv-edit-aside">
          <section className="clv-edit-card clv-edit-side-card">
            <h3>
              <Icono nombre="key" />
              Gestionar contraseña
            </h3>

            <p>
              El administrador no visualiza ni establece
              contraseñas. El trabajador podrá restablecer
              su propia clave mediante un enlace seguro.
            </p>

            <Button
              type="button"
              variant="outline"
              fullWidth
              disabled
              leftIcon={<Icono nombre="forward_to_inbox" />}
              title="Pendiente de implementar el restablecimiento por correo"
            >
              Enviar enlace de contraseña
            </Button>

            <small className="clv-edit-feature-note">
              La recuperación de contraseña se implementará
              como una operación independiente.
            </small>
          </section>

          <section className="clv-edit-card clv-edit-side-card">
            <h3>
              <Icono nombre="manage_accounts" />
              Estado de la cuenta
            </h3>

            <span
              className={`clv-edit-status clv-edit-status--${usuario.estado.toLowerCase()}`}
            >
              {usuario.estado === 'ACTIVO'
                ? 'Activo'
                : usuario.estado === 'INACTIVO'
                  ? 'Inactivo'
                  : 'Pendiente de activación'}
            </span>

            <div className="clv-edit-security-notice">
              <Icono nombre="gpp_maybe" />
              <p>
                No se permite desactivar ni cambiar
                de rol al último administrador activo.
                Las cuentas no se eliminan físicamente.
              </p>
            </div>

            <p className="clv-edit-feature-note">
              La desactivación y reactivación se integrarán
              con la función de cambio de estado existente.
            </p>
          </section>
        </aside>
      </div>

      {/* ==================================================
          CONFIRMACIÓN DE CAMBIO DE ASIGNACIÓN
          ================================================== */}

      {confirmacionAbierta && (
        <div
          className="clv-edit-modal-overlay"
          role="presentation"
        >
          <div
            className="clv-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clv-edit-confirm-title"
            aria-describedby="clv-edit-confirm-description"
          >
            <h2 id="clv-edit-confirm-title">
              Confirmar cambio de asignación
            </h2>

            <p id="clv-edit-confirm-description">
              Está modificando el rol o la sucursal de{' '}
              <strong>{nombreCompleto(usuario)}</strong>.
              Esto cambiará los permisos o el contexto de
              trabajo asignados al usuario.
            </p>

            <div className="clv-edit-confirm-details">
              <div>
                <span>Nuevo rol</span>
                <strong>
                  {NOMBRE_ROL[formulario.codigoRol]}
                </strong>
              </div>

              <div>
                <span>Nueva sucursal</span>
                <strong>
                  {sucursales.find(
                    (sucursal) =>
                      sucursal.id_sucursal ===
                      Number(formulario.idSucursal),
                  )?.nombre ?? 'No disponible'}
                </strong>
              </div>
            </div>

            <footer>
              <Button
                variant="outline"
                disabled={guardando}
                onClick={() => {
                  setConfirmacionAbierta(false);
                }}
              >
                Cancelar
              </Button>

              <Button
                leftIcon={<Icono nombre="check" />}
                isLoading={guardando}
                loadingLabel="Guardando..."
                onClick={() => {
                  void guardarCambios();
                }}
              >
                Confirmar cambios
              </Button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
