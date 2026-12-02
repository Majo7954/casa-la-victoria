import { IsNumber, Min, Max } from 'class-validator';
export class ActualizarPrecioVentaDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(9999999999.99)
  precio_venta!: number;
}
