import { solicitarApi } from '../../../services/api-client';
import type {
  CrearTipoTelaDatos,
  RespuestaRegistroTipoTela,
  RespuestaTiposTela,
  TipoTela,
} from '../types/tela.types';

export async function listarTiposTela(
  accessToken: string,
  signal?: AbortSignal,
): Promise<TipoTela[]> {
  const respuesta = await solicitarApi<RespuestaTiposTela>('/tipos-tela', accessToken, { signal });
  return respuesta.tipos_tela;
}

export function registrarTipoTela(
  accessToken: string,
  datos: CrearTipoTelaDatos,
): Promise<RespuestaRegistroTipoTela> {
  return solicitarApi<RespuestaRegistroTipoTela>('/tipos-tela', accessToken, { method: 'POST', body: datos });
}
