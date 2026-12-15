import { Module } from '@nestjs/common';
import { InventarioController } from './inventario.controller';
import { InventarioRepository } from './inventario.repository';
import { InventarioService } from './inventario.service';
import { AjustesService } from './ajustes.service';
import { DescartesService } from './descartes.service';
@Module({ controllers: [InventarioController], providers: [InventarioRepository, InventarioService, AjustesService, DescartesService], exports: [InventarioService] })
export class InventarioModule {}
