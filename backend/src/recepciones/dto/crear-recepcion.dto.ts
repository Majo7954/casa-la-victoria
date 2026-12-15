import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { CrearRolloRecepcionDto } from './crear-rollo-recepcion.dto';

export class CrearRecepcionDto {
  @IsInt() @Min(1) @Max(2147483647)
  id_proveedor!: number;

  @IsInt() @Min(1) @Max(2147483647)
  id_sucursal!: number;

  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha_recepcion!: string;

  @IsUUID()
  id_solicitud!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsOptional() @IsString() @MaxLength(150)
  referencia_compra?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsOptional() @IsString() @MaxLength(2000)
  observaciones?: string | null;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500)
  @ValidateNested({ each: true }) @Type(() => CrearRolloRecepcionDto)
  rollos!: CrearRolloRecepcionDto[];
}
