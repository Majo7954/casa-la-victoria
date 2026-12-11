import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';

import { Permisos } from '../auth/decorators/permisos.decorator';

import type {
  AuthenticatedRequest,
} from '../auth/interfaces/authenticated-request.interface';

import { SucursalesService } from './sucursales.service';

import { CrearSucursalDto } from './dto/crear-sucursal.dto';
import { ActualizarSucursalDto } from './dto/actualizar-sucursal.dto';
import { CambiarEstadoSucursalDto } from './dto/cambiar-estado-sucursal.dto';
import { ConsultarSucursalesDto } from './dto/consultar-sucursales.dto';

@Controller('sucursales')
export class SucursalesController {
  constructor(
    private readonly sucursalesService: SucursalesService,
  ) {}

  // ============================================================
  // 1. CONSULTAR SUCURSALES
  // ============================================================

  @Permisos('SUCURSALES_CONSULTAR')
  @Get()
  listar(
    @Query() filtros: ConsultarSucursalesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!request.usuario) {
      throw new UnauthorizedException(
        'Se requiere autenticación',
      );
    }

    return this.sucursalesService.listarSucursales(
      filtros,
      request.usuario,
    );
  }

  // ============================================================
  // 2. CONSULTAR UNA SUCURSAL POR ID
  // ============================================================

  @Permisos('SUCURSALES_CONSULTAR')
  @Get(':id')
  obtenerSucursal(
    @Param('id', ParseIntPipe)
    id: number,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!request.usuario) {
      throw new UnauthorizedException(
        'Se requiere autenticación',
      );
    }

    return this.sucursalesService.obtenerSucursal(
      id,
      request.usuario,
    );
  }

  // ============================================================
  // 3. REGISTRAR SUCURSAL
  // ============================================================

  @Permisos('SUCURSALES_GESTIONAR')
  @Post()
  crear(
    @Body() dto: CrearSucursalDto,
  ) {
    return this.sucursalesService.crearSucursal(
      dto,
    );
  }

  // ============================================================
  // 4. MODIFICAR SUCURSAL
  // ============================================================

  @Permisos('SUCURSALES_GESTIONAR')
  @Patch(':id')
  actualizar(
    @Param('id', ParseIntPipe)
    id: number,
    @Body() dto: ActualizarSucursalDto,
  ) {
    return this.sucursalesService.actualizarSucursal(
      id,
      dto,
    );
  }

  // ============================================================
  // 5. CAMBIAR ESTADO DE SUCURSAL
  // ============================================================

  @Permisos('SUCURSALES_GESTIONAR')
  @Patch(':id/estado')
  cambiarEstado(
    @Param('id', ParseIntPipe)
    id: number,
    @Body() dto: CambiarEstadoSucursalDto,
  ) {
    return this.sucursalesService.cambiarEstadoSucursal(
      id,
      dto,
    );
  }
}