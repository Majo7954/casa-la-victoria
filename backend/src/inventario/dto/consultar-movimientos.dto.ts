import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
export class ConsultarMovimientosDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_sucursal?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_rollo?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_tela?: number;
  @IsOptional() @IsIn(['RECEPCION','AJUSTE_POSITIVO','AJUSTE_NEGATIVO','DESCARTE','VENTA'])
  tipo_movimiento?: string;
  @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha_desde?: string;
  @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha_hasta?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000)
  pagina = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limite = 10;
}
