import { ApiError } from '../../../services/auth.service';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

async function solicitar<T>(ruta: string, datos: object): Promise<T> {
  const respuesta = await fetch(`${API_URL}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  });
  const contenido: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    let mensaje = 'No se pudo completar la solicitud.';
    if (contenido && typeof contenido === 'object' && 'message' in contenido) {
      const detalle = contenido.message;
      if (typeof detalle === 'string') mensaje = detalle;
      else if (Array.isArray(detalle)) mensaje = detalle.join('. ');
    }
    throw new ApiError(mensaje, respuesta.status);
  }
  return contenido as T;
}

export function solicitarRecuperacion(correo: string) {
  return solicitar<{ mensaje: string }>('/auth/solicitar-recuperacion', { correo });
}

export function restablecerContrasena(token_hash: string, contrasena: string) {
  return solicitar<{ mensaje: string }>('/auth/restablecer-contrasena', {
    token_hash,
    contrasena,
  });
}
