
import { Transform, Type } from 'class-transformer';

import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// ============================================================
// CASA LA VICTORIA
// DTO: CONSULTA DE USUARIOS
// ============================================================

export class ConsultarUsuariosDto {
  // ==========================================================
  // 1. PAGINACIÓN
  // ==========================================================

  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite: number = 10;

  // ==========================================================
  // 2. BÚSQUEDA GENERAL
  // ==========================================================

  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }

    const limpio = value.trim();

    return limpio === '' ? undefined : limpio;
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  busqueda?: string;

  // ==========================================================
  // 3. FILTRO POR ROL
  // ==========================================================

  @IsOptional()
  @IsIn([
    'ADMINISTRADOR',
    'ENCARGADO',
    'VENDEDOR',
  ])
  codigo_rol?:
    | 'ADMINISTRADOR'
    | 'ENCARGADO'
    | 'VENDEDOR';

  // ==========================================================
  // 4. FILTRO POR SUCURSAL
  // ==========================================================

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  id_sucursal?: number;

  // ==========================================================
  // 5. FILTRO POR ESTADO
  // ==========================================================

  @IsOptional()
  @IsIn([
    'ACTIVO',
    'INACTIVO',
    'PENDIENTE_ACTIVACION',
  ])
  estado?:
    | 'ACTIVO'
    | 'INACTIVO'
    | 'PENDIENTE_ACTIVACION';
}
