import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { ConsultaComercialDto } from '../../comercial/consulta-comercial.dto';
export class DetalleVentaDto {
  @IsInt() @Min(1) @Max(2147483647)
  id_rollo!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(9999999999.99)
  metros_vendidos!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(999999999999.99)
  precio_venta_metro!: number;
}
export class PagoVentaDto {
  @IsIn(['EFECTIVO', 'QR'])
  metodo_pago!: 'EFECTIVO' | 'QR';
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(999999999999.99)
  monto!: number;
}
export class CrearVentaDto {
  @IsInt() @Min(1) @Max(2147483647)
  id_caja!: number;
  @IsUUID()
  id_solicitud!: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsOptional() @IsString() @MaxLength(150)
  referencia_cliente?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsObject({ each: true })
  @ValidateNested({ each: true }) @Type(() => DetalleVentaDto)
  detalles!: DetalleVentaDto[];
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(2) @IsObject({ each: true })
  @ValidateNested({ each: true }) @Type(() => PagoVentaDto)
  pagos!: PagoVentaDto[];
}
export class ConsultarVentasDto extends ConsultaComercialDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647)
  id_caja?: number;
}
