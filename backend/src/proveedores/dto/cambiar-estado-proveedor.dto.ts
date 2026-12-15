import { IsBoolean } from 'class-validator';

export class CambiarEstadoProveedorDto {
  @IsBoolean()
  activo!: boolean;
}
