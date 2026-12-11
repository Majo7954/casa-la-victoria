import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PasswordField } from '../../../components/ui/PasswordField/PasswordField';
import { Button } from '../../../components/ui/Button/Button';
import { restablecerContrasena } from '../services/recuperacion.service';
import './ActivarCuentaPage.css';
import './RecuperacionPage.css';

function leerEnlace() {
  const params = new URLSearchParams(window.location.search);
  return {
    hash: params.get('token_hash') ?? '',
    valido: params.get('type') === 'recovery' && Boolean(params.get('token_hash')),
  };
}

export function RestablecerContrasenaPage() {
  const [enlace] = useState(leerEnlace);
  const [contrasena, setContrasena] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [cargando, setCargando] = useState(false);
  const [exito, setExito] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError('');
    if (!enlace.valido) {
      setError('El enlace es inválido o está incompleto.');
      return;
    }
    if (contrasena.length < 8 || contrasena.length > 72) {
      setError('La contraseña debe tener entre 8 y 72 caracteres.');
      return;
    }
    if (contrasena !== confirmacion) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setCargando(true);
    try {
      await restablecerContrasena(enlace.hash, contrasena);
      setContrasena('');
      setConfirmacion('');
      setExito(true);
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error
        ? errorDesconocido.message : 'No se pudo actualizar la contraseña.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="clv-activate-layout">
      <aside className="clv-activate-institutional">
        <div className="clv-activate-brand">
          <img src="/logo-casa-la-victoria.png" alt="Logotipo de Casa La Victoria" className="clv-activate-logo" />
          <div className="clv-activate-brand-text">
            <strong>Casa La Victoria</strong><span>Comercialización textil · Bolivia</span>
          </div>
        </div>
        <div className="clv-activate-institutional-main">
          <span className="clv-activate-label">Recuperación segura</span>
          <h1>Establezca una nueva contraseña</h1>
          <p>Esta operación solo modifica su contraseña de acceso.</p>
        </div>
        <div className="clv-activate-institutional-footer">
          <span>Casa Matriz y Sucursales</span><span>Uso interno autorizado</span>
        </div>
      </aside>
      <main className="clv-activate-main">
        <section className="clv-activate-card clv-recover-card">
          {!enlace.valido ? (
            <div className="clv-recover-state">
              <h2>Enlace de recuperación inválido</h2>
              <p>Solicite uno nuevo desde la pantalla de inicio de sesión.</p>
              <Link to="/recuperar-contrasena">Solicitar otro enlace</Link>
            </div>
          ) : exito ? (
            <div className="clv-recover-state" role="status">
              <h2>Contraseña actualizada</h2>
              <p>Ya puede iniciar sesión con su nueva contraseña.</p>
              <Link to="/login" className="clv-recover-primary-link">Iniciar sesión</Link>
            </div>
          ) : (
            <div className="clv-activate-form-view">
              <header className="clv-activate-card-heading">
                <h2>Restablecer contraseña</h2>
                <p>Escriba y confirme su nueva contraseña (8 a 72 caracteres).</p>
              </header>
              {error && <div role="alert" className="clv-recover-alert clv-recover-error">{error}</div>}
              <form className="clv-activate-form" onSubmit={enviar} noValidate>
                <PasswordField
                  id="recuperacion-nueva"
                  name="contrasena"
                  label="Nueva contraseña"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  disabled={cargando}
                  value={contrasena}
                  onChange={(evento) => setContrasena(evento.target.value)}
                />
                <PasswordField
                  id="recuperacion-confirmar"
                  name="confirmacion"
                  label="Confirmar nueva contraseña"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  disabled={cargando}
                  value={confirmacion}
                  onChange={(evento) => setConfirmacion(evento.target.value)}
                />
                <Button type="submit" variant="primary" fullWidth isLoading={cargando} loadingLabel="Guardando...">
                  Guardar nueva contraseña
                </Button>
              </form>
              <div className="clv-recover-links"><Link to="/login">Volver al inicio de sesión</Link></div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
