import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
export class RegistrarAjusteDto {
  @IsInt() @Min(1) @Max(2147483647)
  id_rollo!: number;
  @IsInt() @Min(1) @Max(2147483647)
  id_ultimo_movimiento!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9999999999.99)
  metros_fisicos!: number;
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @IsNotEmpty() @MaxLength(2000)
  motivo!: string;
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsString() @MaxLength(2000)
  observaciones?: string | null;
}
