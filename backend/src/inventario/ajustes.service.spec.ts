import { BadRequestException, ConflictException, ForbiddenException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { AjustesService } from './ajustes.service';
import { InventarioService } from './inventario.service';
import type { InventarioRepository } from './inventario.repository';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
const dto = { id_rollo: 15, id_ultimo_movimiento: 32, metros_fisicos: 52, motivo: 'Control' };
const usuario: UsuarioAutenticado = { id_usuario: 'u', nombres: 'A', apellidos: 'B', id_rol: 2, id_sucursal: 1, permisos: ['INVENTARIO_AJUSTAR'] };
describe('AjustesService', () => {
  const repo = { registrarAjuste: jest.fn() };
  let s: AjustesService;
  beforeEach(() => { jest.resetAllMocks(); const r = repo as unknown as InventarioRepository; s = new AjustesService(r, new InventarioService(r)); });
  it('utiliza identidad autenticada y devuelve movimiento', async () => { const data = { id_movimiento: 99, saldo_resultante: 50 }; repo.registrarAjuste.mockResolvedValue({ data, error: null }); expect((await s.registrar(dto, usuario)).movimiento).toEqual(data); expect(repo.registrarAjuste).toHaveBeenCalledWith(dto, 'u'); });
  it('deniega usuario sin permiso antes de llamar a la RPC', async () => { await expect(s.registrar(dto, { ...usuario, permisos: [] })).rejects.toBeInstanceOf(ForbiddenException); expect(repo.registrarAjuste).not.toHaveBeenCalled(); });
  it.each([['22023', BadRequestException], ['42501', ForbiddenException], ['P0002', NotFoundException], ['23514', ConflictException], ['40001', ConflictException], ['40P01', ConflictException], ['PT409', ConflictException]])('mapea error %s', async (code, tipoError) => { repo.registrarAjuste.mockResolvedValue({ data: null, error: { code } }); await expect(s.registrar(dto, usuario)).rejects.toBeInstanceOf(tipoError); });
  it('rechaza respuesta sin movimiento', async () => { repo.registrarAjuste.mockResolvedValue({ data: null, error: null }); await expect(s.registrar(dto, usuario)).rejects.toBeInstanceOf(InternalServerErrorException); });
});
