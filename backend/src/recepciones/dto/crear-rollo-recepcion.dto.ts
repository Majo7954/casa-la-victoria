import { Transform } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CrearRolloRecepcionDto {
  @IsInt() @Min(1) @Max(2147483647)
  id_tela!: number;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(9999999999.99)
  metros_iniciales!: number;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(999999999999.99)
  precio_compra_total!: number;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsOptional() @IsString() @MaxLength(150)
  referencia_proveedor?: string | null;
}
