import { ForbiddenException } from '@nestjs/common';
import type { UsuarioAutenticado } from './interfaces/authenticated-request.interface';

export type UsuarioConsulta = Pick<UsuarioAutenticado, 'id_sucursal' | 'permisos'>;

export function validarPermisoConsulta(usuario: UsuarioConsulta, permiso: string): readonly string[] {
  if (!Array.isArray(usuario.permisos) || !usuario.permisos.includes(permiso)) {
    throw new ForbiddenException('No tiene autorización para realizar esta operación');
  }
  return usuario.permisos;
}

export function determinarSucursalAutorizada(
  usuario: UsuarioConsulta,
  permisoConsulta: string,
  permisoGlobal: string,
): number | undefined {
  const permisos = validarPermisoConsulta(usuario, permisoConsulta);
  if (permisos.includes(permisoGlobal)) return undefined;
  if (!Number.isInteger(usuario.id_sucursal) || usuario.id_sucursal <= 0) {
    throw new ForbiddenException('El usuario no tiene una sucursal autorizada');
  }
  return usuario.id_sucursal;
}
