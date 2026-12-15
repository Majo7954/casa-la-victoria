import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Permisos } from '../auth/decorators/permisos.decorator';
import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';
import { VentasService } from './ventas.service';
import { ConsultarVentasDto, CrearVentaDto } from './dto/ventas.dto';
@Controller('ventas')
export class VentasController {
  constructor(private readonly service: VentasService) {}
  @Permisos('VENTAS_REGISTRAR') @Post()
  registrar(@Body() dto: CrearVentaDto, @Req() req: AuthenticatedRequest) { return this.service.registrar(dto, req.usuario); }
  // PermissionsGuard exige todos los permisos decorados, no una disyunción.
  // El permiso común se complementa en el servicio con TODAS o SUCURSAL.
  @Permisos('VENTAS_CONSULTAR_TOTALES') @Get()
  listar(@Query() f: ConsultarVentasDto, @Req() req: AuthenticatedRequest) { return this.service.listar(f, req.usuario); }
  @Permisos('VENTAS_CONSULTAR_TOTALES') @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number, @Req() req: AuthenticatedRequest) { return this.service.obtener(id, req.usuario); }
}
