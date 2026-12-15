import { Transform } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
export class RegistrarDescarteDto {
  @IsInt() @Min(1) @Max(2147483647)
  id_rollo!: number;
  @IsInt() @Min(1) @Max(2147483647)
  id_ultimo_movimiento!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(9999999999.99)
  metros_descartados!: number;
  @IsInt() @Min(1) @Max(2147483647)
  id_motivo_descarte!: number;
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsString() @MaxLength(2000)
  descripcion?: string | null;
}
