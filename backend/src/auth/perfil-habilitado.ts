import { InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import type { SupabaseService } from '../supabase/supabase.service';

function obtenerRelacionUnica<T>(
  valor: T | T[] | null,
): T | null {
  if (valor === null) {
    return null;
  }

  if (Array.isArray(valor)) {
    return valor.length === 1
      ? valor[0]
      : null;
  }

  return valor;
}

// ============================================================
// 3. CONSULTAR PERFIL HABILITADO
// ============================================================

export async function consultarPerfilHabilitado(
  supabaseService: SupabaseService,
  idUsuario: string,
) {
  const supabase = supabaseService.getClient();

  const { data: perfil, error: errorPerfil } =
    await supabase
      .from('usuarios')
      .select(`
        id_usuario,
        nombres,
        apellidos,
        id_rol,
        id_sucursal,
        activo,
        fecha_activacion,
        roles (
          codigo,
          nombre
        ),
        sucursales (
          id_sucursal,
          nombre,
          activo
        )
      `)
      .eq('id_usuario', idUsuario)
      .maybeSingle();

  if (errorPerfil) {
    throw new InternalServerErrorException(
      'No se pudo verificar el perfil del usuario',
    );
  }

  if (!perfil) {
    throw new UnauthorizedException(
      'La cuenta no tiene acceso habilitado',
    );
  }

  // Supabase puede tipar las relaciones
  // como arreglos de objetos.
  const rol = obtenerRelacionUnica(
    perfil.roles,
  );

  const sucursal = obtenerRelacionUnica(
    perfil.sucursales,
  );

  if (
    !perfil.activo ||
    !perfil.fecha_activacion ||
    !perfil.id_rol ||
    !perfil.id_sucursal ||
    !rol
  ) {
    throw new UnauthorizedException(
      'La cuenta no tiene acceso habilitado',
    );
  }

  if (!perfil.nombres?.trim() || !perfil.apellidos?.trim()) {
    throw new UnauthorizedException(
      'El perfil del usuario está incompleto',
    );
  }

  if (!sucursal?.activo) {
    throw new UnauthorizedException(
      'La sucursal asignada no está habilitada',
    );
  }

  // Devolvemos el perfil con relaciones
  // normalizadas como objetos individuales.
  return {
    id_usuario: perfil.id_usuario,
    nombres: perfil.nombres,
    apellidos: perfil.apellidos,
    id_rol: perfil.id_rol,
    id_sucursal: perfil.id_sucursal,
    roles: rol,
    sucursales: sucursal,
  };
}

