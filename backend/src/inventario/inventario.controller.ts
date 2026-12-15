import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Permisos } from '../auth/decorators/permisos.decorator';
import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';
import { InventarioService } from './inventario.service';
import { AjustesService } from './ajustes.service';
import { DescartesService } from './descartes.service';
import { ConsultarExistenciasDto } from './dto/consultar-existencias.dto';
import { ConsultarRollosDto } from './dto/consultar-rollos.dto';
import { ConsultarMovimientosDto } from './dto/consultar-movimientos.dto';
import { RegistrarAjusteDto } from './dto/registrar-ajuste.dto';
import { RegistrarDescarteDto } from './dto/registrar-descarte.dto';
@Controller('inventario')
export class InventarioController {
  constructor(private readonly service: InventarioService, private readonly ajustes: AjustesService, private readonly descartes: DescartesService) {}
  @Permisos('EXISTENCIAS_CONSULTAR') @Get('existencias')
  existencias(@Query() f: ConsultarExistenciasDto, @Req() req: AuthenticatedRequest) { return this.service.consultarExistencias(f, req.usuario); }
  @Permisos('EXISTENCIAS_CONSULTAR') @Get('rollos')
  rollos(@Query() f: ConsultarRollosDto, @Req() req: AuthenticatedRequest) { return this.service.consultarRollos(f, req.usuario); }
  @Permisos('MOVIMIENTOS_CONSULTAR') @Get('rollos/:id/movimientos')
  movimientosRollo(@Param('id', ParseIntPipe) id: number, @Query() f: ConsultarMovimientosDto, @Req() req: AuthenticatedRequest) { return this.service.consultarMovimientos(f, req.usuario, id); }
  @Permisos('EXISTENCIAS_CONSULTAR') @Get('rollos/:id')
  rollo(@Param('id', ParseIntPipe) id: number, @Req() req: AuthenticatedRequest) { return this.service.obtenerRollo(id, req.usuario); }
  @Permisos('MOVIMIENTOS_CONSULTAR') @Get('movimientos')
  movimientos(@Query() f: ConsultarMovimientosDto, @Req() req: AuthenticatedRequest) { return this.service.consultarMovimientos(f, req.usuario); }
  @Permisos('INVENTARIO_AJUSTAR') @Post('ajustes')
  registrarAjuste(@Body() dto: RegistrarAjusteDto, @Req() req: AuthenticatedRequest) { return this.ajustes.registrar(dto, req.usuario); }
  @Permisos('INVENTARIO_DESCARTAR') @Post('descartes')
  registrarDescarte(@Body() dto: RegistrarDescarteDto, @Req() req: AuthenticatedRequest) { return this.descartes.registrar(dto, req.usuario); }
  @Permisos('INVENTARIO_DESCARTAR') @Get('motivos-descarte')
  motivos(@Req() req: AuthenticatedRequest) { return this.service.motivosDescarte(req.usuario); }
}
