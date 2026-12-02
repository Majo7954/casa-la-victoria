
import { ApiError } from '../../../services/auth.service';

// ============================================================
// CONFIGURACIÓN
// ============================================================

const API_URL =
  import.meta.env.VITE_API_URL ??
  'http://localhost:3000';

// ============================================================
// TIPOS DE DATOS
// ============================================================

export type CodigoRol =
  | 'ADMINISTRADOR'
  | 'ENCARGADO'
  | 'VENDEDOR';

export interface SucursalOpcion {
  id_sucursal: number;
  nombre: string;
  activo: boolean;
  es_matriz: boolean;
}

export interface CrearUsuarioDatos {
  nombres: string;
  apellidos: string;
  correo: string;
  codigo_rol: CodigoRol;
  id_sucursal: number;
}

export interface RespuestaRegistro {
  mensaje: string;
  usuario: {
    id_usuario: string;
    correo: string;
    nombres: string;
    apellidos: string;
    rol: CodigoRol;
    sucursal: string;
    estado: 'PENDIENTE_ACTIVACION';
  };
}

// ============================================================
// MANEJO DE RESPUESTAS
// ============================================================

async function leerRespuesta<T>(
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
// CONSULTAR SUCURSALES PARA EL FORMULARIO
// ============================================================

export async function consultarSucursalesRegistro(
  accessToken: string,
  signal?: AbortSignal,
): Promise<SucursalOpcion[]> {
  const respuesta = await fetch(
    `${API_URL}/usuarios/opciones/sucursales`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal,
    },
  );

  const contenido = await leerRespuesta<
    { sucursales: SucursalOpcion[] } | SucursalOpcion[]
  >(respuesta);

  // Compatible con ambas estructuras de respuesta.
  const sucursales = Array.isArray(contenido)
    ? contenido
    : contenido.sucursales;

  if (!Array.isArray(sucursales)) {
    throw new Error(
      'El servidor devolvió un formato de sucursales inválido.',
    );
  }

  return sucursales;
}

// ============================================================
// REGISTRAR USUARIO
// ============================================================

export async function registrarUsuario(
  accessToken: string,
  datos: CrearUsuarioDatos,
): Promise<RespuestaRegistro> {
  const respuesta = await fetch(
    `${API_URL}/usuarios`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(datos),
    },
  );

  return leerRespuesta<RespuestaRegistro>(respuesta);
}
