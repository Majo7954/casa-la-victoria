import { ApiError } from './auth.service';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

interface OpcionesSolicitud {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

// Cliente para endpoints autenticados que devuelven JSON.
export async function solicitarApi<T>(
  ruta: string,
  accessToken: string,
  opciones: OpcionesSolicitud = {},
): Promise<T> {
  const headers = new Headers({ Accept: 'application/json', Authorization: `Bearer ${accessToken}` });
  if (opciones.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const respuesta = await fetch(`${API_URL}${ruta}`, {
    method: opciones.method ?? 'GET',
    headers,
    body: opciones.body === undefined ? undefined : JSON.stringify(opciones.body),
    signal: opciones.signal,
  });

  const contenido: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    let mensaje = respuesta.status === 401
      ? 'Su sesión no está autorizada. Vuelva a iniciar sesión.'
      : respuesta.status === 403
        ? 'No tiene permisos para realizar esta operación.'
        : 'No se pudo completar la solicitud.';

    if (typeof contenido === 'object' && contenido !== null && 'message' in contenido) {
      const detalle = contenido.message;
      if (typeof detalle === 'string' && detalle.trim()) {
        mensaje = detalle;
      } else if (Array.isArray(detalle)) {
        const mensajes = detalle.filter((valor): valor is string => typeof valor === 'string');
        if (mensajes.length) mensaje = mensajes.join('. ');
      }
    }
    throw new ApiError(mensaje, respuesta.status);
  }

  if (contenido === null) {
    throw new ApiError('El servidor devolvió una respuesta inválida.', respuesta.status);
  }
  return contenido as T;
}
