
import { ApiError } from '../../../services/auth.service';

const API_URL =
  import.meta.env.VITE_API_URL ??
  'http://localhost:3000';

export type CodigoRolEdicion =
  | 'ADMINISTRADOR'
  | 'ENCARGADO'
  | 'VENDEDOR';

export type EstadoUsuarioEdicion =
  | 'ACTIVO'
  | 'INACTIVO'
  | 'PENDIENTE_ACTIVACION';

export interface UsuarioEdicion {
  id_usuario: string;
  nombres: string;
  apellidos: string;
  correo: string;
  rol: {
    codigo: CodigoRolEdicion;
    nombre: string;
  };
  sucursal: {
    id_sucursal: number;
    nombre: string;
  };
  estado: EstadoUsuarioEdicion;
}

export interface SucursalEdicion {
  id_sucursal: number;
  nombre: string;
  activo: boolean;
  es_matriz: boolean;
}

export interface ActualizarUsuarioDatos {
  nombres?: string;
  apellidos?: string;
  codigo_rol?: CodigoRolEdicion;
  id_sucursal?: number;
}

export interface RespuestaActualizacion {
  mensaje: string;
  usuario: {
    id_usuario: string;
    estado: EstadoUsuarioEdicion;
  };
}

async function procesarRespuesta<T>(
  respuesta: Response,
): Promise<T> {
  const contenido: unknown =
    await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    let mensaje = 'No se pudo completar la solicitud.';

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

    throw new ApiError(mensaje, respuesta.status);
  }

  return contenido as T;
}

// ============================================================
// CONSULTAR USUARIO
// ============================================================

export async function obtenerUsuarioEdicion(
  accessToken: string,
  idUsuario: string,
  signal?: AbortSignal,
): Promise<UsuarioEdicion> {
  const respuesta = await fetch(
    `${API_URL}/usuarios/${encodeURIComponent(idUsuario)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal,
    },
  );

  const contenido = await procesarRespuesta<{
    usuario: UsuarioEdicion;
  }>(respuesta);

  return contenido.usuario;
}

// ============================================================
// CONSULTAR SUCURSALES
// ============================================================

export async function obtenerSucursalesEdicion(
  accessToken: string,
  signal?: AbortSignal,
): Promise<SucursalEdicion[]> {
  const respuesta = await fetch(
    `${API_URL}/usuarios/opciones/sucursales`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal,
    },
  );

  const contenido = await procesarRespuesta<{
    sucursales: SucursalEdicion[];
  }>(respuesta);

  return contenido.sucursales;
}

// ============================================================
// GUARDAR MODIFICACIONES
// ============================================================

export async function actualizarUsuario(
  accessToken: string,
  idUsuario: string,
  datos: ActualizarUsuarioDatos,
): Promise<RespuestaActualizacion> {
  const respuesta = await fetch(
    `${API_URL}/usuarios/${encodeURIComponent(idUsuario)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(datos),
    },
  );

  return procesarRespuesta<RespuestaActualizacion>(
    respuesta,
  );
}

// ============================================================
// CAMBIAR ESTADO DE CUENTA
// ============================================================

export async function cambiarEstadoUsuarioEdicion(
  accessToken: string,
  idUsuario: string,
  activo: boolean,
): Promise<{ mensaje: string }> {
  const respuesta = await fetch(
    `${API_URL}/usuarios/${encodeURIComponent(idUsuario)}/estado`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ activo }),
    },
  );

  return procesarRespuesta<{ mensaje: string }>(respuesta);
}

// ============================================================
// CAMBIAR CORREO DE ACCESO
// ============================================================

export async function cambiarCorreoUsuarioEdicion(
  accessToken: string,
  idUsuario: string,
  correo: string,
): Promise<{ mensaje: string; usuario: { id_usuario: string; correo: string } }> {
  const respuesta = await fetch(
    `${API_URL}/usuarios/${encodeURIComponent(idUsuario)}/correo`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ correo }),
    },
  );

  return procesarRespuesta(respuesta);
}

// RECUPERACIÓN INICIADA POR ADMINISTRADOR
export async function enviarRecuperacionUsuario(
  accessToken: string,
  idUsuario: string,
): Promise<{ mensaje: string }> {
  const respuesta = await fetch(
    `${API_URL}/usuarios/${encodeURIComponent(idUsuario)}/enviar-recuperacion`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  return procesarRespuesta<{ mensaje: string }>(respuesta);
}
