import { ForbiddenException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ConflictException, Logger } from '@nestjs/common';
import { TelasService } from './telas.service';
import type { TelasRepository } from './telas.repository';
import type { TelaFila, ResultadoTelas } from './interfaces/tela.interface';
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
  const admin = { id_sucursal: 1, permisos: ['TELAS_CONSULTAR', 'TELAS_CONSULTAR_TODAS', 'TELAS_CONSULTAR_INACTIVAS'] };
  const empleado = { id_sucursal: 2, permisos: ['TELAS_CONSULTAR'] };
  const dto = { id_tipo_tela: 1, nombre: 'Lino italiano', color: 'Blanco', ancho: 1.5, precio_venta: 45, ids_sucursales: [1, 2] };
  const filtros = (cambios: Partial<ConsultarTelasDto> = {}): ConsultarTelasDto => ({ pagina: 1, limite: 10, ...cambios });
  const ok = <T>(data: T) => ({ data, error: null });
  const respuestaPagina = (filas: TelaFila[], pagina = 1, limite = 10, total = filas.length): ResultadoTelas => ({
    telas: filas.map(({ asociaciones, ...tela }) => ({ ...tela, sucursales: asociaciones.map(a => a.sucursal).sort((a, b) => a.id_sucursal - b.id_sucursal) })),
    paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) },
  });
  const fallo = (code: string, message = 'Error simulado') => ({ data: null, error: { code, message, details: '', hint: '' } });
  let repo: Record<'listar' | 'obtenerPorId' | 'registrar' | 'actualizar' | 'cambiarEstado' | 'actualizarPrecio', jest.Mock>;
  let sucursales: { validarSucursalActiva: jest.Mock };
  let servicio: TelasService;

  beforeEach(() => {
    repo = {
      listar: jest.fn().mockResolvedValue(ok(respuestaPagina([lino, negro, inactiva]))),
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
    it('PU-T01: administrador conserva la página y las asociaciones de la RPC', async () => {
      const resultado = await servicio.listarTelas(filtros(), admin);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined, idTipoTela: undefined, idSucursalFiltro: undefined, busqueda: undefined, pagina: 1, limite: 10 });
      expect(resultado.paginacion).toEqual({ pagina: 1, limite: 10, total: 3, totalPaginas: 1 });
      expect(resultado.telas[0].sucursales).toEqual([matriz, paz]);
      expect(resultado.telas[0]).not.toHaveProperty('asociaciones');
    });
    it.each([['PU-T02', 'ENCARGADO'], ['PU-T03', 'VENDEDOR']])('%s: %s consulta telas activas de su sucursal', async (_id, _rol) => {
      repo.listar.mockResolvedValue(ok(respuestaPagina([negro])));
      const resultado = await servicio.listarTelas(filtros(), empleado);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: 2, activo: true, idTipoTela: undefined, idSucursalFiltro: undefined, busqueda: undefined, pagina: 1, limite: 10 });
      expect(resultado.telas.map(t => t.id_tela)).toEqual([2]);
    });
    it('PU-T04: rechaza filtro de otra sucursal', async () => {
      await expect(servicio.listarTelas(filtros({ id_sucursal: 1 }), empleado)).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-T05: rechaza filtro de inactivas para encargado', async () => {
      await expect(servicio.listarTelas(filtros({ estado: 'INACTIVA' }), empleado)).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-T06: acepta filtro de sucursal propia', async () => {
      await servicio.listarTelas(filtros({ id_sucursal: 2, estado: 'ACTIVA' }), empleado);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: 2, activo: true, idTipoTela: undefined, idSucursalFiltro: 2, busqueda: undefined, pagina: 1, limite: 10 });
    });
    it.each([['PU-T07', 'ACTIVA', true], ['PU-T08', 'INACTIVA', false]] as const)('%s: filtro administrativo %s', async (_id, estado, activo) => {
      repo.listar.mockResolvedValue(ok(respuestaPagina(activo ? [lino, negro] : [inactiva])));
      const resultado = await servicio.listarTelas(filtros({ estado }), admin);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo, idTipoTela: undefined, idSucursalFiltro: undefined, busqueda: undefined, pagina: 1, limite: 10 });
      expect(resultado.telas.every(t => t.activo === activo)).toBe(true);
    });
    it('PU-T09: filtro administrativo por sucursal conserva asociaciones completas', async () => {
      repo.listar.mockResolvedValue(ok(respuestaPagina([lino])));
      const resultado = await servicio.listarTelas(filtros({ id_sucursal: 1 }), admin);
      expect(resultado.telas.map(t => t.id_tela)).toEqual([1]);
      expect(resultado.telas[0].sucursales).toEqual([matriz, paz]);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined, idTipoTela: undefined, idSucursalFiltro: 1, busqueda: undefined, pagina: 1, limite: 10 });
    });
    it('PU-T10: transmite filtro de tipo al repositorio', async () => {
      await servicio.listarTelas(filtros({ id_tipo_tela: 1 }), admin);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined, idTipoTela: 1, idSucursalFiltro: undefined, busqueda: undefined, pagina: 1, limite: 10 });
    });
    it.each([['PU-T11', '  LINO   ITALIANO ', [1, 2]], ['PU-T12', ' negro ', [2]], ['PU-T13', '3', [3]], ['PU-T14', 'sin coincidencia', []]] as const)('%s: transmite búsqueda %s y conserva respuesta RPC', async (_id, busqueda, ids) => {
      const filas = ids.map(id => [lino, negro, inactiva].find(tela => tela.id_tela === id)!);
      const respuesta = respuestaPagina(filas);
      repo.listar.mockResolvedValue(ok(respuesta));
      const resultado = await servicio.listarTelas(filtros({ busqueda }), admin);
      expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ busqueda, pagina: 1, limite: 10 }));
      expect(resultado).toEqual(respuesta);
    });
    it('PU-T15: segunda página y metadatos', async () => {
      repo.listar.mockResolvedValue(ok(respuestaPagina([inactiva], 2, 2, 3)));
      const resultado = await servicio.listarTelas(filtros({ pagina: 2, limite: 2 }), admin);
      expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ pagina: 2, limite: 2 }));
      expect(resultado.telas.map(t => t.id_tela)).toEqual([3]);
      expect(resultado.paginacion).toEqual({ pagina: 2, limite: 2, total: 3, totalPaginas: 2 });
    });
    it('PU-T16: rechaza respuesta nula y transmite paginación por defecto', async () => {
      repo.listar.mockResolvedValue(ok(null));
      await expect(servicio.listarTelas({} as ConsultarTelasDto, admin)).rejects.toMatchObject({ status: 500 });
      expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ pagina: 1, limite: 10 }));
    });
    it.each([['PU-T17', undefined], ['PU-T18', ['SUCURSALES_CONSULTAR']]] as const)('%s: permisos insuficientes', async (_id, permisos) => {
      await expect(servicio.listarTelas(filtros(), { id_sucursal: 2, permisos })).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-T19: rechaza metadatos de paginación inconsistentes', async () => {
      const respuesta = respuestaPagina([lino]);
      respuesta.paginacion.totalPaginas = 2;
      repo.listar.mockResolvedValue(ok(respuesta));
      await expect(servicio.listarTelas(filtros(), admin)).rejects.toMatchObject({ status: 500 });
    });
    it('PU-T20: error al listar', async () => {
      repo.listar.mockResolvedValue(fallo('XX000'));
      await expect(servicio.listarTelas(filtros(), admin)).rejects.toMatchObject({ status: 500 });
    });
    it('PU-T21: consulta individual administrativa', async () => {
      expect((await servicio.obtenerTela(1, admin)).tela.sucursales).toEqual([matriz, paz]);
      expect(repo.obtenerPorId).toHaveBeenCalledWith(1, { idSucursal: undefined, activo: undefined });
    });
    it('PU-T22: consulta individual limitada a sucursal y estado activo', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(negro));
      expect((await servicio.obtenerTela(2, empleado)).tela.id_tela).toBe(2);
      expect(repo.obtenerPorId).toHaveBeenCalledWith(2, { idSucursal: 2, activo: true });
    });
    it('PU-T23: tela no disponible para el alcance solicitado', async () => {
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

describe('TelasService - alcance y paginación', () => {
  const filtros = { pagina: 1, limite: 10 };
  const usuario = { id_sucursal: 2, permisos: ['TELAS_CONSULTAR'] };
  const global = { ...usuario, permisos: [...usuario.permisos, 'TELAS_CONSULTAR_TODAS', 'TELAS_CONSULTAR_INACTIVAS'] };
  const resultado = { telas: [], paginacion: { pagina: 1, limite: 10, total: 0, totalPaginas: 0 } };
  let repo: { listar: jest.Mock; obtenerPorId: jest.Mock };
  let service: TelasService;
  beforeEach(() => {
    repo = { listar: jest.fn().mockResolvedValue({ data: resultado, error: null }), obtenerPorId: jest.fn().mockResolvedValue({ data: { id_tela: 1, asociaciones: [] }, error: null }) };
    service = new TelasService(repo as unknown as TelasRepository, { validarSucursalActiva: jest.fn() });
  });
  it('limita las telas a la sucursal asignada y al estado activo', async () => {
    await expect(service.listarTelas(filtros, usuario)).resolves.toEqual(resultado);
    expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ idSucursal: 2, activo: true }));
  });
  it('permite alcance global con permisos específicos', async () => {
    await service.listarTelas(filtros, global);
    expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ idSucursal: undefined, activo: undefined }));
  });
  it('separa el filtro solicitado del alcance global', async () => {
    await service.listarTelas({ ...filtros, id_sucursal: 3, busqueda: 'lino', id_tipo_tela: 11, estado: 'INACTIVA' }, global);
    expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: false, idTipoTela: 11, idSucursalFiltro: 3, busqueda: 'lino', pagina: 1, limite: 10 });
  });
  it('rechaza consultar otra sucursal sin permiso global', async () => {
    await expect(service.listarTelas({ ...filtros, id_sucursal: 3 }, usuario)).rejects.toThrow(ForbiddenException);
    expect(repo.listar).not.toHaveBeenCalled();
  });
  it('rechaza inactivas sin permiso correspondiente', async () => {
    await expect(service.listarTelas({ ...filtros, estado: 'INACTIVA' }, usuario)).rejects.toThrow(ForbiddenException);
    expect(repo.listar).not.toHaveBeenCalled();
  });
  it('permite inactivas en la propia sucursal con permiso de estado', async () => {
    await service.listarTelas({ ...filtros, estado: 'INACTIVA' }, { ...usuario, permisos: [...usuario.permisos, 'TELAS_CONSULTAR_INACTIVAS'] });
    expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ idSucursal: 2, activo: false }));
  });
  it('mantiene la restricción de estado aunque el alcance sea global', async () => {
    await service.listarTelas(filtros, { ...usuario, permisos: [...usuario.permisos, 'TELAS_CONSULTAR_TODAS'] });
    expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ idSucursal: undefined, activo: true }));
  });
  it('rechaza permisos ausentes', async () => {
    await expect(service.listarTelas(filtros, { id_sucursal: 2 })).rejects.toThrow(ForbiddenException);
  });
  it('rechaza permiso global sin permiso base', async () => {
    await expect(service.listarTelas(filtros, { ...usuario, permisos: ['TELAS_CONSULTAR_TODAS'] })).rejects.toThrow(ForbiddenException);
  });
  it('rechaza una sucursal inválida sin alcance global', async () => {
    await expect(service.listarTelas(filtros, { ...usuario, id_sucursal: 0 })).rejects.toThrow(ForbiddenException);
  });
  it('conserva el total de una página fuera del rango', async () => {
    const data = { telas: [], paginacion: { pagina: 3, limite: 10, total: 20, totalPaginas: 2 } };
    repo.listar.mockResolvedValue({ data, error: null });
    await expect(service.listarTelas({ ...filtros, pagina: 3 }, global)).resolves.toEqual(data);
  });
  it('no vuelve a filtrar ni paginar los resultados de la RPC', async () => {
    const data = { telas: [{ id_tela: 43 }], paginacion: { pagina: 2, limite: 1, total: 2, totalPaginas: 2 } };
    repo.listar.mockResolvedValue({ data, error: null });
    await expect(service.listarTelas({ pagina: 2, limite: 1 }, global)).resolves.toEqual(data);
    expect(repo.listar).toHaveBeenCalledTimes(1);
  });
  it('rechaza una respuesta RPC inválida', async () => {
    repo.listar.mockResolvedValue({ data: {}, error: null });
    await expect(service.listarTelas(filtros, global)).rejects.toThrow(InternalServerErrorException);
  });
  it('controla un fallo de base de datos', async () => {
    repo.listar.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'DB' } });
    await expect(service.listarTelas(filtros, global)).rejects.toThrow(InternalServerErrorException);
  });
  it('restringe el detalle por sucursal y estado', async () => {
    await service.obtenerTela(1, usuario);
    expect(repo.obtenerPorId).toHaveBeenCalledWith(1, { idSucursal: 2, activo: true });
  });
  it('permite detalle global e inactivo cuando tiene ambos permisos', async () => {
    await service.obtenerTela(1, global);
    expect(repo.obtenerPorId).toHaveBeenCalledWith(1, { idSucursal: undefined, activo: undefined });
  });
  it('no revela telas no disponibles en el alcance autorizado', async () => {
    repo.obtenerPorId.mockResolvedValue({ data: null, error: null });
    await expect(service.obtenerTela(1, usuario)).rejects.toThrow(NotFoundException);
  });
  it('rechaza detalle sin permiso base', async () => {
    await expect(service.obtenerTela(1, { id_sucursal: 2 })).rejects.toThrow(ForbiddenException);
    expect(repo.obtenerPorId).not.toHaveBeenCalled();
  });
});
