import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Permisos } from '../auth/decorators/permisos.decorator';
import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';
import { CajasService } from './cajas.service';
import { AbrirCajaDto, CerrarCajaDto, ConsultarCajasDto, ConsultarEstadoCajaDto } from './dto/cajas.dto';
@Controller('cajas')
export class CajasController {
  constructor(private readonly service: CajasService) {}
  @Permisos('CAJAS_ABRIR') @Post('abrir')
  abrir(@Body() dto: AbrirCajaDto, @Req() req: AuthenticatedRequest) { return this.service.abrir(dto, req.usuario); }
  @Permisos('CAJAS_CONSULTAR_ESTADO') @Get('estado')
  estado(@Query() dto: ConsultarEstadoCajaDto, @Req() req: AuthenticatedRequest) { return this.service.estado(dto, req.usuario); }
  @Permisos('CAJAS_CONSULTAR_RESUMEN') @Get(':id/resumen')
  resumen(@Param('id', ParseIntPipe) id: number, @Req() req: AuthenticatedRequest) { return this.service.resumen(id, req.usuario); }
  @Permisos('CAJAS_CERRAR') @Post(':id/cerrar')
  cerrar(@Param('id', ParseIntPipe) id: number, @Body() dto: CerrarCajaDto, @Req() req: AuthenticatedRequest) { return this.service.cerrar(id, dto, req.usuario); }
  @Permisos('CAJAS_CONSULTAR_HISTORIAL') @Get()
  listar(@Query() f: ConsultarCajasDto, @Req() req: AuthenticatedRequest) { return this.service.listar(f, req.usuario); }
  @Permisos('CAJAS_CONSULTAR_HISTORIAL') @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number, @Req() req: AuthenticatedRequest) { return this.service.obtener(id, req.usuario); }
}
