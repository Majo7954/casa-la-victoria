import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Permisos } from '../auth/decorators/permisos.decorator';
import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';
import { CrearRecepcionDto } from './dto/crear-recepcion.dto';
import { ConsultarRecepcionesDto } from './dto/consultar-recepciones.dto';
import { ConsultarCatalogoTelasDto } from './dto/consultar-catalogo-telas.dto';
import { RecepcionesService } from './recepciones.service';

@Controller('recepciones')
export class RecepcionesController {
  constructor(private readonly service: RecepcionesService) {}

  @Permisos('RECEPCIONES_CONSULTAR') @Get()
  listar(@Query() filtros: ConsultarRecepcionesDto, @Req() req: AuthenticatedRequest) { return this.service.listar(filtros, req.usuario); }

  @Permisos('RECEPCIONES_REGISTRAR', 'PRECIOS_COMPRA_REGISTRAR') @Get('catalogo-telas')
  catalogoTelas(@Query() filtros: ConsultarCatalogoTelasDto, @Req() req: AuthenticatedRequest) { return this.service.catalogoTelas(filtros, req.usuario); }

  @Permisos('ROLLOS_GENERAR_ETIQUETA') @Get('rollos/:id/etiqueta')
  etiqueta(@Param('id', ParseIntPipe) id: number, @Req() req: AuthenticatedRequest) { return this.service.obtenerEtiqueta(id, req.usuario); }

  @Permisos('ROLLOS_GENERAR_ETIQUETA') @Get(':id/etiquetas')
  etiquetas(@Param('id', ParseIntPipe) id: number, @Req() req: AuthenticatedRequest) { return this.service.obtenerEtiquetas(id, req.usuario); }

  @Permisos('RECEPCIONES_CONSULTAR') @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number, @Req() req: AuthenticatedRequest) { return this.service.obtener(id, req.usuario); }

  @Permisos('RECEPCIONES_REGISTRAR', 'PRECIOS_COMPRA_REGISTRAR') @Post()
  registrar(@Body() dto: CrearRecepcionDto, @Req() req: AuthenticatedRequest) { return this.service.registrar(dto, req.usuario); }
}
