import { ForbiddenException } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { SucursalesService } from './sucursales.service';
import type { SucursalesRepository } from './sucursales.repository';
import type { Sucursal } from './interfaces/sucursal.interface';
import type { ConsultarSucursalesDto } from './dto/consultar-sucursales.dto';

// Pruebas aisladas: no se instancia Supabase ni se modifica PostgreSQL.
describe('SucursalesService - pruebas unitarias', () => {
  const matriz: Sucursal = {
    id_sucursal: 1, nombre: 'Casa Matriz', direccion: 'Av. San Martín',
    telefono: null, es_matriz: true, activo: true,
    fecha_creacion: '2026-12-01T00:00:00Z',
    fecha_actualizacion: '2026-12-01T00:00:00Z',
  };
  const paz: Sucursal = { ...matriz, id_sucursal: 2, nombre: 'Sucursal La Paz', direccion: 'Av. Arce', es_matriz: false };
  const cruz: Sucursal = { ...paz, id_sucursal: 3, nombre: 'Sucursal Santa Cruz', direccion: 'Av. Banzer', activo: false };
  const admin = { id_sucursal: 1, permisos: ['SUCURSALES_CONSULTAR', 'SUCURSALES_CONSULTAR_TODAS'] };
  const empleado = { id_sucursal: 2, permisos: ['SUCURSALES_CONSULTAR'] };
  const datos = { nombre: paz.nombre, direccion: paz.direccion };
  const filtros = (cambios: Partial<ConsultarSucursalesDto> = {}): ConsultarSucursalesDto => ({ pagina: 1, limite: 10, ...cambios });
  const ok = <T>(data: T) => ({ data, error: null });
  const fallo = (code: string, message: string) => ({ data: null, error: { code, message, details: '', hint: '' } });
  let repo: Record<'listar' | 'obtenerPorId' | 'crear' | 'actualizar' | 'cambiarEstado', jest.Mock>;
  let servicio: SucursalesService;

  beforeEach(() => {
    repo = {
      listar: jest.fn().mockResolvedValue(ok([matriz, paz, cruz])),
      obtenerPorId: jest.fn().mockResolvedValue(ok(paz)),
      crear: jest.fn().mockResolvedValue(ok(paz)),
      actualizar: jest.fn().mockResolvedValue(ok(paz)),
      cambiarEstado: jest.fn().mockResolvedValue(ok({ ...paz, activo: false })),
    };
    servicio = new SucursalesService(repo as unknown as SucursalesRepository);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('Consulta y alcance por permisos', () => {
    it('PU-S01: administrador consulta todas las sucursales', async () => {
      expect(await servicio.listarSucursales(filtros(), admin)).toEqual({ sucursales: [matriz, paz, cruz], paginacion: { pagina: 1, limite: 10, total: 3, totalPaginas: 1 } });
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined });
    });
    it.each([['PU-S02', 'ENCARGADO'], ['PU-S03', 'VENDEDOR']] as const)('%s: %s limita consulta a su sucursal', async (_codigo, _rol) => {
      repo.listar.mockResolvedValue(ok([paz]));
      expect((await servicio.listarSucursales(filtros(), empleado)).sucursales).toEqual([paz]);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: 2, activo: undefined });
    });
    it('PU-S04: búsqueda por nombre normalizado', async () => {
      expect((await servicio.listarSucursales(filtros({ busqueda: '  SUCURSAL   LA PAZ ' }), admin)).sucursales).toEqual([paz]);
    });
    it('PU-S05: búsqueda por dirección', async () => {
      expect((await servicio.listarSucursales(filtros({ busqueda: 'arce' }), admin)).sucursales).toEqual([paz]);
    });
    it('PU-S06: filtro de activas', async () => {
      repo.listar.mockResolvedValue(ok([matriz, paz]));
      expect((await servicio.listarSucursales(filtros({ estado: 'ACTIVA' }), admin)).sucursales).toEqual([matriz, paz]);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: true });
    });
    it('PU-S07: segunda página y metadatos', async () => {
      expect(await servicio.listarSucursales(filtros({ pagina: 2, limite: 2 }), admin)).toEqual({ sucursales: [cruz], paginacion: { pagina: 2, limite: 2, total: 3, totalPaginas: 2 } });
    });
    it('PU-S08: consulta individual existente', async () => {
      expect(await servicio.obtenerSucursal(2, admin)).toEqual({ sucursal: paz });
      expect(repo.obtenerPorId).toHaveBeenCalledWith(2);
    });
    it('PU-S09: consulta inexistente', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(null));
      await expect(servicio.obtenerSucursal(99, admin)).rejects.toMatchObject({ status: 404, message: 'La sucursal no existe' });
    });
    it('PU-S10: rechaza otra sucursal antes de consultar el registro', async () => {
      await expect(servicio.obtenerSucursal(1, empleado)).rejects.toMatchObject({ status: 403 });
      expect(repo.obtenerPorId).not.toHaveBeenCalled();
    });
    it('PU-S25: filtro de inactivas', async () => {
      repo.listar.mockResolvedValue(ok([cruz]));
      expect((await servicio.listarSucursales(filtros({ estado: 'INACTIVA' }), admin)).sucursales).toEqual([cruz]);
      expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: false });
    });
    it('PU-S26: búsqueda sin coincidencias', async () => {
      expect(await servicio.listarSucursales(filtros({ busqueda: 'sin coincidencia' }), admin)).toEqual({ sucursales: [], paginacion: { pagina: 1, limite: 10, total: 0, totalPaginas: 0 } });
    });
    it('PU-S27: respuesta sin datos y valores de paginación por defecto', async () => {
      repo.listar.mockResolvedValue(ok(null));
      expect(await servicio.listarSucursales({} as ConsultarSucursalesDto, admin)).toEqual({ sucursales: [], paginacion: { pagina: 1, limite: 10, total: 0, totalPaginas: 0 } });
    });
    it('PU-S28: permisos ausentes', async () => {
      await expect(servicio.listarSucursales(filtros(), { id_sucursal: 1 })).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-S29: permiso ajeno al módulo', async () => {
      await expect(servicio.listarSucursales(filtros(), { ...admin, permisos: ['TELAS_CONSULTAR'] })).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-S30: sucursal inválida sin alcance global', async () => {
      await expect(servicio.listarSucursales(filtros(), { ...empleado, id_sucursal: -1 })).rejects.toMatchObject({ status: 403 });
      expect(repo.listar).not.toHaveBeenCalled();
    });
    it('PU-S31: encargado consulta su propia sucursal', async () => {
      expect(await servicio.obtenerSucursal(2, empleado)).toEqual({ sucursal: paz });
    });
    it('PU-S32: error al listar sucursales', async () => {
      repo.listar.mockResolvedValue(fallo('XX000', 'Error simulado'));
      await expect(servicio.listarSucursales(filtros(), admin)).rejects.toMatchObject({ status: 500, message: 'No se pudo consultar las sucursales' });
    });
  });

  describe('Registro y actualización', () => {
    it('PU-S11: registro válido sin teléfono', async () => {
      expect(await servicio.crearSucursal(datos)).toEqual({ mensaje: 'Sucursal registrada correctamente', sucursal: paz });
      expect(repo.crear).toHaveBeenCalledWith({ ...datos, telefono: null });
    });
    it('PU-S12: nombre duplicado', async () => {
      repo.crear.mockResolvedValue(fallo('23505', 'duplicate key'));
      await expect(servicio.crearSucursal(datos)).rejects.toMatchObject({ status: 409, message: 'Ya existe una sucursal con el nombre indicado' });
    });
    it('PU-S13: actualización de todos los campos permitidos', async () => {
      const cambios = { nombre: 'Sucursal renovada', direccion: 'Av. Nueva', telefono: null };
      const actualizada = { ...paz, ...cambios };
      repo.actualizar.mockResolvedValue(ok(actualizada));
      expect(await servicio.actualizarSucursal(2, cambios)).toEqual({ mensaje: 'Sucursal modificada correctamente', sucursal: actualizada });
      expect(repo.actualizar).toHaveBeenCalledWith(2, cambios);
    });
    it('PU-S14: actualización vacía', async () => {
      await expect(servicio.actualizarSucursal(2, {})).rejects.toMatchObject({ status: 400 });
      expect(repo.actualizar).not.toHaveBeenCalled();
    });
    it('PU-S15: actualización de sucursal inexistente', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(null));
      await expect(servicio.actualizarSucursal(99, datos)).rejects.toMatchObject({ status: 404 });
      expect(repo.actualizar).not.toHaveBeenCalled();
    });
    it('PU-S24: error inesperado del repositorio', async () => {
      repo.crear.mockResolvedValue(fallo('XX000', 'Error simulado'));
      await expect(servicio.crearSucursal(datos)).rejects.toMatchObject({ status: 500, message: 'No se pudo registrar la sucursal' });
    });
    it('PU-S33: registro con teléfono', async () => {
      await servicio.crearSucursal({ ...datos, telefono: '70000000' });
      expect(repo.crear).toHaveBeenCalledWith({ ...datos, telefono: '70000000' });
    });
    it('PU-S34: registro sin respuesta de datos', async () => {
      repo.crear.mockResolvedValue(ok(null));
      await expect(servicio.crearSucursal(datos)).rejects.toMatchObject({ status: 500, message: 'No se pudo recuperar la sucursal registrada' });
    });
    it('PU-S35: actualización parcial conserva campos omitidos', async () => {
      await servicio.actualizarSucursal(2, { direccion: 'Av. Nueva' });
      expect(repo.actualizar).toHaveBeenCalledWith(2, { direccion: 'Av. Nueva' });
    });
    it('PU-S36: actualización duplicada', async () => {
      repo.actualizar.mockResolvedValue(fallo('23505', 'duplicate key'));
      await expect(servicio.actualizarSucursal(2, { nombre: matriz.nombre })).rejects.toMatchObject({ status: 409 });
    });
    it('PU-S37: actualización sin registro devuelto', async () => {
      repo.actualizar.mockResolvedValue(ok(null));
      await expect(servicio.actualizarSucursal(2, datos)).rejects.toMatchObject({ status: 404 });
    });
    it.each([['PU-S38', '23502'], ['PU-S39', '22001']] as const)('%s: datos inválidos, código %s', async (_codigo, code) => {
      repo.crear.mockResolvedValue(fallo(code, 'Error simulado'));
      await expect(servicio.crearSucursal(datos)).rejects.toMatchObject({ status: 400, message: 'Los datos de la sucursal no son válidos' });
    });
    it('PU-S40: incumplimiento genérico de restricción', async () => {
      repo.crear.mockResolvedValue(fallo('23514', 'chk_sucursal_nombre'));
      await expect(servicio.crearSucursal(datos)).rejects.toMatchObject({ status: 400, message: 'Los datos de la sucursal incumplen una regla de negocio' });
    });
  });

  describe('Cambio de estado y validación interna', () => {
    it('PU-S16: desactivación válida', async () => {
      expect(await servicio.cambiarEstadoSucursal(2, { activo: false })).toEqual({ mensaje: 'Sucursal desactivada correctamente', sucursal: { ...paz, activo: false } });
      expect(repo.cambiarEstado).toHaveBeenCalledWith(2, true, false);
    });
    it('PU-S17: protege Casa Matriz', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(matriz));
      await expect(servicio.cambiarEstadoSucursal(1, { activo: false })).rejects.toMatchObject({ status: 409, message: 'Casa Matriz no puede desactivarse' });
      expect(repo.cambiarEstado).not.toHaveBeenCalled();
    });
    it('PU-S18: conflicto por usuarios activos informado por BD', async () => {
      repo.cambiarEstado.mockResolvedValue(fallo('23514', 'La sucursal tiene usuarios activos asociados.'));
      await expect(servicio.cambiarEstadoSucursal(2, { activo: false })).rejects.toMatchObject({ status: 409, message: 'No se puede desactivar la sucursal porque tiene usuarios activos asociados' });
    });
    it('PU-S19: conflicto por usuarios pendientes informado por BD', async () => {
      repo.cambiarEstado.mockResolvedValue(fallo('23514', 'La sucursal tiene usuarios pendientes de activación.'));
      await expect(servicio.cambiarEstadoSucursal(2, { activo: false })).rejects.toMatchObject({ status: 409, message: 'No se puede desactivar la sucursal porque tiene usuarios pendientes de activación' });
    });
    it('PU-S20: reactivación válida', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(cruz));
      repo.cambiarEstado.mockResolvedValue(ok({ ...cruz, activo: true }));
      expect(await servicio.cambiarEstadoSucursal(3, { activo: true })).toEqual({ mensaje: 'Sucursal reactivada correctamente', sucursal: { ...cruz, activo: true } });
      expect(repo.cambiarEstado).toHaveBeenCalledWith(3, false, true);
    });
    it('PU-S21: rechaza reactivar sucursal ya activa', async () => {
      await expect(servicio.cambiarEstadoSucursal(2, { activo: true })).rejects.toMatchObject({ status: 409, message: 'La sucursal ya se encuentra activa' });
      expect(repo.cambiarEstado).not.toHaveBeenCalled();
    });
    it('PU-S22: validación de sucursal activa', async () => {
      await expect(servicio.validarSucursalActiva(2)).resolves.toBeUndefined();
      expect(repo.obtenerPorId).toHaveBeenCalledWith(2);
    });
    it('PU-S23: validación de sucursal inactiva', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(cruz));
      await expect(servicio.validarSucursalActiva(3)).rejects.toMatchObject({ status: 409, message: 'La sucursal seleccionada no está activa' });
    });
    it('PU-S41: restricción de matriz informada por BD', async () => {
      repo.cambiarEstado.mockResolvedValue(fallo('23514', 'chk_sucursal_matriz_activa'));
      await expect(servicio.cambiarEstadoSucursal(2, { activo: false })).rejects.toMatchObject({ status: 409, message: 'Casa Matriz debe permanecer activa' });
    });
    it('PU-S42: rechaza desactivar sucursal ya inactiva', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(cruz));
      await expect(servicio.cambiarEstadoSucursal(3, { activo: false })).rejects.toMatchObject({ status: 409, message: 'La sucursal ya se encuentra inactiva' });
      expect(repo.cambiarEstado).not.toHaveBeenCalled();
    });
    it('PU-S43: cambio concurrente simulado sin fila actualizada', async () => {
      repo.cambiarEstado.mockResolvedValue(ok(null));
      await expect(servicio.cambiarEstadoSucursal(2, { activo: false })).rejects.toMatchObject({ status: 409, message: 'El estado de la sucursal cambió durante la operación. Intente nuevamente.' });
    });
    it('PU-S44: validación de sucursal inexistente', async () => {
      repo.obtenerPorId.mockResolvedValue(ok(null));
      await expect(servicio.validarSucursalActiva(99)).rejects.toMatchObject({ status: 404 });
    });
    it('PU-S45: error de consulta individual', async () => {
      repo.obtenerPorId.mockResolvedValue(fallo('XX000', 'Error simulado'));
      await expect(servicio.validarSucursalActiva(2)).rejects.toMatchObject({ status: 500, message: 'No se pudo consultar la sucursal' });
    });
  });
});

describe('SucursalesService - alcance de consulta', () => {
  const filtros = { pagina: 1, limite: 10 };
  const sucursal = { id_sucursal: 2, nombre: 'Sucursal', direccion: 'Calle', activo: true };
  const usuario = { id_sucursal: 2, permisos: ['SUCURSALES_CONSULTAR'] };
  const global = { ...usuario, permisos: [...usuario.permisos, 'SUCURSALES_CONSULTAR_TODAS'] };
  let repo: { listar: jest.Mock; obtenerPorId: jest.Mock };
  let service: SucursalesService;
  beforeEach(() => {
    repo = { listar: jest.fn().mockResolvedValue({ data: [sucursal], error: null }), obtenerPorId: jest.fn().mockResolvedValue({ data: sucursal, error: null }) };
    service = new SucursalesService(repo as unknown as SucursalesRepository);
  });
  it('limita el listado a la sucursal asignada', async () => {
    await service.listarSucursales(filtros, usuario);
    expect(repo.listar).toHaveBeenCalledWith({ idSucursal: 2, activo: undefined });
  });
  it('permite el listado global con permiso específico', async () => {
    await service.listarSucursales(filtros, global);
    expect(repo.listar).toHaveBeenCalledWith({ idSucursal: undefined, activo: undefined });
  });
  it('rechaza el listado sin permiso base', async () => {
    await expect(service.listarSucursales(filtros, { ...usuario, permisos: ['SUCURSALES_CONSULTAR_TODAS'] })).rejects.toThrow(ForbiddenException);
    expect(repo.listar).not.toHaveBeenCalled();
  });
  it('rechaza permisos ausentes', async () => {
    await expect(service.listarSucursales(filtros, { id_sucursal: 2 })).rejects.toThrow(ForbiddenException);
  });
  it('rechaza una sucursal asignada inválida', async () => {
    await expect(service.listarSucursales(filtros, { ...usuario, id_sucursal: 0 })).rejects.toThrow(ForbiddenException);
  });
  it('impide consultar otra sucursal por id', async () => {
    await expect(service.obtenerSucursal(3, usuario)).rejects.toThrow(ForbiddenException);
    expect(repo.obtenerPorId).not.toHaveBeenCalled();
  });
  it('permite consultar la sucursal asignada por id', async () => {
    await expect(service.obtenerSucursal(2, usuario)).resolves.toEqual({ sucursal });
    expect(repo.obtenerPorId).toHaveBeenCalledWith(2);
  });
  it('permite consultar otra sucursal con permiso global', async () => {
    await service.obtenerSucursal(3, global);
    expect(repo.obtenerPorId).toHaveBeenCalledWith(3);
  });
});
