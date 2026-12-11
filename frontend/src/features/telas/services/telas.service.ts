import { solicitarApi } from '../../../services/api-client';
import type {
  ActualizarTelaDatos,
  ConsultarTelasParams,
  CrearTelaDatos,
  RespuestaEstadoTela,
  RespuestaOperacionTela,
  RespuestaPrecioTela,
  RespuestaTela,
  RespuestaTelas,
  Tela,
} from '../types/tela.types';

export function listarTelas(
  accessToken: string,
  filtros: ConsultarTelasParams = {},
  signal?: AbortSignal,
): Promise<RespuestaTelas> {
  const parametros = new URLSearchParams({
    pagina: String(filtros.pagina ?? 1),
    limite: String(filtros.limite ?? 10),
  });
  if (filtros.busqueda?.trim()) parametros.set('busqueda', filtros.busqueda.trim());
  if (filtros.id_tipo_tela !== undefined) parametros.set('id_tipo_tela', String(filtros.id_tipo_tela));
  if (filtros.id_sucursal !== undefined) parametros.set('id_sucursal', String(filtros.id_sucursal));
  if (filtros.estado) parametros.set('estado', filtros.estado);

  return solicitarApi<RespuestaTelas>(`/telas?${parametros.toString()}`, accessToken, { signal });
}

export async function obtenerTela(
  accessToken: string,
  idTela: number,
  signal?: AbortSignal,
): Promise<Tela> {
  const respuesta = await solicitarApi<RespuestaTela>(`/telas/${idTela}`, accessToken, { signal });
  return respuesta.tela;
}

export function registrarTela(
  accessToken: string,
  datos: CrearTelaDatos,
): Promise<RespuestaOperacionTela> {
  return solicitarApi<RespuestaOperacionTela>('/telas', accessToken, { method: 'POST', body: datos });
}

export function actualizarTela(
  accessToken: string,
  idTela: number,
  datos: ActualizarTelaDatos,
): Promise<RespuestaOperacionTela> {
  return solicitarApi<RespuestaOperacionTela>(`/telas/${idTela}`, accessToken, { method: 'PATCH', body: datos });
}

export function cambiarEstadoTela(
  accessToken: string,
  idTela: number,
  activo: boolean,
): Promise<RespuestaEstadoTela> {
  return solicitarApi<RespuestaEstadoTela>(`/telas/${idTela}/estado`, accessToken, { method: 'PATCH', body: { activo } });
}

export function actualizarPrecioVenta(
  accessToken: string,
  idTela: number,
  precioVenta: number,
): Promise<RespuestaPrecioTela> {
  return solicitarApi<RespuestaPrecioTela>(`/telas/${idTela}/precio-venta`, accessToken, {
    method: 'PATCH', body: { precio_venta: precioVenta },
  });
}
