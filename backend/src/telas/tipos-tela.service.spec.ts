import { Logger } from '@nestjs/common';
import { TiposTelaService } from './tipos-tela.service';
import type { TiposTelaRepository } from './tipos-tela.repository';
import type { TipoTela } from './interfaces/tela.interface';

describe('TiposTelaService - pruebas unitarias', () => {
  const tipo: TipoTela = { id_tipo_tela: 1, nombre: 'Lino', fecha_creacion: '2026-12-01T00:00:00Z' };
  const dto = { nombre: 'Lino' };
  const ok = <T>(data: T) => ({ data, error: null });
  const fallo = (code: string) => ({ data: null, error: { code, message: 'Error simulado', details: '', hint: '' } });
  let repo: Record<'listar' | 'crear', jest.Mock>;
  let servicio: TiposTelaService;

  beforeEach(() => {
    repo = {
      listar: jest.fn().mockResolvedValue(ok([tipo])),
      crear: jest.fn().mockResolvedValue(ok(tipo)),
    };
    servicio = new TiposTelaService(repo as unknown as TiposTelaRepository);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('Consulta de tipos', () => {
    it('PU-TT01: consulta con registros', async () => {
      expect(await servicio.listarTiposTela()).toEqual({ tipos_tela: [tipo] });
      expect(repo.listar).toHaveBeenCalledTimes(1);
    });
    it('PU-TT02: consulta con lista vacía', async () => {
      repo.listar.mockResolvedValue(ok([]));
      expect(await servicio.listarTiposTela()).toEqual({ tipos_tela: [] });
    });
    it('PU-TT03: consulta con datos nulos', async () => {
      repo.listar.mockResolvedValue(ok(null));
      expect(await servicio.listarTiposTela()).toEqual({ tipos_tela: [] });
    });
    it('PU-TT04: error al consultar', async () => {
      repo.listar.mockResolvedValue(fallo('XX000'));
      await expect(servicio.listarTiposTela()).rejects.toMatchObject({ status: 500, message: 'No se pudieron consultar los tipos de tela' });
    });
  });

  describe('Registro de tipos', () => {
    it('PU-TT05: registro válido', async () => {
      expect(await servicio.crearTipoTela(dto)).toEqual({ mensaje: 'Tipo de tela registrado correctamente', tipo_tela: tipo });
      expect(repo.crear).toHaveBeenCalledTimes(1);
      expect(repo.crear).toHaveBeenCalledWith(dto.nombre);
    });
    it('PU-TT06: nombre duplicado', async () => {
      repo.crear.mockResolvedValue(fallo('23505'));
      await expect(servicio.crearTipoTela(dto)).rejects.toMatchObject({ status: 409, message: 'Ya existe un tipo de tela con el nombre indicado' });
    });
    it.each([
      ['PU-TT07', '23514', 'incumplimiento de restricción'],
      ['PU-TT08', '23502', 'campo obligatorio nulo'],
      ['PU-TT09', '22001', 'longitud excedida'],
    ])('%s: %s - %s', async (_id, codigo) => {
      repo.crear.mockResolvedValue(fallo(codigo));
      await expect(servicio.crearTipoTela(dto)).rejects.toMatchObject({ status: 400, message: 'El nombre del tipo de tela no es válido' });
    });
    it('PU-TT10: error inesperado al registrar', async () => {
      repo.crear.mockResolvedValue(fallo('XX000'));
      await expect(servicio.crearTipoTela(dto)).rejects.toMatchObject({ status: 500, message: 'No se pudo registrar el tipo de tela' });
    });
    it('PU-TT11: registro sin datos devueltos', async () => {
      repo.crear.mockResolvedValue(ok(null));
      await expect(servicio.crearTipoTela(dto)).rejects.toMatchObject({ status: 500, message: 'No se pudo recuperar el tipo de tela registrado' });
    });
  });
});
