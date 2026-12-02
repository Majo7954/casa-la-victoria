import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { TiposTelaRepository } from './tipos-tela.repository';
import { CrearTipoTelaDto } from './dto/crear-tipo-tela.dto';

@Injectable()
export class TiposTelaService {
  private readonly logger = new Logger(TiposTelaService.name);
  constructor(private readonly repository: TiposTelaRepository) {}

  async listarTiposTela() {
    const { data, error } = await this.repository.listar();
    if (error) {
      this.logger.error(error.message);
      throw new InternalServerErrorException('No se pudieron consultar los tipos de tela');
    }
    return { tipos_tela: data ?? [] };
  }

  async crearTipoTela(dto: CrearTipoTelaDto) {
    const { data, error } = await this.repository.crear(dto.nombre);
    if (error) {
      if (error.code === '23505') throw new ConflictException('Ya existe un tipo de tela con el nombre indicado');
      if (['23514', '23502', '22001'].includes(error.code)) throw new BadRequestException('El nombre del tipo de tela no es válido');
      this.logger.error(error.message);
      throw new InternalServerErrorException('No se pudo registrar el tipo de tela');
    }
    if (!data) throw new InternalServerErrorException('No se pudo recuperar el tipo de tela registrado');
    return { mensaje: 'Tipo de tela registrado correctamente', tipo_tela: data };
  }
}
