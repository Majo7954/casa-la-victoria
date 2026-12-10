import { TelasRepository } from './telas.repository';
import type { SupabaseService } from '../supabase/supabase.service';

 describe('TelasRepository - consulta paginada', () => {
  const data = { telas: [], paginacion: { pagina: 1, limite: 10, total: 0, totalPaginas: 0 } };
  let rpc: jest.Mock;
  let from: jest.Mock;
  let repo: TelasRepository;
  beforeEach(() => {
    rpc = jest.fn().mockResolvedValue({ data, error: null });
    from = jest.fn();
    repo = new TelasRepository({ getClient: () => ({ rpc, from }) } as unknown as SupabaseService);
  });
  it('ejecuta una sola RPC con filtros y alcance separados', async () => {
    await expect(repo.listar({ pagina: 1, limite: 10, busqueda: 'lino', idTipoTela: 11, activo: true, idSucursal: 2, idSucursalFiltro: 2 })).resolves.toEqual({ data, error: null });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('clv_consultar_telas', { p_pagina: 1, p_limite: 10, p_busqueda: 'lino', p_id_tipo_tela: 11, p_activo: true, p_id_sucursal: 2, p_id_sucursal_autorizada: 2 });
    expect(from).not.toHaveBeenCalled();
  });
  it('envía null para filtros ausentes y conserva false', async () => {
    await repo.listar({ pagina: 2, limite: 5, activo: false });
    expect(rpc).toHaveBeenCalledWith('clv_consultar_telas', { p_pagina: 2, p_limite: 5, p_busqueda: null, p_id_tipo_tela: null, p_activo: false, p_id_sucursal: null, p_id_sucursal_autorizada: null });
  });
  it('propaga un error RPC sin descargar el catálogo', async () => {
    const error = { code: 'XX000', message: 'DB' };
    rpc.mockResolvedValue({ data: null, error });
    await expect(repo.listar({ pagina: 1, limite: 10 })).resolves.toEqual({ data: null, error });
    expect(from).not.toHaveBeenCalled();
  });
});
