import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ConsultaComercialDto } from '../../comercial/consulta-comercial.dto';
export class AbrirCajaDto {
  @IsInt() @Min(1) @Max(2147483647)
  id_sucursal!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999999999.99)
  monto_inicial!: number;
}
export class ConsultarEstadoCajaDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_sucursal?: number;
}
export class CerrarCajaDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999999999.99)
  efectivo_contado!: number;
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsOptional() @IsString() @MaxLength(2000)
  motivo_diferencia?: string | null;
}
export class ConsultarCajasDto extends ConsultaComercialDto {
  @IsOptional() @IsIn(['ABIERTA', 'CERRADA'])
  estado?: 'ABIERTA' | 'CERRADA';
}
