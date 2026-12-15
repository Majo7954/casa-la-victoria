import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
export class ConsultarExistenciasDto {
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim() : value) @IsString() @MaxLength(150)
  busqueda?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_sucursal?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_tela?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_tipo_tela?: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000)
  pagina = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limite = 10;
}
