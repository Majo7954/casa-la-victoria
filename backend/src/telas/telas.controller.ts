import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import { Permisos } from '../auth/decorators/permisos.decorator';
import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';
import { TelasService } from './telas.service';
import { CrearTelaDto } from './dto/crear-tela.dto';
import { ActualizarTelaDto } from './dto/actualizar-tela.dto';
import { ConsultarTelasDto } from './dto/consultar-telas.dto';
import { CambiarEstadoTelaDto } from './dto/cambiar-estado-tela.dto';
import { ActualizarPrecioVentaDto } from './dto/actualizar-precio-venta.dto';

@Controller('telas')
export class TelasController {
  constructor(private readonly service: TelasService) {}

  @Permisos('TELAS_CONSULTAR')
  @Get()
  listar(@Query() filtros: ConsultarTelasDto, @Req() request: AuthenticatedRequest) {
    if (!request.usuario) throw new UnauthorizedException('Se requiere autenticación');
    return this.service.listarTelas(filtros, request.usuario);
  }

  @Permisos('TELAS_CONSULTAR')
  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    if (!request.usuario) throw new UnauthorizedException('Se requiere autenticación');
    return this.service.obtenerTela(id, request.usuario);
  }

  @Permisos('TELAS_GESTIONAR', 'TELAS_MODIFICAR_PRECIO_VENTA')
  @Post()
  crear(@Body() dto: CrearTelaDto) { return this.service.crearTela(dto); }

  @Permisos('TELAS_GESTIONAR')
  @Patch(':id')
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarTelaDto) { return this.service.actualizarTela(id, dto); }

  @Permisos('TELAS_CAMBIAR_ESTADO')
  @Patch(':id/estado')
  cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() dto: CambiarEstadoTelaDto) { return this.service.cambiarEstadoTela(id, dto); }

  @Permisos('TELAS_MODIFICAR_PRECIO_VENTA')
  @Patch(':id/precio-venta')
  cambiarPrecio(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarPrecioVentaDto) { return this.service.actualizarPrecioVenta(id, dto); }
}
