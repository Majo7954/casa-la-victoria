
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
  cambiarEstadoUsuarioEdicion,
  cambiarCorreoUsuarioEdicion,
  enviarRecuperacionUsuario,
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

  // Operaciones administrativas independientes.
  const [correoNuevo, setCorreoNuevo] = useState('');
  const [editandoCorreo, setEditandoCorreo] = useState(false);
  const [confirmarCorreo, setConfirmarCorreo] = useState(false);
  const [guardandoCorreo, setGuardandoCorreo] = useState(false);
  const [errorCorreo, setErrorCorreo] = useState('');
  const [exitoCorreo, setExitoCorreo] = useState('');

  const [confirmarEstado, setConfirmarEstado] = useState(false);
  const [guardandoEstado, setGuardandoEstado] = useState(false);
  const [errorRecuperacion, setErrorRecuperacion] = useState('');
  const [exitoRecuperacion, setExitoRecuperacion] = useState('');
  const [enviandoRecuperacion, setEnviandoRecuperacion] = useState(false);
  const [confirmarRecuperacion, setConfirmarRecuperacion] = useState(false);

  const [errorEstado, setErrorEstado] = useState('');
  const [exitoEstado, setExitoEstado] = useState('');


  // ==========================================================
  // CARGAR USUARIO Y SUCURSALES
  // ==========================================================

  useEffect(() => {
    if (!id || !accessToken) {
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
  // CAMBIAR CORREO DE ACCESO
  // ==========================================================

  function solicitarCambioCorreo() {
    if (!usuario || !correoNuevo.trim()) {
      setErrorCorreo('Ingrese el nuevo correo electrónico.');
      return;
    }

    const correo = correoNuevo.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      setErrorCorreo('Ingrese una dirección de correo válida.');
      return;
    }
    if (correo === usuario.correo.toLowerCase()) {
      setErrorCorreo('El correo nuevo debe ser diferente al actual.');
      return;
    }

    setErrorCorreo('');
    setExitoCorreo('');
    setConfirmarCorreo(true);
  }

  async function confirmarCambioCorreo() {
    if (!id || !accessToken || !usuario || guardandoCorreo) return;
    setGuardandoCorreo(true);
    setErrorCorreo('');
    setExitoCorreo('');

    try {
      await cambiarCorreoUsuarioEdicion(
        accessToken,
        id,
        correoNuevo.trim().toLowerCase(),
      );
      const actualizado = await obtenerUsuarioEdicion(accessToken, id);
      setUsuario(actualizado);
      setCorreoNuevo('');
      setEditandoCorreo(false);
      setExitoCorreo('El correo de acceso fue actualizado correctamente.');
    } catch (errorDesconocido) {
      setErrorCorreo(
        errorDesconocido instanceof Error
          ? errorDesconocido.message
          : 'No fue posible cambiar el correo.',
      );
    } finally {
      setConfirmarCorreo(false);
      setGuardandoCorreo(false);
    }
  }

  // ==========================================================
  // DESACTIVAR Y REACTIVAR CUENTA
  // ==========================================================

  async function confirmarCambioEstado() {
    if (!id || !accessToken || !usuario || guardandoEstado) return;
    if (usuario.estado === 'PENDIENTE_ACTIVACION') return;

    const nuevoActivo = usuario.estado === 'INACTIVO';
    setGuardandoEstado(true);
    setErrorEstado('');
    setExitoEstado('');

    try {
      await cambiarEstadoUsuarioEdicion(accessToken, id, nuevoActivo);
      const actualizado = await obtenerUsuarioEdicion(accessToken, id);
      setUsuario(actualizado);
      setExitoEstado(
        nuevoActivo
          ? 'La cuenta fue reactivada correctamente.'
          : 'La cuenta fue desactivada correctamente.',
      );
    } catch (errorDesconocido) {
      setErrorEstado(
        errorDesconocido instanceof Error
          ? errorDesconocido.message
          : 'No fue posible cambiar el estado de la cuenta.',
      );
    } finally {
      setConfirmarEstado(false);
      setGuardandoEstado(false);
    }
  }

  // ==========================================================
  // ESTADOS DE CARGA
  // ==========================================================

  if (cargando && id && accessToken) {
    return (
      <div className="clv-edit-loading" role="status">
        <Icono nombre="progress_activity" />
        Cargando información del usuario...
      </div>
    );
  }

  if (!id || !accessToken || errorCarga || !usuario || !formulario) {
    return (
      <section className="clv-edit-card clv-edit-error-page">
        <h2>No se pudo abrir la edición</h2>
        <p>
          {!id || !accessToken
            ? 'No se pudo identificar al usuario.'
            : errorCarga || 'Usuario no disponible.'}
        </p>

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
                <p>Solo el administrador puede modificar el correo de acceso.</p>
              </div>
            </div>

            <div className="clv-edit-fields">
              {exitoCorreo && (
                <div className="clv-edit-message clv-edit-message--success" role="status">
                  <Icono nombre="check_circle" />
                  <span>{exitoCorreo}</span>
                </div>
              )}
              {errorCorreo && (
                <div className="clv-edit-message clv-edit-message--error" role="alert">
                  <Icono nombre="error" />
                  <span>{errorCorreo}</span>
                </div>
              )}

              <div className="clv-edit-email-current">
                <Icono nombre="mail" />
                <div>
                  <small>Correo de acceso actual</small>
                  <strong>{usuario.correo}</strong>
                </div>
              </div>

              {editandoCorreo ? (
                <div className="clv-edit-email-form">
                  <label htmlFor="clv-correo-nuevo">Nuevo correo electrónico *</label>
                  <input
                    id="clv-correo-nuevo"
                    type="email"
                    autoComplete="off"
                    maxLength={254}
                    placeholder="nuevo.correo@ejemplo.com"
                    value={correoNuevo}
                    disabled={guardandoCorreo}
                    onChange={(evento) => {
                      setCorreoNuevo(evento.target.value);
                      setErrorCorreo('');
                    }}
                  />
                  <div className="clv-edit-email-actions">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={guardandoCorreo}
                      onClick={() => {
                        setEditandoCorreo(false);
                        setCorreoNuevo('');
                        setErrorCorreo('');
                      }}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      disabled={guardandoCorreo}
                      leftIcon={<Icono nombre="mail" />}
                      onClick={solicitarCambioCorreo}
                    >
                      Cambiar correo
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={guardandoCorreo || usuario.estado === 'PENDIENTE_ACTIVACION'}
                  leftIcon={<Icono nombre="edit" />}
                  onClick={() => {
                    setEditandoCorreo(true);
                    setExitoCorreo('');
                  }}
                >
                  Cambiar correo electrónico
                </Button>
              )}

              <div className="clv-edit-info-notice">
                <Icono nombre="info" />
                <p>
                  El correo se actualizará directamente después de su confirmación
                  como administrador. No se enviará un enlace de verificación.
                  Revise con cuidado la dirección: una equivocación puede impedir
                  que el trabajador acceda a su cuenta.
                </p>
              </div>
              {usuario.estado === 'PENDIENTE_ACTIVACION' && (
                <small className="clv-edit-feature-note">
                  Primero debe completarse la activación inicial del trabajador.
                </small>
              )}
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

            {errorRecuperacion && (
              <div role="alert" className="clv-edit-message clv-edit-message--error">
                {errorRecuperacion}
              </div>
            )}
            {exitoRecuperacion && (
              <div role="status" className="clv-edit-message clv-edit-message--success">
                {exitoRecuperacion}
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              fullWidth
              disabled={enviandoRecuperacion || usuario.estado !== 'ACTIVO'}
              leftIcon={<Icono nombre="forward_to_inbox" />}
              onClick={() => setConfirmarRecuperacion(true)}
            >
              Enviar enlace de contraseña
            </Button>
            {usuario.estado !== 'ACTIVO' && (
              <small className="clv-edit-feature-note">
                Solo se puede enviar a cuentas activas.
              </small>
            )}
          </section>

          <section className="clv-edit-card clv-edit-side-card">
            <h3>
              <Icono nombre="manage_accounts" />
              Estado de la cuenta
            </h3>

            <span className={`clv-edit-status clv-edit-status--${usuario.estado.toLowerCase()}`}>
              {usuario.estado === 'ACTIVO'
                ? 'Activo'
                : usuario.estado === 'INACTIVO'
                  ? 'Inactivo'
                  : 'Pendiente de activación'}
            </span>

            {exitoEstado && (
              <div className="clv-edit-message clv-edit-message--success" role="status">
                <Icono nombre="check_circle" />
                <span>{exitoEstado}</span>
              </div>
            )}
            {errorEstado && (
              <div className="clv-edit-message clv-edit-message--error" role="alert">
                <Icono nombre="error" />
                <span>{errorEstado}</span>
              </div>
            )}

            <div className="clv-edit-security-notice">
              <Icono nombre="gpp_maybe" />
              <p>
                No se puede desactivar al último administrador activo.
                Las cuentas se inactivan sin eliminar su historial.
              </p>
            </div>

            {usuario.estado === 'PENDIENTE_ACTIVACION' ? (
              <p className="clv-edit-feature-note">
                La cuenta aún requiere completar la invitación de activación.
                No puede reactivarse desde este panel.
              </p>
            ) : (
              <button
                type="button"
                className={usuario.estado === 'ACTIVO'
                  ? 'clv-edit-state-button clv-edit-state-button--deactivate'
                  : 'clv-edit-state-button clv-edit-state-button--activate'}
                disabled={guardandoEstado}
                onClick={() => {
                  setErrorEstado('');
                  setExitoEstado('');
                  setConfirmarEstado(true);
                }}
              >
                <Icono nombre={usuario.estado === 'ACTIVO' ? 'person_off' : 'person_check'} />
                {usuario.estado === 'ACTIVO' ? 'Desactivar cuenta' : 'Reactivar cuenta'}
              </button>
            )}
          </section>
        </aside>
      </div>

      {confirmarRecuperacion && (
        <div className="clv-edit-modal-overlay">
          <div
            className="clv-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clv-recuperacion-titulo"
          >
            <h2 id="clv-recuperacion-titulo">Enviar recuperación de contraseña</h2>
            <p>
              ¿Enviar un enlace de recuperación a <strong>{usuario.correo}</strong>?
              El trabajador establecerá su propia contraseña. Usted no tendrá acceso a ella.
            </p>
            <footer>
              <Button
                type="button"
                variant="outline"
                disabled={enviandoRecuperacion}
                onClick={() => setConfirmarRecuperacion(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                isLoading={enviandoRecuperacion}
                loadingLabel="Enviando..."
                onClick={async () => {
                  if (!accessToken || !id || enviandoRecuperacion) return;
                  setEnviandoRecuperacion(true);
                  setErrorRecuperacion('');
                  setExitoRecuperacion('');
                  try {
                    const resultado = await enviarRecuperacionUsuario(accessToken, id);
                    setExitoRecuperacion(resultado.mensaje);
                    setConfirmarRecuperacion(false);
                  } catch (errorDesconocido) {
                    setErrorRecuperacion(errorDesconocido instanceof Error
                      ? errorDesconocido.message
                      : 'No se pudo enviar el enlace.');
                    setConfirmarRecuperacion(false);
                  } finally {
                    setEnviandoRecuperacion(false);
                  }
                }}
              >
                Confirmar envío
              </Button>
            </footer>
          </div>
        </div>
      )}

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

      {confirmarCorreo && (
        <div className="clv-edit-modal-overlay">
          <div className="clv-edit-modal" role="dialog" aria-modal="true"
            aria-labelledby="clv-confirmar-correo-title">
            <h2 id="clv-confirmar-correo-title">Confirmar cambio de correo</h2>
            <p>
              El nuevo correo quedará habilitado inmediatamente, sin verificación.
              Compruebe ambas direcciones antes de continuar.
            </p>
            <div className="clv-edit-confirm-details">
              <div><span>Correo actual</span><strong>{usuario.correo}</strong></div>
              <div><span>Nuevo correo</span><strong>{correoNuevo.trim().toLowerCase()}</strong></div>
            </div>
            <footer>
              <Button type="button" variant="outline" disabled={guardandoCorreo}
                onClick={() => setConfirmarCorreo(false)}>Cancelar</Button>
              <Button type="button" isLoading={guardandoCorreo}
                loadingLabel="Actualizando..." onClick={() => void confirmarCambioCorreo()}>
                Confirmar cambio
              </Button>
            </footer>
          </div>
        </div>
      )}

      {confirmarEstado && (
        <div className="clv-edit-modal-overlay">
          <div className="clv-edit-modal" role="dialog" aria-modal="true"
            aria-labelledby="clv-confirmar-estado-title">
            <h2 id="clv-confirmar-estado-title">
              {usuario.estado === 'ACTIVO' ? 'Confirmar desactivación' : 'Confirmar reactivación'}
            </h2>
            <p>
              {usuario.estado === 'ACTIVO'
                ? `¿Desea desactivar la cuenta de ${nombreCompleto(usuario)}? Perderá acceso al sistema y conservará su historial.`
                : `¿Desea reactivar la cuenta de ${nombreCompleto(usuario)}? Recuperará el acceso según su rol.`}
            </p>
            <footer>
              <Button type="button" variant="outline" disabled={guardandoEstado}
                onClick={() => setConfirmarEstado(false)}>Cancelar</Button>
              <Button type="button" isLoading={guardandoEstado}
                loadingLabel="Aplicando..." onClick={() => void confirmarCambioEstado()}>
                {usuario.estado === 'ACTIVO' ? 'Desactivar cuenta' : 'Reactivar cuenta'}
              </Button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
