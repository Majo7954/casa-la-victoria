import { solicitarApi } from '../../../services/api-client';
import type {
  ActualizarSucursalDatos,
  ConsultarSucursalesParams,
  CrearSucursalDatos,
  RespuestaOperacionSucursal,
  RespuestaSucursal,
  RespuestaSucursales,
  Sucursal,
} from '../types/sucursal.types';

export function listarSucursales(
  accessToken: string,
  filtros: ConsultarSucursalesParams = {},
  signal?: AbortSignal,
): Promise<RespuestaSucursales> {
  const parametros = new URLSearchParams({
    pagina: String(filtros.pagina ?? 1),
    limite: String(filtros.limite ?? 10),
  });
  if (filtros.busqueda?.trim()) parametros.set('busqueda', filtros.busqueda.trim());
  if (filtros.estado) parametros.set('estado', filtros.estado);

  return solicitarApi<RespuestaSucursales>(`/sucursales?${parametros.toString()}`, accessToken, { signal });
}

export async function obtenerSucursal(
  accessToken: string,
  idSucursal: number,
  signal?: AbortSignal,
): Promise<Sucursal> {
  const respuesta = await solicitarApi<RespuestaSucursal>(`/sucursales/${idSucursal}`, accessToken, { signal });
  return respuesta.sucursal;
}

export function registrarSucursal(
  accessToken: string,
  datos: CrearSucursalDatos,
): Promise<RespuestaOperacionSucursal> {
  return solicitarApi<RespuestaOperacionSucursal>('/sucursales', accessToken, { method: 'POST', body: datos });
}

export function actualizarSucursal(
  accessToken: string,
  idSucursal: number,
  datos: ActualizarSucursalDatos,
): Promise<RespuestaOperacionSucursal> {
  return solicitarApi<RespuestaOperacionSucursal>(`/sucursales/${idSucursal}`, accessToken, { method: 'PATCH', body: datos });
}

export function cambiarEstadoSucursal(
  accessToken: string,
  idSucursal: number,
  activo: boolean,
): Promise<RespuestaOperacionSucursal> {
  return solicitarApi<RespuestaOperacionSucursal>(`/sucursales/${idSucursal}/estado`, accessToken, { method: 'PATCH', body: { activo } });
}
