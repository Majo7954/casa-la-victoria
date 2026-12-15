import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Permisos } from '../auth/decorators/permisos.decorator';
import { ProveedoresService } from './proveedores.service';
import { CrearProveedorDto } from './dto/crear-proveedor.dto';
import { ActualizarProveedorDto } from './dto/actualizar-proveedor.dto';
import { CambiarEstadoProveedorDto } from './dto/cambiar-estado-proveedor.dto';
import { ConsultarProveedoresDto } from './dto/consultar-proveedores.dto';

@Controller('proveedores')
export class ProveedoresController {
  constructor(private readonly proveedoresService: ProveedoresService) {}

  @Permisos('PROVEEDORES_CONSULTAR')
  @Get()
  listar(@Query() filtros: ConsultarProveedoresDto) {
    return this.proveedoresService.listarProveedores(filtros);
  }

  @Permisos('PROVEEDORES_CONSULTAR')
  @Get(':id')
  obtenerProveedor(@Param('id', ParseIntPipe) id: number) {
    return this.proveedoresService.obtenerProveedor(id);
  }

  @Permisos('PROVEEDORES_GESTIONAR')
  @Post()
  crear(@Body() dto: CrearProveedorDto) {
    return this.proveedoresService.crearProveedor(dto);
  }

  @Permisos('PROVEEDORES_GESTIONAR')
  @Patch(':id')
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarProveedorDto) {
    return this.proveedoresService.actualizarProveedor(id, dto);
  }

  @Permisos('PROVEEDORES_CAMBIAR_ESTADO')
  @Patch(':id/estado')
  cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() dto: CambiarEstadoProveedorDto) {
    return this.proveedoresService.cambiarEstadoProveedor(id, dto);
  }
}
