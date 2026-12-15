import { IsIn, IsOptional } from 'class-validator';
import { ConsultarExistenciasDto } from './consultar-existencias.dto';
export class ConsultarRollosDto extends ConsultarExistenciasDto {
  @IsOptional() @IsIn(['DISPONIBLE', 'AGOTADO', 'TODOS'])
  estado?: 'DISPONIBLE' | 'AGOTADO' | 'TODOS';
}
