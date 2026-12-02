
const API_URL =
  import.meta.env.VITE_API_URL ??
  'http://localhost:3000';

export interface ActivarCuentaDatos {
  token_hash: string;
  tipo: 'invite';
  contrasena: string;
}

export interface ActivarCuentaRespuesta {
  mensaje: string;
  usuario: {
    id_usuario: string;
    nombres: string;
    apellidos: string;
    estado: 'ACTIVO';
  };
}

export async function activarCuenta(
  datos: ActivarCuentaDatos,
): Promise<ActivarCuentaRespuesta> {
  const respuesta = await fetch(
    `${API_URL}/auth/activar-cuenta`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(datos),
    },
  );

  const contenido: unknown =
    await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    let mensaje = 'No se pudo activar la cuenta.';

    if (
      contenido &&
      typeof contenido === 'object' &&
      'message' in contenido
    ) {
      const detalle = contenido.message;

      if (typeof detalle === 'string') {
        mensaje = detalle;
      } else if (Array.isArray(detalle)) {
        mensaje = detalle.join('. ');
      }
    }

    throw new Error(mensaje);
  }

  return contenido as ActivarCuentaRespuesta;
}
