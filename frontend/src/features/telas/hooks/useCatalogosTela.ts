import { useEffect, useState } from 'react';
import { listarSucursales } from '../../sucursales/services/sucursales.service';
import { listarTiposTela } from '../services/tipos-tela.service';
import type { SucursalAsociada, TipoTela } from '../types/tela.types';

async function obtenerSucursales(token: string, signal: AbortSignal) {
  const sucursales: SucursalAsociada[] = [];
  for (let pagina = 1; !signal.aborted; pagina++) {
    const r = await listarSucursales(token, { pagina, limite: 100 }, signal);
    sucursales.push(...r.sucursales);
    if (pagina >= r.paginacion.totalPaginas) break;
  }
  return sucursales;
}

type Resultado = { intento: number; tipos: TipoTela[]; sucursales: SucursalAsociada[]; error: string };

export function useCatalogosTela(token: string, habilitado: boolean) {
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  useEffect(() => {
    if (!habilitado || !token) return;
    const control = new AbortController();
    void Promise.all([listarTiposTela(token, control.signal), obtenerSucursales(token, control.signal)])
      .then(([tipos, sucursales]) => {
        if (!control.signal.aborted) setResultado({ intento, tipos, sucursales, error: '' });
      })
      .catch(e => {
        if (!control.signal.aborted) setResultado(anterior => anterior?.intento === intento && !anterior.error ? anterior : { intento, tipos: [], sucursales: [], error: e instanceof Error ? e.message : 'No se pudieron cargar los catálogos.' });
      });
    return () => control.abort();
  }, [token, habilitado, intento]);
  return { datos: resultado?.intento === intento ? resultado : null, reintentar: () => setIntento(n => n + 1) };
}
