import { Module } from '@nestjs/common';
import { RecepcionesController } from './recepciones.controller';
import { RecepcionesRepository } from './recepciones.repository';
import { RecepcionesService } from './recepciones.service';
import { EtiquetasService } from './etiquetas.service';

@Module({ controllers: [RecepcionesController], providers: [RecepcionesRepository, RecepcionesService, EtiquetasService] })
export class RecepcionesModule {}
