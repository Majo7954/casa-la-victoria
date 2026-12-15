import { EtiquetasService } from './etiquetas.service';
import type { Recepcion, RolloRecepcion } from './interfaces/recepcion.interface';

describe('EtiquetasService', () => {
  it('genera únicamente datos alfanuméricos de identificación', () => {
    const r = { codigo_recepcion: 'REC-000001', sucursal: { nombre: 'Matriz' }, fecha_recepcion: '2026-12-15' } as Recepcion;
    const rollo = { id_rollo: 1, codigo_rollo: 'ROL-000001', metros_iniciales: 50, metros_disponibles: 12, tela: { nombre: 'Tela', color: 'Azul', ancho: 1.5 }, precio_compra_total: 1000 } as unknown as RolloRecepcion;
    expect(new EtiquetasService().generar(r, rollo)).toEqual({ id_rollo: 1, codigo_rollo: 'ROL-000001', codigo_recepcion: 'REC-000001', tela: 'Tela', color: 'Azul', ancho: 1.5, metros_iniciales: 50, sucursal: 'Matriz', fecha_recepcion: '2026-12-15' });
  });
});
