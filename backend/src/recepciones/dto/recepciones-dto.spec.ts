import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CrearRecepcionDto } from './crear-recepcion.dto';
import { ConsultarRecepcionesDto } from './consultar-recepciones.dto';

const rollo = { id_tela: 1, metros_iniciales: 50.25, precio_compra_total: 1000 };
const base = { id_proveedor: 1, id_sucursal: 1, fecha_recepcion: '2026-12-15', id_solicitud: 'b7d8b159-30c0-45c4-8d5e-c5bafef87619', rollos: [rollo] };
const validar = (obj: object) => validateSync(plainToInstance(CrearRecepcionDto, obj), { whitelist: true, forbidNonWhitelisted: true });

describe('DTO de recepciones', () => {
  it('acepta datos válidos', () => expect(validar(base)).toHaveLength(0));
  it('acepta varios rollos de la misma tela', () => expect(validar({ ...base, rollos: [rollo, rollo] })).toHaveLength(0));
  it.each([
    { id_proveedor: 0 }, { id_sucursal: -1 }, { fecha_recepcion: '2026-02-30' },
    { fecha_recepcion: '2026-12-15T00:00:00Z' }, { id_solicitud: 'incorrecto' },
    { rollos: [] }, { rollos: Array(501).fill(rollo) }, { id_usuario: 'no permitido' },
    { rollos: [{ ...rollo, metros_iniciales: 0 }] }, { rollos: [{ ...rollo, metros_iniciales: 1.123 }] },
    { rollos: [{ ...rollo, metros_iniciales: '10' }] }, { rollos: [{ ...rollo, precio_compra_total: -1 }] },
    { rollos: [{ ...rollo, precio_compra_total: 1.001 }] }, { rollos: [{ ...rollo, id_tela: 1.5 }] },
    { rollos: [{ ...rollo, metros_disponibles: 10 }] }, { rollos: [null] },
  ])('rechaza datos inválidos: %#', cambio => expect(validar({ ...base, ...cambio })).not.toHaveLength(0));
  it('transforma paginación y filtros de consulta', () => {
    const dto = plainToInstance(ConsultarRecepcionesDto, { pagina: '2', limite: '5', id_sucursal: '1', busqueda: 'REC-001' });
    expect(validateSync(dto)).toHaveLength(0); expect(dto.pagina).toBe(2); expect(dto.id_sucursal).toBe(1);
  });
  it('rechaza comodines en búsqueda', () => expect(validateSync(plainToInstance(ConsultarRecepcionesDto, { busqueda: '%' }))).not.toHaveLength(0));
});
