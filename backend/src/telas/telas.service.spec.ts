import { ConflictException, Logger } from '@nestjs/common';
import { TelasService } from './telas.service';
import type { TelasRepository } from './telas.repository';
import type { TelaFila } from './interfaces/tela.interface';
import type { ConsultarTelasDto } from './dto/consultar-telas.dto';

describe('TelasService - pruebas unitarias', () => {
  const fecha = '2026-12-01T00:00:00Z';
  const matriz = { id_sucursal: 1, nombre: 'Casa Matriz', activo: true };
  const paz = { id_sucursal: 2, nombre: 'Sucursal La Paz', activo: true };
  const lino: TelaFila = {
    id_tela: 1, id_tipo_tela: 1, nombre: 'Lino italiano', color: 'Blanco',
    ancho: 1.5, precio_venta: 45, activo: true, fecha_creacion: fecha,
    fecha_actualizacion: fecha, tipo_tela: { id_tipo_tela: 1, nombre: 'Lino', fecha_creacion: fecha },
    asociaciones: [{ id_sucursal: 2, sucursal: paz }, { id_sucursal: 1, sucursal: matriz }],
  };
  const negro: TelaFila = { ...lino, id_tela: 2, color: 'Negro', asociaciones: [{ id_sucursal: 2, sucursal: paz }] };
  const inactiva: TelaFila = { ...lino, id_tela: 3, nombre: 'Lino clásico', activo: false, asociaciones: [] };
  const admin = { id_rol: 1, id_sucursal: 1 };
  const empleado = { id_rol: 2, id_sucursal: 2 };
  const dto = { id_tipo_tela: 1, nombre: 'Lino italiano', color: 'Blanco', ancho: 1.5, precio_venta: 45, ids_sucursales: [1, 2] };
  const filtros = (cambios: Partial<ConsultarTelasDto> = {}): ConsultarTelasDto => ({ pagina: 1, limite: 10, ...cambios });
  const ok = <T>(data: T) => ({ data, error: null });
  const fallo = (code: string, message = 'Error simulado') => ({ data: null, error: { code, message, details: '', hint: '' } });
  let repo: Record<'obtenerCodigoRol' | 'listar' | 'obtenerPorId' | 'registrar' | 'actualizar' | 'cambiarEstado' | 'actualizarPrecio', jest.Mock>;
  let sucursales: { validarSucursalActiva: jest.Mock };
  let servicio: TelasService;

  beforeEach(() => {
    repo = {
      obtenerCodigoRol: jest.fn().mockResolvedValue(ok({ codigo: 'ADMINISTRADOR' })),
      listar: jest.fn().mockResolvedValue(ok([lino, negro, inactiva])),
      obtenerPorId: jest.fn().mockResolvedValue(ok(lino)),
      registrar: jest.fn().mockResolvedValue(ok(1)),
      actualizar: jest.fn().mockResolvedValue(ok(1)),
      cambiarEstado: jest.fn().mockResolvedValue(ok({ id_tela: 1, activo: false, fecha_actualizacion: fecha })),
      actualizarPrecio: jest.fn().mockResolvedValue(ok({ id_tela: 1, precio_venta: 50, fecha_actualizacion: fecha })),
    };
    sucursales = { validarSucursalActiva: jest.fn().mockResolvedValue(undefined) };
    servicio = new TelasService(repo as unknown as TelasRepository, sucursales);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('Consulta, filtros y alcance', () => {
    it('PU-T01: administrador consulta catálogo completo y ordena asociaciones', async () => {
      const resultado = await servicio.listarTelas(filtros(), admin);
      expect(repo.obtenerCodigoRol).toHaveBeenCalledWith(1);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined, idTipoTela: undefined });
      expect(resultado.paginacion).toEqual({ pagina: 1, limite: 10, total: 3, totalPaginas: 1 });
      expect(resultado.telas[0].sucursales).toEqual([matriz, paz]);
      expect(resultado.telas[0]).not.toHaveProperty('asociaciones');
    });
    it.each([['PU-T02', 'ENCARGADO'], ['PU-T03', 'VENDEDOR']])('%s: %s consulta telas activas de su sucursal', async (_id, rol) => {
      repo.obtenerCodigoRol.mockResolvedValue(ok({ codigo: rol }));
      repo.listar.mockResolvedValue(ok([negro]));
      const resultado = await servicio.listarTelas(filtros(), empleado);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: 2, activo: true, idTipoTela: undefined });
      expect(resultado.telas.map(t => t.id_tela)).toEqual([2]);
    });
    it('PU-T04: rechaza filtro de otra sucursal', async () => {
      repo.obtenerCodigoRol.mockResolvedValue(ok({ codigo: 'VENDEDOR' }));
      await expect(servicio.listarTelas(filtros({ id_sucursal: 1 }), empleado)).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-T05: rechaza filtro de inactivas para encargado', async () => {
      repo.obtenerCodigoRol.mockResolvedValue(ok({ codigo: 'ENCARGADO' }));
      await expect(servicio.listarTelas(filtros({ estado: 'INACTIVA' }), empleado)).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-T06: acepta filtro de sucursal propia', async () => {
      repo.obtenerCodigoRol.mockResolvedValue(ok({ codigo: 'ENCARGADO' }));
      await servicio.listarTelas(filtros({ id_sucursal: 2, estado: 'ACTIVA' }), empleado);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: 2, activo: true, idTipoTela: undefined });
    });
    it.each([['PU-T07', 'ACTIVA', true], ['PU-T08', 'INACTIVA', false]] as const)('%s: filtro administrativo %s', async (_id, estado, activo) => {
      repo.listar.mockResolvedValue(ok(activo ? [lino, negro] : [inactiva]));
      const resultado = await servicio.listarTelas(filtros({ estado }), admin);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo, idTipoTela: undefined });
      expect(resultado.telas.every(t => t.activo === activo)).toBe(true);
    });
    it('PU-T09: filtro administrativo por sucursal conserva asociaciones completas', async () => {
      const resultado = await servicio.listarTelas(filtros({ id_sucursal: 1 }), admin);
      expect(resultado.telas.map(t => t.id_tela)).toEqual([1]);
      expect(resultado.telas[0].sucursales).toEqual([matriz, paz]);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined, idTipoTela: undefined });
    });
    it('PU-T10: transmite filtro de tipo al repositorio', async () => {
      await servicio.listarTelas(filtros({ id_tipo_tela: 1 }), admin);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined, idTipoTela: 1 });
    });
    it.each([['PU-T11', '  LINO   ITALIANO ', [1, 2]], ['PU-T12', ' negro ', [2]], ['PU-T13', '3', [3]], ['PU-T14', 'sin coincidencia', []]] as const)('%s: búsqueda %s', async (_id, busqueda, ids) => {
      const resultado = await servicio.listarTelas(filtros({ busqueda }), admin);
      expect(resultado.telas.map(t => t.id_tela)).toEqual(ids);
    });
    it('PU-T15: segunda página y metadatos', async () => {
      const resultado = await servicio.listarTelas(filtros({ pagina: 2, limite: 2 }), admin);
      expect(resultado.telas.map(t => t.id_tela)).toEqual([3]);
      expect(resultado.paginacion).toEqual({ pagina: 2, limite: 2, total: 3, totalPaginas: 2 });
    });
    it('PU-T16: respuesta nula y paginación por defecto', async () => {
      repo.listar.mockResolvedValue(ok(null));
      expect(await servicio.listarTelas({} as ConsultarTelasDto, admin)).toEqual({ telas: [], paginacion: { pagina: 1, limite: 10, total: 0, totalPaginas: 0 } });
    });
    it.each([['PU-T17', null], ['PU-T18', { codigo: 'DESCONOCIDO' }]] as const)('%s: rol no autorizado', async (_id, rol) => {
      repo.obtenerCodigoRol.mockResolvedValue(ok(rol));
      await expect(servicio.listarTelas(filtros(), admin)).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-T19: error al verificar rol', async () => {
      repo.obtenerCodigoRol.mockResolvedValue(fallo('XX000'));
      await expect(servicio.listarTelas(filtros(), admin)).rejects.toMatchObject({ status: 500, message: 'No se pudo verificar el rol' });
    });
    it('PU-T20: error al listar', async () => {
      repo.listar.mockResolvedValue(fallo('XX000'));
      await expect(servicio.listarTelas(filtros(), admin)).rejects.toMatchObject({ status: 500 });
    });
    it('PU-T21: consulta individual administrativa', async () => {
      expect((await servicio.obtenerTela(1, admin)).tela.sucursales).toEqual([matriz, paz]);
      expect(repo.obtenerPorId).toHaveBeenCalledWith(1, {});
    });
    it('PU-T22: consulta individual limitada a sucursal y estado activo', async () => {
      repo.obtenerCodigoRol.mockResolvedValue(ok({ codigo: 'VENDEDOR' }));
      repo.obtenerPorId.mockResolvedValue(ok(negro));
      expect((await servicio.obtenerTela(2, empleado)).tela.id_tela).toBe(2);
      expect(repo.obtenerPorId).toHaveBeenCalledWith(2, { idSucursal: 2, activo: true });
    });
    it('PU-T23: tela no disponible para el alcance solicitado', async () => {
      repo.obtenerCodigoRol.mockResolvedValue(ok({ codigo: 'ENCARGADO' }));
      repo.obtenerPorId.mockResolvedValue(ok(null));
      await expect(servicio.obtenerTela(3, empleado)).rejects.toMatchObject({ status: 404 });
    });
    it('PU-T24: error en consulta individual', async () => {
      repo.obtenerPorId.mockResolvedValue(fallo('XX000'));
      await expect(servicio.obtenerTela(1, admin)).rejects.toMatchObject({ status: 500 });
    });
  });

  describe('Registro y modificación', () => {
    it('PU-T25: registro valida cada sucursal antes de persistir', async () => {
      expect(await servicio.crearTela(dto)).toEqual({ mensaje: 'Tela registrada correctamente', id_tela: 1 });
      expect(sucursales.validarSucursalActiva.mock.calls).toEqual([[1], [2]]);
      expect(repo.registrar).toHaveBeenCalledWith(dto);
      expect(sucursales.validarSucursalActiva.mock.invocationCallOrder[1]).toBeLessThan(repo.registrar.mock.invocationCallOrder[0]);
    });
    it('PU-T26: registro sin sucursales', async () => {
      const datos = { ...dto, ids_sucursales: [] };
      expect((await servicio.crearTela(datos)).id_tela).toBe(1);
      expect(sucursales.validarSucursalActiva).not.toHaveBeenCalled();
      expect(repo.registrar).toHaveBeenCalledWith(datos);
    });
    it('PU-T27: sucursal inactiva impide persistir', async () => {
      sucursales.validarSucursalActiva.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new ConflictException('Sucursal inactiva'));
      await expect(servicio.crearTela(dto)).rejects.toMatchObject({ status: 409 });
      expect(repo.registrar).not.toHaveBeenCalled();
    });
    it.each([
      ['PU-T28', '23505', 'duplicado', 409], ['PU-T29', '23503', 'FK inválida', 400],
      ['PU-T30', '23514', 'sucursal desactivada', 409], ['PU-T31', '23514', 'tela inactiva', 409],
      ['PU-T32', '23514', 'restricción genérica', 400], ['PU-T33', '22023', 'argumento inválido', 400],
      ['PU-T34', '23502', 'valor nulo', 400], ['PU-T35', '22001', 'longitud excedida', 400],
      ['PU-T36', '22003', 'rango numérico', 400], ['PU-T37', '22P02', 'representación inválida', 400],
      ['PU-T38', 'XX000', 'error inesperado', 500],
    ] as const)('%s: registro — %s (%s)', async (_id, codigo, mensaje, status) => {
      repo.registrar.mockResolvedValue(fallo(codigo, mensaje));
      await expect(servicio.crearTela(dto)).rejects.toMatchObject({ status });
    });
    it.each([['PU-T39', null], ['PU-T40', 1.5]] as const)('%s: identificador de registro inválido', async (_id, data) => {
      repo.registrar.mockResolvedValue(ok(data));
      await expect(servicio.crearTela(dto)).rejects.toMatchObject({ status: 500 });
    });
    it('PU-T41: modificación parcial de características', async () => {
      const cambios = { nombre: 'Lino premium', color: 'Arena' };
      expect(await servicio.actualizarTela(1, cambios)).toEqual({ mensaje: 'Tela modificada correctamente', id_tela: 1 });
      expect(repo.actualizar).toHaveBeenCalledWith(1, cambios);
      expect(sucursales.validarSucursalActiva).not.toHaveBeenCalled();
      expect(repo.actualizarPrecio).not.toHaveBeenCalled();
    });
    it('PU-T42: permite retirar todas las asociaciones', async () => {
      await servicio.actualizarTela(1, { ids_sucursales: [] });
      expect(repo.actualizar).toHaveBeenCalledWith(1, { ids_sucursales: [] });
    });
    it('PU-T43: actualización vacía rechazada', async () => {
      await expect(servicio.actualizarTela(1, {})).rejects.toMatchObject({ status: 400 });
      expect(repo.actualizar).not.toHaveBeenCalled();
    });
    it('PU-T44: tela inexistente informada por RPC', async () => {
      repo.actualizar.mockResolvedValue(fallo('P0002'));
      await expect(servicio.actualizarTela(1, { ancho: 1.6 })).rejects.toMatchObject({ status: 404 });
    });
    it('PU-T45: modificación con asociación inválida informada por RPC', async () => {
      repo.actualizar.mockResolvedValue(fallo('23514', 'sucursal desactivada'));
      await expect(servicio.actualizarTela(1, { ids_sucursales: [3] })).rejects.toMatchObject({ status: 409 });
    });
    it('PU-T46: identificador de modificación no coincide', async () => {
      repo.actualizar.mockResolvedValue(ok(2));
      await expect(servicio.actualizarTela(1, { id_tipo_tela: 2 })).rejects.toMatchObject({ status: 500 });
    });
  });

  describe('Estado y precio de venta', () => {
    it('PU-T47: desactivación válida', async () => {
      expect(await servicio.cambiarEstadoTela(1, { activo: false })).toEqual({ mensaje: 'Tela desactivada correctamente', tela: { id_tela: 1, activo: false, fecha_actualizacion: fecha } });
      expect(repo.cambiarEstado).toHaveBeenCalledWith(1, true, false);
    });
    it('PU-T48: reactivación válida', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(inactiva));
      const actualizada = { id_tela: 3, activo: true, fecha_actualizacion: fecha };
      repo.cambiarEstado.mockResolvedValue(ok(actualizada));
      expect(await servicio.cambiarEstadoTela(3, { activo: true })).toEqual({ mensaje: 'Tela reactivada correctamente', tela: actualizada });
      expect(repo.cambiarEstado).toHaveBeenCalledWith(3, false, true);
    });
    it.each([['PU-T49', true], ['PU-T50', false]] as const)('%s: rechaza cambio al mismo estado %s', async (_id, activo) => {
      repo.obtenerPorId.mockResolvedValue(ok({ ...lino, activo }));
      await expect(servicio.cambiarEstadoTela(1, { activo })).rejects.toMatchObject({ status: 409 });
      expect(repo.cambiarEstado).not.toHaveBeenCalled();
    });
    it('PU-T51: cambio de estado sin fila actualizada (conflicto simulado)', async () => {
      repo.cambiarEstado.mockResolvedValue(ok(null));
      await expect(servicio.cambiarEstadoTela(1, { activo: false })).rejects.toMatchObject({ status: 409 });
    });
    it('PU-T52: error de persistencia de estado', async () => {
      repo.cambiarEstado.mockResolvedValue(fallo('XX000'));
      await expect(servicio.cambiarEstadoTela(1, { activo: false })).rejects.toMatchObject({ status: 500 });
    });
    it('PU-T53: cambio de estado de tela inexistente', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(null));
      await expect(servicio.cambiarEstadoTela(1, { activo: false })).rejects.toMatchObject({ status: 404 });
      expect(repo.cambiarEstado).not.toHaveBeenCalled();
    });
    it('PU-T54: actualización independiente del precio', async () => {
      expect(await servicio.actualizarPrecioVenta(1, { precio_venta: 50 })).toEqual({ mensaje: 'Precio de venta modificado correctamente', tela: { id_tela: 1, precio_venta: 50, fecha_actualizacion: fecha } });
      expect(repo.actualizarPrecio).toHaveBeenCalledWith(1, 50);
      expect(repo.actualizar).not.toHaveBeenCalled();
      expect(repo.cambiarEstado).not.toHaveBeenCalled();
    });
    it('PU-T55: precio de tela inexistente', async () => {
      repo.actualizarPrecio.mockResolvedValue(ok(null));
      await expect(servicio.actualizarPrecioVenta(1, { precio_venta: 50 })).rejects.toMatchObject({ status: 404 });
    });
    it('PU-T56: error de persistencia del precio', async () => {
      repo.actualizarPrecio.mockResolvedValue(fallo('XX000'));
      await expect(servicio.actualizarPrecioVenta(1, { precio_venta: 50 })).rejects.toMatchObject({ status: 500 });
    });
  });
});
