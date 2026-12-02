import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';
import { solicitarRecuperacion } from '../services/recuperacion.service';
import '../../../App.css';
import './RecuperacionPage.css';

export function RecuperarContrasenaPage() {
  const [correo, setCorreo] = useState('');
  const [cargando, setCargando] = useState(false);
  const [exito, setExito] = useState('');
  const [error, setError] = useState('');

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError('');
    setExito('');
    const normalizado = correo.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado)) {
      setError('Introduzca un correo electrónico válido.');
      return;
    }
    setCargando(true);
    try {
      const resultado = await solicitarRecuperacion(normalizado);
      setExito(resultado.mensaje);
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error
        ? errorDesconocido.message : 'No fue posible procesar la solicitud.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="auth-layout">
      <aside className="auth-brand-panel">
        <div className="auth-brand-header">
          <img src="/logo-casa-la-victoria.png" alt="Logotipo de Casa La Victoria" className="auth-logo" />
          <div>
            <p className="auth-brand-name">Casa La Victoria</p>
            <p className="auth-brand-subtitle">Comercialización textil · Bolivia</p>
          </div>
        </div>
        <div className="auth-brand-content">
          <span className="auth-corporate-badge">Recuperación de acceso</span>
          <h1>Recupere el acceso a su cuenta</h1>
          <p>Le enviaremos las instrucciones de recuperación a su dirección de correo electrónico.</p>
        </div>
        <footer className="auth-brand-footer"><span>Casa Matriz y Sucursales</span><span>Uso interno autorizado</span></footer>
      </aside>
      <main className="auth-main">
        <section className="auth-card clv-recover-card">
          <header className="auth-card-header">
            <h2>¿Olvidó su contraseña?</h2>
            <p>Introduzca el correo con el que accede al sistema.</p>
          </header>
          {error && <div role="alert" className="clv-recover-alert clv-recover-error">{error}</div>}
          {exito && <div role="status" className="clv-recover-alert clv-recover-success">{exito}</div>}
          <form className="auth-form" onSubmit={enviar} noValidate>
            <InputField
              id="correo-recuperacion"
              label="Correo electrónico"
              name="correo"
              type="email"
              autoComplete="email"
              placeholder="usuario@casalavictoria.bo"
              value={correo}
              disabled={cargando || Boolean(exito)}
              required
              onChange={(evento) => setCorreo(evento.target.value)}
            />
            <Button type="submit" variant="primary" fullWidth isLoading={cargando} loadingLabel="Solicitando..." disabled={Boolean(exito)}>
              Enviar instrucciones
            </Button>
          </form>
          <div className="clv-recover-links"><Link to="/login">Volver al inicio de sesión</Link></div>
        </section>
      </main>
    </div>
  );
}
