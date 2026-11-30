
import { ApiError } from '../../../services/auth.service';

// ============================================================
// 1. CONFIGURACIÓN
// ============================================================

const API_URL =
  import.meta.env.VITE_API_URL ??
  'http://localhost:3000';

// ============================================================
// 2. TIPOS
// ============================================================

export type EstadoUsuario =
  | 'ACTIVO'
  | 'INACTIVO'
  | 'PENDIENTE_ACTIVACION';

export type CodigoRol =
  | 'ADMINISTRADOR'
  | 'ENCARGADO'
  | 'VENDEDOR';

export interface RolListado {
  codigo: CodigoRol;
  nombre: string;
}

export interface SucursalListado {
  id_sucursal: number;
  nombre: string;
}

export interface SucursalFiltro extends SucursalListado {
  activo: boolean;
}

export interface UsuarioListado {
  id_usuario: string;
  nombres: string;
  apellidos: string;
  correo: string | null;
  activo: boolean;
  fecha_activacion: string | null;
  fecha_creacion: string;
  rol: RolListado | RolListado[] | null;
  sucursal:
    | SucursalListado
    | SucursalListado[]
    | null;
  estado: EstadoUsuario;
}

export interface PaginacionUsuarios {
  pagina: number;
  limite: number;
  total: number;
  total_paginas: number;
}

export interface RespuestaUsuarios {
  usuarios: UsuarioListado[];
  paginacion: PaginacionUsuarios;
}

export interface RespuestaSucursales {
  sucursales: SucursalFiltro[];
}

export interface ConsultarUsuariosParams {
  pagina?: number;
  limite?: number;
  busqueda?: string;
  codigo_rol?: CodigoRol;
  id_sucursal?: number;
  estado?: EstadoUsuario;
}

// ============================================================
// 3. NORMALIZAR UNA RELACIÓN DE SUPABASE
// ============================================================

export function relacionUnica<T>(
  valor: T | T[] | null | undefined,
): T | null {
  if (!valor) {
    return null;
  }

  if (Array.isArray(valor)) {
    return valor.length === 1 ? valor[0] : null;
  }

  return valor;
}

// ============================================================
// 4. PROCESAR RESPUESTAS
// ============================================================

async function procesarRespuesta<T>(
  respuesta: Response,
): Promise<T> {
  let contenido: unknown;

  try {
    contenido = await respuesta.json();
  } catch {
    throw new ApiError(
      'El servidor devolvió una respuesta inválida.',
      respuesta.status,
    );
  }

  if (!respuesta.ok) {
    let mensaje = 'No se pudo completar la solicitud.';

    if (
      typeof contenido === 'object' &&
      contenido !== null &&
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
// 5. LISTAR USUARIOS CON FILTROS REALES
// ============================================================

export async function listarUsuarios(
  accessToken: string,
  filtros: ConsultarUsuariosParams = {},
  signal?: AbortSignal,
): Promise<RespuestaUsuarios> {
  const parametros = new URLSearchParams();

  parametros.set(
    'pagina',
    String(filtros.pagina ?? 1),
  );

  parametros.set(
    'limite',
    String(filtros.limite ?? 10),
  );

  if (filtros.busqueda?.trim()) {
    parametros.set(
      'busqueda',
      filtros.busqueda.trim(),
    );
  }

  if (filtros.codigo_rol) {
    parametros.set(
      'codigo_rol',
      filtros.codigo_rol,
    );
  }

  if (filtros.id_sucursal !== undefined) {
    parametros.set(
      'id_sucursal',
      String(filtros.id_sucursal),
    );
  }

  if (filtros.estado) {
    parametros.set(
      'estado',
      filtros.estado,
    );
  }

  const respuesta = await fetch(
    `${API_URL}/usuarios?${parametros.toString()}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal,
    },
  );

  return procesarRespuesta<RespuestaUsuarios>(
    respuesta,
  );
}

// ============================================================
// 6. OBTENER SUCURSALES DESDE POSTGRESQL
// ============================================================

export async function listarSucursalesParaFiltro(
  accessToken: string,
  signal?: AbortSignal,
): Promise<RespuestaSucursales> {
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

  return procesarRespuesta<RespuestaSucursales>(
    respuesta,
  );
}
