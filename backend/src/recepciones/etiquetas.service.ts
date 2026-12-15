import { Injectable } from '@nestjs/common';
import type { Recepcion, RolloRecepcion } from './interfaces/recepcion.interface';

@Injectable()
export class EtiquetasService {
  generar(recepcion: Recepcion, rollo: RolloRecepcion) {
    // Datos alfanumericos para la plantilla imprimible del frontend.
    return {
      id_rollo: rollo.id_rollo,
      codigo_rollo: rollo.codigo_rollo,
      codigo_recepcion: recepcion.codigo_recepcion,
      tela: rollo.tela.nombre,
      color: rollo.tela.color,
      ancho: rollo.tela.ancho,
      metros_iniciales: rollo.metros_iniciales,
      sucursal: recepcion.sucursal.nombre,
      fecha_recepcion: recepcion.fecha_recepcion,
    };
  }
}
