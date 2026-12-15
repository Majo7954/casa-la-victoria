import { RecepcionesRepository } from './recepciones.repository';
import { SupabaseService } from '../supabase/supabase.service';

describe('RecepcionesRepository', () => {
  const q = { select: jest.fn(), eq: jest.fn(), gte: jest.fn(), lte: jest.fn(), ilike: jest.fn(), order: jest.fn(), range: jest.fn(), maybeSingle: jest.fn() };
  const rpc = jest.fn();
  const from = jest.fn();
  let repo: RecepcionesRepository;
  beforeEach(() => {
    jest.clearAllMocks();
    for (const method of ['select','eq','gte','lte','ilike','order'] as const) q[method].mockReturnValue(q);
    q.range.mockResolvedValue({ data: [], count: 0, error: null });
    q.maybeSingle.mockResolvedValue({ data: null, error: null });
    rpc.mockResolvedValue({ data: null, error: null }); from.mockReturnValue(q);
    repo = new RecepcionesRepository({ getClient: () => ({ rpc, from }) } as unknown as SupabaseService);
  });
  it('envía argumentos de RPC incluyendo UUID e identidad', async () => {
    await repo.registrar({ id_proveedor: 1, id_sucursal: 2, fecha_recepcion: '2026-12-15', id_solicitud: 'uuid', rollos: [{ id_tela: 3, metros_iniciales: 10, precio_compra_total: 20 }] }, 'usuario');
    expect(rpc).toHaveBeenCalledWith('clv_registrar_recepcion', { p_id_usuario: 'usuario', p_id_proveedor: 1, p_id_sucursal: 2, p_fecha_recepcion: '2026-12-15', p_id_solicitud: 'uuid', p_referencia_compra: null, p_observaciones: null, p_rollos: [{ id_tela: 3, metros_iniciales: 10, precio_compra_total: 20, referencia_proveedor: null }] });
  });
  it('aplica alcance, filtros y paginación sin seleccionar costos', async () => {
    await repo.listar({ pagina: 2, limite: 5, id_proveedor: 3, busqueda: 'REC', fecha_desde: '2026-12-01', fecha_hasta: '2026-12-15' }, 1, false);
    expect(q.select.mock.calls[0][0]).not.toContain('precio_compra_total'); expect(q.eq).toHaveBeenCalledWith('id_sucursal', 1); expect(q.eq).toHaveBeenCalledWith('id_proveedor', 3); expect(q.ilike).toHaveBeenCalledWith('codigo_recepcion', '%REC%'); expect(q.gte).toHaveBeenCalledWith('fecha_recepcion','2026-12-01'); expect(q.lte).toHaveBeenCalledWith('fecha_recepcion','2026-12-15'); expect(q.range).toHaveBeenCalledWith(5,9);
  });
  it('selecciona costos cuando corresponde', async () => { await repo.obtener(1, undefined, true); expect(q.select.mock.calls[0][0]).toContain('precio_compra_total'); });
  it('restringe detalle a sucursal', async () => { await repo.obtener(1, 2, false); expect(q.eq).toHaveBeenCalledWith('id_sucursal', 2); expect(q.select.mock.calls[0][0]).not.toContain('precio_compra_total'); });
  it('restringe consulta de rollo por sucursal', async () => { await repo.buscarRecepcionPorRollo(1, 2); expect(from).toHaveBeenCalledWith('rollos'); expect(q.eq).toHaveBeenCalledWith('id_sucursal', 2); });
  it('consulta la tela mediante la asociación tela-sucursal', async () => {
    await repo.obtener(1, undefined, true);
    expect(q.select.mock.calls[0][0]).toContain('existencia:existencias_sucursal(tela:telas(id_tela,nombre,color,ancho))');
  });
  const tela = { id_tela: 3, nombre: 'Oxford', color: 'Azul', ancho: 1.5 };
  const datosRollo = { id_rollo: 1, codigo_rollo: 'ROL-000001', id_tela: 3, metros_iniciales: 10, metros_disponibles: 10, referencia_proveedor: null };
  const rollo = { ...datosRollo, existencia: { tela } };
  it('normaliza la relación de tela en un detalle individual', async () => {
    q.maybeSingle.mockResolvedValue({ data: { id_recepcion: 1, detalles: [{ id_detalle_recepcion: 1, precio_compra_total: 20, rollo }] }, error: null });
    const resultado = await repo.obtener(1, undefined, true);
    expect(resultado.data?.detalles[0]).toEqual({ id_detalle_recepcion: 1, precio_compra_total: 20, rollo: { ...datosRollo, tela } });
  });
  it('normaliza rollos en arreglo sin añadir precios ni asociaciones a la respuesta', async () => {
    q.range.mockResolvedValue({ data: [{ id_recepcion: 1, detalles: [{ id_detalle_recepcion: 1, rollo: [rollo] }] }], error: null, count: 1 });
    const resultado = await repo.listar({}, 2, false);
    expect(resultado.data?.[0].detalles[0]).toEqual({ id_detalle_recepcion: 1, rollo: [{ ...datosRollo, tela }] });
    expect(resultado.count).toBe(1);
  });
  it('conserva detalles sin rollo para que el servicio detecte inconsistencias', async () => {
    q.maybeSingle.mockResolvedValue({ data: { detalles: [{ id_detalle_recepcion: 1, rollo: null }] }, error: null });
    const resultado = await repo.obtener(1, undefined, false);
    expect(resultado.data?.detalles[0].rollo).toBeNull();
  });
  it('propaga el error de PostgREST sin intentar normalizar datos', async () => {
    const error = { code: 'PGRST200' };
    q.maybeSingle.mockResolvedValue({ data: null, error });
    expect(await repo.obtener(1, undefined, false)).toEqual({ data: null, error });
  });
});
