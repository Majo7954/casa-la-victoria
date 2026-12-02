import { Body, Controller, Get, Post } from '@nestjs/common';
import { Permisos } from '../auth/decorators/permisos.decorator';
import { CrearTipoTelaDto } from './dto/crear-tipo-tela.dto';
import { TiposTelaService } from './tipos-tela.service';

@Controller('tipos-tela')
export class TiposTelaController {
  constructor(private readonly service: TiposTelaService) {}

  @Permisos('TELAS_CONSULTAR')
  @Get()
  listar() { return this.service.listarTiposTela(); }

  @Permisos('TELAS_GESTIONAR')
  @Post()
  crear(@Body() dto: CrearTipoTelaDto) { return this.service.crearTipoTela(dto); }
}
