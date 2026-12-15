import { Transform, Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
export class ConsultaComercialDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_sucursal?: number;
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MaxLength(40) @Matches(/^[a-zA-Z0-9-]*$/)
  busqueda?: string;
  @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha_desde?: string;
  @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha_hasta?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000)
  pagina = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limite = 10;
}
