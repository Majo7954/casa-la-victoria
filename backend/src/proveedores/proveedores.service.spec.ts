import { BadRequestException, ConflictException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ProveedoresService } from './proveedores.service';
import type { ProveedoresRepository } from './proveedores.repository';
import type { Proveedor } from './interfaces/proveedor.interface';

const proveedor: Proveedor = { id_proveedor: 1, razon_social: 'Casa Textil', nit: '123', persona_contacto: null, telefono: null, correo: null, direccion: null, observaciones: null, activo: true, fecha_creacion: '2026-12-15', fecha_actualizacion: '2026-12-15' };
const ok = (data: unknown) => ({ data, error: null });

describe('ProveedoresService', () => {
  let repo: { listar: jest.Mock; obtenerPorId: jest.Mock; crear: jest.Mock; actualizar: jest.Mock; cambiarEstado: jest.Mock };
  let service: ProveedoresService;
  beforeEach(() => {
    repo = { listar: jest.fn().mockResolvedValue(ok([proveedor])), obtenerPorId: jest.fn().mockResolvedValue(ok(proveedor)), crear: jest.fn().mockResolvedValue(ok(proveedor)), actualizar: jest.fn().mockResolvedValue(ok(proveedor)), cambiarEstado: jest.fn().mockResolvedValue(ok({ ...proveedor, activo: false })) };
    service = new ProveedoresService(repo as unknown as ProveedoresRepository);
  });
  it('filtra búsqueda normalizada y pagina', async () => {
    repo.listar.mockResolvedValue(ok([proveedor, { ...proveedor, id_proveedor: 2, razon_social: 'Otra empresa', nit: null }]));
    const r = await service.listarProveedores({ busqueda: ' CASA  TEXTIL ', estado: 'ACTIVO', pagina: 1, limite: 1 });
    expect(repo.listar).toHaveBeenCalledWith({ activo: true });
    expect(r).toEqual({ proveedores: [proveedor], paginacion: { pagina: 1, limite: 1, total: 1, totalPaginas: 1 } });
  });
  it('conserva filtro inactivo', async () => {
    await service.listarProveedores({ estado: 'INACTIVO', pagina: 1, limite: 10 });
    expect(repo.listar).toHaveBeenCalledWith({ activo: false });
  });
  it('consulta un proveedor', async () => {
    await expect(service.obtenerProveedor(1)).resolves.toEqual({ proveedor });
  });
  it('rechaza identificador inválido', async () => {
    await expect(service.obtenerProveedor(0)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.obtenerPorId).not.toHaveBeenCalled();
  });
  it('devuelve 404 si no existe', async () => {
    repo.obtenerPorId.mockResolvedValue(ok(null));
    await expect(service.obtenerProveedor(1)).rejects.toBeInstanceOf(NotFoundException);
  });
  it('crea con campos opcionales nulos', async () => {
    await service.crearProveedor({ razon_social: 'Casa Textil' });
    expect(repo.crear).toHaveBeenCalledWith({ razon_social: 'Casa Textil', nit: null, persona_contacto: null, telefono: null, correo: null, direccion: null, observaciones: null });
  });
  it('mapea duplicado a conflicto', async () => {
    repo.crear.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicado' } });
    await expect(service.crearProveedor({ razon_social: 'Casa Textil' })).rejects.toBeInstanceOf(ConflictException);
  });
  it('mapea restricción a solicitud inválida', async () => {
    repo.crear.mockResolvedValue({ data: null, error: { code: '23514', message: 'restricción' } });
    await expect(service.crearProveedor({ razon_social: 'Casa Textil' })).rejects.toBeInstanceOf(BadRequestException);
  });
  it('mapea error inesperado', async () => {
    repo.listar.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'error' } });
    await expect(service.listarProveedores({ pagina: 1, limite: 10 })).rejects.toBeInstanceOf(InternalServerErrorException);
  });
  it('actualiza solo campos presentes y permite null', async () => {
    await service.actualizarProveedor(1, { nit: null });
    expect(repo.actualizar).toHaveBeenCalledWith(1, { nit: null });
  });
  it('rechaza modificación vacía', async () => {
    await expect(service.actualizarProveedor(1, {})).rejects.toBeInstanceOf(BadRequestException);
  });
  it('desactiva con comparación de estado', async () => {
    await service.cambiarEstadoProveedor(1, { activo: false });
    expect(repo.cambiarEstado).toHaveBeenCalledWith(1, true, false);
  });
  it('reactiva proveedor inactivo', async () => {
    repo.obtenerPorId.mockResolvedValue(ok({ ...proveedor, activo: false }));
    repo.cambiarEstado.mockResolvedValue(ok(proveedor));
    await service.cambiarEstadoProveedor(1, { activo: true });
    expect(repo.cambiarEstado).toHaveBeenCalledWith(1, false, true);
  });
  it('rechaza cambio redundante', async () => {
    await expect(service.cambiarEstadoProveedor(1, { activo: true })).rejects.toBeInstanceOf(ConflictException);
    expect(repo.cambiarEstado).not.toHaveBeenCalled();
  });
  it('detecta cambio concurrente de estado', async () => {
    repo.cambiarEstado.mockResolvedValue(ok(null));
    await expect(service.cambiarEstadoProveedor(1, { activo: false })).rejects.toBeInstanceOf(ConflictException);
  });
  it('valida proveedor activo', async () => {
    await expect(service.validarProveedorActivo(1)).resolves.toBeUndefined();
  });
  it('rechaza proveedor inactivo para recepción', async () => {
    repo.obtenerPorId.mockResolvedValue(ok({ ...proveedor, activo: false }));
    await expect(service.validarProveedorActivo(1)).rejects.toBeInstanceOf(ConflictException);
  });
});
