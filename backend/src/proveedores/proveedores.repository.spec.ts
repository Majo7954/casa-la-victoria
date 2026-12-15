import { ProveedoresRepository } from './proveedores.repository';
import type { SupabaseService } from '../supabase/supabase.service';

describe('ProveedoresRepository', () => {
  let repo: ProveedoresRepository;
  let from: jest.Mock;
  let q: { select: jest.Mock; eq: jest.Mock; order: jest.Mock; range: jest.Mock; insert: jest.Mock; update: jest.Mock; single: jest.Mock; maybeSingle: jest.Mock };
  beforeEach(() => {
    q = { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), order: jest.fn().mockReturnThis(), range: jest.fn().mockResolvedValue({ data: [], error: null }), insert: jest.fn().mockReturnThis(), update: jest.fn().mockReturnThis(), single: jest.fn().mockResolvedValue({ data: {}, error: null }), maybeSingle: jest.fn().mockResolvedValue({ data: {}, error: null }) };
    from = jest.fn().mockReturnValue(q);
    repo = new ProveedoresRepository({ getClient: () => ({ from }) } as unknown as SupabaseService);
  });
  it('consulta tabla con filtro false y orden estable', async () => {
    await repo.listar({ activo: false });
    expect(from).toHaveBeenCalledWith('proveedores');
    expect(q.eq).toHaveBeenCalledWith('activo', false);
    expect(q.order).toHaveBeenCalledWith('id_proveedor', { ascending: true });
    expect(q.range).toHaveBeenCalledWith(0, 99);
  });
  it('recupera bloques adicionales', async () => {
    q.range.mockResolvedValueOnce({ data: Array.from({ length: 100 }, (_, id) => ({ id_proveedor: id + 1 })), error: null }).mockResolvedValueOnce({ data: [{ id_proveedor: 101 }], error: null });
    const r = await repo.listar({});
    expect(r.data).toHaveLength(101);
    expect(q.range).toHaveBeenNthCalledWith(2, 100, 199);
  });
  it('propaga error de consulta', async () => {
    const error = { code: 'XX000', message: 'error' };
    q.range.mockResolvedValue({ data: null, error });
    await expect(repo.listar({})).resolves.toEqual({ data: null, error });
  });
  it('consulta por identificador', async () => {
    await repo.obtenerPorId(4);
    expect(q.eq).toHaveBeenCalledWith('id_proveedor', 4);
    expect(q.maybeSingle).toHaveBeenCalled();
  });
  it('registra activo', async () => {
    const datos = { razon_social: 'Textil', nit: null, persona_contacto: null, telefono: null, correo: null, direccion: null, observaciones: null };
    await repo.crear(datos);
    expect(q.insert).toHaveBeenCalledWith({ ...datos, activo: true });
  });
  it('actualiza únicamente cambios', async () => {
    await repo.actualizar(4, { nit: null });
    expect(q.update).toHaveBeenCalledWith({ nit: null });
    expect(q.eq).toHaveBeenCalledWith('id_proveedor', 4);
  });
  it('condiciona cambio de estado al valor anterior', async () => {
    await repo.cambiarEstado(4, true, false);
    expect(q.update).toHaveBeenCalledWith({ activo: false });
    expect(q.eq).toHaveBeenCalledWith('id_proveedor', 4);
    expect(q.eq).toHaveBeenCalledWith('activo', true);
  });
});
