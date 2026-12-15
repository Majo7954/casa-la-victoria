import { BadRequestException, ConflictException, ForbiddenException, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { determinarSucursalAutorizada } from '../auth/alcance-consulta';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';

export type ErrorBD = { code: string; message?: string };
export function alcanceComercial(usuario: UsuarioAutenticado, permiso: string, solicitada?: number, permisoGlobal = 'SUCURSALES_CONSULTAR_TODAS') {
  const autorizada = determinarSucursalAutorizada(usuario, permiso, permisoGlobal);
  if (autorizada !== undefined && solicitada !== undefined && autorizada !== solicitada) {
    throw new ForbiddenException('Sucursal fuera del alcance autorizado');
  }
  return autorizada ?? solicitada;
}
export function validarId(id: number) {
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new BadRequestException('Identificador inválido');
}
export function validarFechas(f: { fecha_desde?: string; fecha_hasta?: string }) {
  if (f.fecha_desde && f.fecha_hasta && f.fecha_desde > f.fecha_hasta) throw new BadRequestException('Rango de fechas inválido');
}
export function paginacion(f: { pagina?: number; limite?: number }, total: number) {
  const pagina = f.pagina ?? 1, limite = f.limite ?? 10;
  return { pagina, limite, total, totalPaginas: Math.ceil(total / limite) };
}
export function manejarErrorComercial(error: ErrorBD, operacion: string, logger: Logger): never {
  if (['22023', '22003', '22001', '22P02', '23502'].includes(error.code)) {
    throw new BadRequestException('Los datos de la operación no son válidos. Verifique cantidades, importes y justificación.');
  }
  if (error.code === '42501') throw new ForbiddenException('No tiene autorización para realizar esta operación');
  if (error.code === 'P0002') throw new NotFoundException('El registro no existe o no está disponible');
  if (error.code === 'PT409') throw new ConflictException('La operación presenta un conflicto. Actualice la caja, las existencias y los precios antes de confirmar.');
  if (['40001', '40P01'].includes(error.code)) throw new ConflictException('Conflicto de concurrencia. Intente nuevamente con la misma solicitud.');
  if (error.code === '23505') throw new ConflictException('Ya existe una operación con los datos indicados. Verifique si hay una caja abierta o una solicitud registrada.');
  if (['23514', '23503'].includes(error.code)) throw new ConflictException('La operación no cumple las condiciones de caja, ventas o existencias');
  logger.error(`Error al ${operacion}: ${error.code}`);
  throw new InternalServerErrorException(`No se pudo ${operacion}`);
}
