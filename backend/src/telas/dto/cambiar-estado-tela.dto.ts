import { IsBoolean } from 'class-validator';
export class CambiarEstadoTelaDto {
  @IsBoolean()
  activo!: boolean;
}
