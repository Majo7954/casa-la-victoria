import { Module } from '@nestjs/common';
import { CajasController } from './cajas.controller';
import { CajasService } from './cajas.service';
import { CajasRepository } from './cajas.repository';
@Module({ controllers: [CajasController], providers: [CajasService, CajasRepository] })
export class CajasModule {}
