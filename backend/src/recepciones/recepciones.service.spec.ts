import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { RecepcionesService } from './recepciones.service';
import { RecepcionesRepository } from './recepciones.repository';
import { EtiquetasService } from './etiquetas.service';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
import type { Recepcion } from './interfaces/recepcion.interface';

const encargado: UsuarioAutenticado = { id_usuario: 'usuario', nombres: 'A', apellidos: 'B', id_rol: 2, id_sucursal: 1, permisos: ['RECEPCIONES_CONSULTAR','RECEPCIONES_REGISTRAR','PRECIOS_COMPRA_REGISTRAR','ROLLOS_GENERAR_ETIQUETA'] };
const admin = { ...encargado, permisos: [...encargado.permisos!, 'SUCURSALES_CONSULTAR_TODAS', 'PRECIOS_COMPRA_CONSULTAR'] };
const vendedor = { ...encargado, permisos: [] };
const dto = { id_proveedor: 1, id_sucursal: 1, fecha_recepcion: '2026-12-15', id_solicitud: 'b7d8b159-30c0-45c4-8d5e-c5bafef87619', rollos: [{ id_tela: 1, metros_iniciales: 50, precio_compra_total: 1000 }] };
const r: Recepcion = { id_recepcion: 1, codigo_recepcion: 'REC-000001', id_proveedor: 1, id_sucursal: 1, id_usuario: 'usuario', fecha_recepcion: dto.fecha_recepcion, fecha_registro: '2026-12-15T12:00:00Z', referencia_compra: null, observaciones: null, proveedor: { id_proveedor: 1, razon_social: 'Proveedor' }, sucursal: { id_sucursal: 1, nombre: 'Matriz' }, usuario: { id_usuario: 'usuario', nombres: 'A', apellidos: 'B' }, detalles: [{ id_detalle_recepcion: 1, precio_compra_total: 1000, rollo: { id_rollo: 1, codigo_rollo: 'ROL-000001', id_tela: 1, metros_iniciales: 50, metros_disponibles: 45, referencia_proveedor: null, tela: { id_tela: 1, nombre: 'Tela', color: 'Azul', ancho: 1.5 } } }] };
const registro = { id_recepcion: 1, codigo_recepcion: r.codigo_recepcion, id_solicitud: dto.id_solicitud, id_sucursal: 1, cantidad_rollos: 1, total_metros: 50, solicitud_repetida: false, rollos: [{ id_rollo: 1, codigo_rollo: 'ROL-000001', id_tela: 1, metros_iniciales: 50, metros_disponibles: 50, id_ultimo_movimiento: 1 }] };

describe('RecepcionesService', () => {
  let repo: { registrar: jest.Mock; listar: jest.Mock; obtener: jest.Mock; buscarRecepcionPorRollo: jest.Mock; catalogoTelas: jest.Mock };
  let service: RecepcionesService;
  beforeEach(() => {
    repo = { catalogoTelas: jest.fn().mockResolvedValue({ data: [{ id_tela: 1, nombre: 'Tela', color: 'Azul', ancho: 1.5 }], error: null, count: 1 }), registrar: jest.fn().mockResolvedValue({ data: registro, error: null }), listar: jest.fn().mockResolvedValue({ data: [r], error: null, count: 1 }), obtener: jest.fn().mockResolvedValue({ data: r, error: null }), buscarRecepcionPorRollo: jest.fn().mockResolvedValue({ data: { detalle: { id_recepcion: 1 } }, error: null }) };
    service = new RecepcionesService(repo as unknown as RecepcionesRepository, new EtiquetasService());
  });
  it('consulta catálogo activo para recepción del encargado, con paginación', async () => {
    const resultado = await service.catalogoTelas({ pagina: 1, limite: 10 }, encargado);
    expect(repo.catalogoTelas).toHaveBeenCalledWith(1, 10);
    expect(resultado.telas).toEqual([{ id_tela: 1, nombre: 'Tela', color: 'Azul', ancho: 1.5 }]);
    expect(resultado.paginacion.total).toBe(1);
  });
  it('rechaza catálogo de recepción a usuarios sin permisos', async () => {
    await expect(service.catalogoTelas({ pagina: 1, limite: 10 }, vendedor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.catalogoTelas({ pagina: 1, limite: 10 }, { ...encargado, permisos: ['RECEPCIONES_REGISTRAR'] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.catalogoTelas).not.toHaveBeenCalled();
  });
  it('registra con identidad del servidor', async () => { expect((await service.registrar(dto, encargado)).recepcion.id_recepcion).toBe(1); expect(repo.registrar).toHaveBeenCalledWith(dto, encargado.id_usuario); });
  it('recupera solicitud repetida', async () => { repo.registrar.mockResolvedValue({ data: { ...registro, solicitud_repetida: true }, error: null }); expect((await service.registrar(dto, encargado)).recepcion.solicitud_repetida).toBe(true); });
  it('impide registro fuera del alcance', async () => { await expect(service.registrar({ ...dto, id_sucursal: 2 }, encargado)).rejects.toBeInstanceOf(ForbiddenException); expect(repo.registrar).not.toHaveBeenCalled(); });
  it('permite admin registrar en otra sucursal', async () => { await service.registrar({ ...dto, id_sucursal: 2 }, admin); expect(repo.registrar).toHaveBeenCalled(); });
  it('rechaza vendedor', async () => { await expect(service.registrar(dto, vendedor)).rejects.toBeInstanceOf(ForbiddenException); });
  it('exige permiso de precio de compra', async () => { await expect(service.registrar(dto, { ...encargado, permisos: ['RECEPCIONES_REGISTRAR'] })).rejects.toBeInstanceOf(ForbiddenException); });
  it.each([['23505', ConflictException], ['23514', ConflictException], ['40001', ConflictException], ['40P01', ConflictException], ['22023', BadRequestException], ['42501', ForbiddenException]])('mapea SQLSTATE %s', async (code, tipo) => { repo.registrar.mockResolvedValue({ data: null, error: { code } }); await expect(service.registrar(dto, encargado)).rejects.toBeInstanceOf(tipo); });
  it('consulta encargado sin costos ni sucursales ajenas', async () => { const result = await service.listar({ pagina: 1, limite: 10 }, encargado); expect(repo.listar).toHaveBeenCalledWith({ pagina: 1, limite: 10 }, 1, false); expect(result.recepciones[0]).not.toHaveProperty('total_compra'); });
  it('consulta administrador con costos', async () => { const result = await service.listar({ pagina: 1, limite: 10 }, admin); expect(repo.listar).toHaveBeenCalledWith({ pagina: 1, limite: 10 }, undefined, true); expect(result.recepciones[0]).toHaveProperty('total_compra', '1000.00'); });
  it('rechaza filtro fuera de sucursal', async () => { await expect(service.listar({ pagina: 1, limite: 10, id_sucursal: 2 }, encargado)).rejects.toBeInstanceOf(ForbiddenException); });
  it('rechaza rango invertido', async () => { await expect(service.listar({ pagina: 1, limite: 10, fecha_desde: '2026-12-15', fecha_hasta: '2026-12-14' }, admin)).rejects.toBeInstanceOf(BadRequestException); });
  it('omite precios en detalle de encargado incluso si repositorio los devuelve', async () => { const result = await service.obtener(1, encargado); expect(repo.obtener).toHaveBeenCalledWith(1, 1, false); expect(result.recepcion.rollos?.[0]).not.toHaveProperty('precio_compra_total'); expect(result.recepcion.rollos?.[0]).not.toHaveProperty('precio_compra_metro'); });
  it('calcula precio por metro histórico', async () => { const result = await service.obtener(1, admin); expect(result.recepcion.rollos?.[0]).toHaveProperty('precio_compra_metro', 20); });
  it('rechaza detalle inexistente', async () => { repo.obtener.mockResolvedValue({ data: null, error: null }); await expect(service.obtener(1, encargado)).rejects.toBeInstanceOf(NotFoundException); });
  it('rechaza detalle de otra sucursal incluso si repositorio lo devuelve', async () => { repo.obtener.mockResolvedValue({ data: { ...r, id_sucursal: 2 }, error: null }); await expect(service.obtener(1, encargado)).rejects.toBeInstanceOf(NotFoundException); });
  it('genera etiquetas sin costos', async () => { const result = await service.obtenerEtiquetas(1, admin); expect(repo.obtener).toHaveBeenCalledWith(1, undefined, false); expect(result.etiquetas[0]).toHaveProperty('codigo_rollo', 'ROL-000001'); expect(result.etiquetas[0]).not.toHaveProperty('precio_compra_total'); });
  it('recupera etiqueta individual con alcance', async () => { expect((await service.obtenerEtiqueta(1, encargado)).etiqueta.id_rollo).toBe(1); expect(repo.buscarRecepcionPorRollo).toHaveBeenCalledWith(1, 1); });
  it('rechaza etiqueta sin permiso', async () => { await expect(service.obtenerEtiquetas(1, vendedor)).rejects.toBeInstanceOf(ForbiddenException); });
});
