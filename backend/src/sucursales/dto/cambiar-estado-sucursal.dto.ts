import { IsBoolean } from 'class-validator';

export class CambiarEstadoSucursalDto {
  @IsBoolean()
  activo!: boolean;
}