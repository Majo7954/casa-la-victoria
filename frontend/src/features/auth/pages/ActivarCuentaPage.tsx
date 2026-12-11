
import {
  useEffect,
  useState,
} from 'react';

import type {
  FormEvent,
} from 'react';

import { Link } from 'react-router-dom';

import { Button } from '../../../components/ui/Button/Button';

import { PasswordField } from '../../../components/ui/PasswordField/PasswordField';

import {
  activarCuenta,
} from '../services/activacion.service';

import './ActivarCuentaPage.css';

type EstadoPantalla =
  | 'formulario'
  | 'enviando'
  | 'exito';

interface DatosEnlace {
  tokenHash: string;
  valido: boolean;
}

function obtenerDatosEnlace(): DatosEnlace {
  const parametros = new URLSearchParams(
    window.location.search,
  );

  const tipo = parametros.get('type');
  const tokenHash = parametros.get('token_hash') ?? '';

  return {
    tokenHash,
    valido: tipo === 'invite' && tokenHash.length > 0,
  };
}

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

export function ActivarCuentaPage() {
  const [datosEnlace] = useState(obtenerDatosEnlace);

  const [contrasena, setContrasena] = useState('');
  const [confirmacion, setConfirmacion] = useState('');

  const [estado, setEstado] =
    useState<EstadoPantalla>('formulario');

  const [error, setError] = useState('');
  const [errorContrasena, setErrorContrasena] = useState('');
  const [errorConfirmacion, setErrorConfirmacion] =
    useState('');

  // ==========================================================
  // ELIMINAR EL TOKEN DE LA URL VISIBLE
  // ==========================================================

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.hash,
      );
    }
  }, []);

  // ==========================================================
  // VALIDACIÓN Y ENVÍO
  // ==========================================================

  async function enviar(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    setError('');
    setErrorContrasena('');
    setErrorConfirmacion('');

    if (!datosEnlace.valido) {
      setError('El enlace de activación no es válido.');
      return;
    }

    let hayError = false;

    if (
      contrasena.length < 8 ||
      contrasena.length > 72
    ) {
      setErrorContrasena(
        'La contraseña debe tener entre 8 y 72 caracteres.',
      );

      hayError = true;
    }

    if (
      !confirmacion ||
      contrasena !== confirmacion
    ) {
      setErrorConfirmacion(
        'Las contraseñas no coinciden.',
      );

      hayError = true;
    }

    if (hayError) {
      return;
    }

    setEstado('enviando');

    try {
      await activarCuenta({
        token_hash: datosEnlace.tokenHash,
        tipo: 'invite',
        contrasena,
      });

      setContrasena('');
      setConfirmacion('');
      setEstado('exito');
    } catch (errorDesconocido) {
      const mensaje =
        errorDesconocido instanceof Error
          ? errorDesconocido.message
          : 'No se pudo activar la cuenta.';

      setError(mensaje);
      setEstado('formulario');
    }
  }

  // ==========================================================
  // PANEL INSTITUCIONAL: DISEÑO STITCH
  // ==========================================================

  return (
    <div className="clv-activate-layout">
      <aside className="clv-activate-institutional">
        <div className="clv-activate-brand">
          <img
            src="/logo-casa-la-victoria.png"
            alt="Logotipo de Casa La Victoria"
            className="clv-activate-logo"
          />

          <div className="clv-activate-brand-text">
            <strong>Casa La Victoria</strong>

            <span>
              Comercialización textil · Bolivia
            </span>
          </div>
        </div>

        <div className="clv-activate-institutional-main">
          <span className="clv-activate-label">
            <Icono nombre="lock_reset" />
            Nueva contraseña
          </span>

          <h1>Defina su contraseña</h1>

          <p>
            Elija una contraseña segura para proteger
            el acceso a su cuenta.
          </p>
        </div>

        <div className="clv-activate-institutional-footer">
          <span>Casa Matriz y Sucursales</span>
          <span>Uso interno autorizado</span>
        </div>
      </aside>

      <main className="clv-activate-main">
        <section className="clv-activate-card">
          {/* ================================================
              ENLACE INVÁLIDO
              ================================================ */}

          {!datosEnlace.valido ? (
            <div className="clv-activate-state">
              <div className="clv-activate-state-icon clv-activate-state-icon--error">
                <Icono nombre="link_off" />
              </div>

              <div className="clv-activate-state-heading">
                <h2>Enlace inválido</h2>

                <p>
                  El enlace de activación está incompleto
                  o no tiene el formato esperado.
                  Solicite al administrador una nueva
                  invitación.
                </p>
              </div>

              <Link
                to="/login"
                className="clv-activate-outline-link"
              >
                Volver al inicio de sesión
              </Link>
            </div>
          ) : estado === 'exito' ? (
            /* ==============================================
               ACTIVACIÓN EXITOSA
               ============================================== */

            <div
              className="clv-activate-state"
              role="status"
            >
              <div className="clv-activate-state-icon clv-activate-state-icon--success">
                <Icono nombre="check_circle" />
              </div>

              <div className="clv-activate-state-heading">
                <h2>Cuenta activada correctamente</h2>

                <p>
                  Su contraseña se estableció correctamente.
                  Ya puede iniciar sesión en Casa La Victoria.
                </p>
              </div>

              <Link
                to="/login"
                className="clv-activate-primary-link"
              >
                Ir al inicio de sesión
              </Link>
            </div>
          ) : (
            /* ==============================================
               FORMULARIO DE CONTRASEÑA
               ============================================== */

            <div className="clv-activate-form-view">
              <header className="clv-activate-card-heading">
                <h2>Establecer nueva contraseña</h2>

                <p>
                  Ingrese y confirme su contraseña personal
                  para activar su cuenta de Casa La Victoria.
                </p>
              </header>

              {error && (
                <div
                  className="clv-activate-alert"
                  role="alert"
                >
                  <Icono nombre="error_outline" />
                  <span>{error}</span>
                </div>
              )}

              <form
                className="clv-activate-form"
                noValidate
                onSubmit={enviar}
              >
                <PasswordField
                  id="activar-nueva-contrasena"
                  name="contrasena"
                  label="Nueva contraseña"
                  placeholder="Entre 8 y 72 caracteres"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  value={contrasena}
                  disabled={estado === 'enviando'}
                  error={errorContrasena}
                  onChange={(evento) => {
                    setContrasena(evento.target.value);

                    if (errorContrasena) {
                      setErrorContrasena('');
                    }
                  }}
                />

                <PasswordField
                  id="activar-confirmar-contrasena"
                  name="confirmacion"
                  label="Confirmar contraseña"
                  placeholder="Repita la nueva contraseña"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  value={confirmacion}
                  disabled={estado === 'enviando'}
                  error={errorConfirmacion}
                  leftIcon={
                    <Icono nombre="lock" />
                  }
                  onChange={(evento) => {
                    setConfirmacion(evento.target.value);

                    if (errorConfirmacion) {
                      setErrorConfirmacion('');
                    }
                  }}
                />

                <div className="clv-activate-requirements">
                  <strong>Requisitos de seguridad</strong>

                  <p>
                    Entre 8 y 72 caracteres.
                    Se recomienda utilizar una combinación
                    de letras, números y símbolos.
                  </p>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  fullWidth
                  isLoading={estado === 'enviando'}
                  loadingLabel="Activando cuenta..."
                  leftIcon={
                    <Icono nombre="check_circle" />
                  }
                >
                  Guardar nueva contraseña
                </Button>
              </form>

              <footer className="clv-activate-card-footer">
                <Link to="/login">
                  <Icono nombre="arrow_back" />
                  Volver al inicio de sesión
                </Link>
              </footer>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
