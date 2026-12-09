import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CrearTipoTelaDto } from './crear-tipo-tela.dto';
import { CrearTelaDto } from './crear-tela.dto';
import { ActualizarTelaDto } from './actualizar-tela.dto';
import { CambiarEstadoTelaDto } from './cambiar-estado-tela.dto';
import { ActualizarPrecioVentaDto } from './actualizar-precio-venta.dto';
import { ConsultarTelasDto } from './consultar-telas.dto';

const validar = (dto: object) => validateSync(dto, {
  whitelist: true,
  forbidNonWhitelisted: true,
});
const base = { id_tipo_tela: 1, nombre: 'Lino italiano', color: 'Blanco',
  ancho: 1.5, precio_venta: 45, ids_sucursales: [1, 2] };

describe('DTO de telas y tipos', () => {
  describe('CrearTipoTelaDto', () => {
    it('PU-DT01: normaliza nombre', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: '  Lino   natural  '});
      expect(validar(dto)).toHaveLength(0);
      expect(dto.nombre).toBe('Lino natural');
    });
    it('PU-DT02: acepta longitud máxima', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: 'a'.repeat(100)});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT03: rechaza nombre (vacío)', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: '   '});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT04: rechaza nombre (nulo)', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: null});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT05: rechaza nombre (numérico)', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: 123});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT06: rechaza nombre (ausente)', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: undefined});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT07: rechaza nombre (longitud excedida)', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: 'a'.repeat(101)});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT08: rechaza campo adicional', () => {
      const dto = plainToInstance(CrearTipoTelaDto, {nombre: 'Lino', activo: true});
      expect(validar(dto).map(error => error.property)).toContain('activo');
    });
  });

  describe('CrearTelaDto', () => {
    it('PU-DT09: acepta datos válidos', () => {
      const dto = plainToInstance(CrearTelaDto, base);
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT10: normaliza nombre y color', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, nombre: '  Lino   italiano  ', color: '  Azul   marino  '});
      expect(validar(dto)).toHaveLength(0);
      expect(dto.nombre).toBe('Lino italiano'); expect(dto.color).toBe('Azul marino');
    });
    it('PU-DT11: acepta sin asociaciones', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: []});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT12: acepta mínimos', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: 0.001, precio_venta: 0.01});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT13: acepta máximos', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: 2147483647, ancho: 999.999, precio_venta: 9999999999.99, nombre: 'a'.repeat(150), color: 'a'.repeat(100), ids_sucursales: [2147483647]});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT14: rechaza id_tipo_tela (cero)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: 0});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT15: rechaza id_tipo_tela (negativo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: -1});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT16: rechaza id_tipo_tela (fraccionario)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: 1.5});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT17: rechaza id_tipo_tela (fuera de rango)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: 2147483648});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT18: rechaza id_tipo_tela (nulo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: null});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT19: rechaza id_tipo_tela (texto)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: '1'});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT20: rechaza nombre (vacío)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, nombre: '   '});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT21: rechaza nombre (nulo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, nombre: null});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT22: rechaza nombre (numérico)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, nombre: 123});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT23: rechaza nombre (longitud excedida)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, nombre: 'a'.repeat(151)});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT24: rechaza color (vacío)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, color: '   '});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT25: rechaza color (nulo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, color: null});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT26: rechaza color (numérico)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, color: 123});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT27: rechaza color (longitud excedida)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, color: 'a'.repeat(101)});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT28: rechaza ancho (cero)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: 0});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT29: rechaza ancho (negativo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: -1});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT30: rechaza ancho (precisión excedida)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: 1.2345});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT31: rechaza ancho (fuera de rango)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: 1000});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT32: rechaza ancho (texto)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: '1.5'});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT33: rechaza ancho (nulo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: null});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT34: rechaza precio_venta (cero)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: 0});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT35: rechaza precio_venta (negativo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: -1});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT36: rechaza precio_venta (precisión excedida)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: 45.123});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT37: rechaza precio_venta (fuera de rango)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: 10000000000});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT38: rechaza precio_venta (texto)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: '45'});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT39: rechaza precio_venta (nulo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: null});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT40: rechaza precio_venta (NaN)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: NaN});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT41: rechaza precio_venta (infinito)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: Infinity});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT42: rechaza ids_sucursales (duplicados)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: [1, 1]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT43: rechaza ids_sucursales (cero)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: [0]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT44: rechaza ids_sucursales (negativo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: [-1]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT45: rechaza ids_sucursales (fraccionario)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: [1.5]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT46: rechaza ids_sucursales (fuera de rango)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: [2147483648]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT47: rechaza ids_sucursales (texto)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: ['1']});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT48: rechaza ids_sucursales (nulo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: null});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT49: rechaza ids_sucursales (no arreglo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: 1});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT50: rechaza ids_sucursales (elemento nulo)', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: [null]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT51: rechaza id_tipo_tela ausente', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, id_tipo_tela: undefined});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT52: rechaza nombre ausente', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, nombre: undefined});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT53: rechaza color ausente', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, color: undefined});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT54: rechaza ancho ausente', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ancho: undefined});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT55: rechaza precio_venta ausente', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, precio_venta: undefined});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT56: rechaza ids_sucursales ausente', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, ids_sucursales: undefined});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT57: rechaza estado adicional', () => {
      const dto = plainToInstance(CrearTelaDto, {...base, activo: false});
      expect(validar(dto).map(error => error.property)).toContain('activo');
    });
  });

  describe('ActualizarTelaDto', () => {
    it('PU-DT58: acepta edición parcial', () => {
      const dto = plainToInstance(ActualizarTelaDto, {nombre: 'Lino premium'});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT59: acepta DTO vacío', () => {
      const dto = plainToInstance(ActualizarTelaDto, {});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT60: normaliza textos', () => {
      const dto = plainToInstance(ActualizarTelaDto, {nombre: '  Lino   premium  ', color: '  Azul   marino  '});
      expect(validar(dto)).toHaveLength(0);
      expect(dto.nombre).toBe('Lino premium'); expect(dto.color).toBe('Azul marino');
    });
    it('PU-DT61: acepta eliminar asociaciones', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: []});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT62: acepta todos los campos', () => {
      const dto = plainToInstance(ActualizarTelaDto, {id_tipo_tela: 2147483647, nombre: 'a'.repeat(150), color: 'a'.repeat(100), ancho: 999.999, ids_sucursales: [1, 2]});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT63: acepta ancho mínimo', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ancho: 0.001});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT64: rechaza id_tipo_tela (cero)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {id_tipo_tela: 0});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT65: rechaza id_tipo_tela (negativo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {id_tipo_tela: -1});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT66: rechaza id_tipo_tela (fraccionario)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {id_tipo_tela: 1.5});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT67: rechaza id_tipo_tela (fuera de rango)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {id_tipo_tela: 2147483648});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT68: rechaza id_tipo_tela (nulo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {id_tipo_tela: null});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT69: rechaza nombre (vacío)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {nombre: '   '});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT70: rechaza nombre (nulo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {nombre: null});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT71: rechaza nombre (numérico)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {nombre: 123});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT72: rechaza nombre (longitud excedida)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {nombre: 'a'.repeat(151)});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
    it('PU-DT73: rechaza color (vacío)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {color: '   '});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT74: rechaza color (nulo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {color: null});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT75: rechaza color (numérico)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {color: 123});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT76: rechaza color (longitud excedida)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {color: 'a'.repeat(101)});
      expect(validar(dto).map(error => error.property)).toContain('color');
    });
    it('PU-DT77: rechaza ancho (cero)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ancho: 0});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT78: rechaza ancho (negativo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ancho: -1});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT79: rechaza ancho (precisión excedida)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ancho: 1.2345});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT80: rechaza ancho (fuera de rango)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ancho: 1000});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT81: rechaza ancho (texto)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ancho: '1.5'});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT82: rechaza ancho (nulo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ancho: null});
      expect(validar(dto).map(error => error.property)).toContain('ancho');
    });
    it('PU-DT83: rechaza ids_sucursales (duplicados)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: [1, 1]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT84: rechaza ids_sucursales (cero)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: [0]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT85: rechaza ids_sucursales (negativo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: [-1]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT86: rechaza ids_sucursales (fraccionario)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: [1.5]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT87: rechaza ids_sucursales (fuera de rango)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: [2147483648]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT88: rechaza ids_sucursales (texto)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: ['1']});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT89: rechaza ids_sucursales (nulo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: null});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT90: rechaza ids_sucursales (no arreglo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: 1});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT91: rechaza ids_sucursales (elemento nulo)', () => {
      const dto = plainToInstance(ActualizarTelaDto, {ids_sucursales: [null]});
      expect(validar(dto).map(error => error.property)).toContain('ids_sucursales');
    });
    it('PU-DT92: rechaza precio en edición general', () => {
      const dto = plainToInstance(ActualizarTelaDto, {precio_venta: 45});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT93: rechaza estado en edición general', () => {
      const dto = plainToInstance(ActualizarTelaDto, {activo: false});
      expect(validar(dto).map(error => error.property)).toContain('activo');
    });
  });

  describe('CambiarEstadoTelaDto', () => {
    it('PU-DT94: acepta true', () => {
      const dto = plainToInstance(CambiarEstadoTelaDto, {activo: true});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT95: acepta false', () => {
      const dto = plainToInstance(CambiarEstadoTelaDto, {activo: false});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT96: rechaza activo (texto)', () => {
      const dto = plainToInstance(CambiarEstadoTelaDto, {activo: 'true'});
      expect(validar(dto).map(error => error.property)).toContain('activo');
    });
    it('PU-DT97: rechaza activo (numérico)', () => {
      const dto = plainToInstance(CambiarEstadoTelaDto, {activo: 1});
      expect(validar(dto).map(error => error.property)).toContain('activo');
    });
    it('PU-DT98: rechaza activo (nulo)', () => {
      const dto = plainToInstance(CambiarEstadoTelaDto, {activo: null});
      expect(validar(dto).map(error => error.property)).toContain('activo');
    });
    it('PU-DT99: rechaza activo (ausente)', () => {
      const dto = plainToInstance(CambiarEstadoTelaDto, {activo: undefined});
      expect(validar(dto).map(error => error.property)).toContain('activo');
    });
  });

  describe('ActualizarPrecioVentaDto', () => {
    it('PU-DT100: acepta precio positivo', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: 45.25});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT101: acepta mínimo', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: 0.01});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT102: acepta máximo', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: 9999999999.99});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT103: rechaza precio_venta (cero)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: 0});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT104: rechaza precio_venta (negativo)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: -1});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT105: rechaza precio_venta (precisión excedida)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: 45.123});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT106: rechaza precio_venta (fuera de rango)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: 10000000000});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT107: rechaza precio_venta (texto)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: '45'});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT108: rechaza precio_venta (nulo)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: null});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT109: rechaza precio_venta (NaN)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: NaN});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT110: rechaza precio_venta (infinito)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: Infinity});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT111: rechaza precio_venta (ausente)', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: undefined});
      expect(validar(dto).map(error => error.property)).toContain('precio_venta');
    });
    it('PU-DT112: rechaza nombre adicional', () => {
      const dto = plainToInstance(ActualizarPrecioVentaDto, {precio_venta: 45, nombre: 'Lino'});
      expect(validar(dto).map(error => error.property)).toContain('nombre');
    });
  });

  describe('ConsultarTelasDto', () => {
    it('PU-DT113: aplica valores por defecto', () => {
      const dto = plainToInstance(ConsultarTelasDto, {});
      expect(validar(dto)).toHaveLength(0);
      expect(dto.pagina).toBe(1); expect(dto.limite).toBe(10);
    });
    it('PU-DT114: transforma parámetros numéricos', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_tipo_tela: '2', id_sucursal: '3', pagina: '2', limite: '20'});
      expect(validar(dto)).toHaveLength(0);
      expect(dto.id_tipo_tela).toBe(2); expect(dto.id_sucursal).toBe(3); expect(dto.pagina).toBe(2); expect(dto.limite).toBe(20);
    });
    it('PU-DT115: normaliza búsqueda', () => {
      const dto = plainToInstance(ConsultarTelasDto, {busqueda: '  Lino   italiano  '});
      expect(validar(dto)).toHaveLength(0);
      expect(dto.busqueda).toBe('Lino italiano');
    });
    it('PU-DT116: acepta activas', () => {
      const dto = plainToInstance(ConsultarTelasDto, {estado: 'ACTIVA'});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT117: acepta inactivas', () => {
      const dto = plainToInstance(ConsultarTelasDto, {estado: 'INACTIVA'});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT118: acepta máximos', () => {
      const dto = plainToInstance(ConsultarTelasDto, {pagina: 1000000, limite: 100, id_tipo_tela: 2147483647, id_sucursal: 2147483647, busqueda: 'a'.repeat(150)});
      expect(validar(dto)).toHaveLength(0);
    });
    it('PU-DT119: rechaza id_tipo_tela (cero)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_tipo_tela: 0});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT120: rechaza id_tipo_tela (negativo)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_tipo_tela: -1});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT121: rechaza id_tipo_tela (fraccionario)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_tipo_tela: 1.5});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT122: rechaza id_tipo_tela (fuera de rango)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_tipo_tela: 2147483648});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT123: rechaza id_tipo_tela (texto inválido)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_tipo_tela: 'abc'});
      expect(validar(dto).map(error => error.property)).toContain('id_tipo_tela');
    });
    it('PU-DT124: rechaza id_sucursal (cero)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_sucursal: 0});
      expect(validar(dto).map(error => error.property)).toContain('id_sucursal');
    });
    it('PU-DT125: rechaza id_sucursal (negativo)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_sucursal: -1});
      expect(validar(dto).map(error => error.property)).toContain('id_sucursal');
    });
    it('PU-DT126: rechaza id_sucursal (fraccionario)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_sucursal: 1.5});
      expect(validar(dto).map(error => error.property)).toContain('id_sucursal');
    });
    it('PU-DT127: rechaza id_sucursal (fuera de rango)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_sucursal: 2147483648});
      expect(validar(dto).map(error => error.property)).toContain('id_sucursal');
    });
    it('PU-DT128: rechaza id_sucursal (texto inválido)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {id_sucursal: 'abc'});
      expect(validar(dto).map(error => error.property)).toContain('id_sucursal');
    });
    it('PU-DT129: rechaza busqueda (numérico)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {busqueda: 123});
      expect(validar(dto).map(error => error.property)).toContain('busqueda');
    });
    it('PU-DT130: rechaza busqueda (longitud excedida)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {busqueda: 'a'.repeat(151)});
      expect(validar(dto).map(error => error.property)).toContain('busqueda');
    });
    it('PU-DT131: rechaza estado (desconocido)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {estado: 'TODAS'});
      expect(validar(dto).map(error => error.property)).toContain('estado');
    });
    it('PU-DT132: rechaza pagina (cero)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {pagina: 0});
      expect(validar(dto).map(error => error.property)).toContain('pagina');
    });
    it('PU-DT133: rechaza pagina (fuera de rango)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {pagina: 1000001});
      expect(validar(dto).map(error => error.property)).toContain('pagina');
    });
    it('PU-DT134: rechaza pagina (fraccionario)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {pagina: 1.5});
      expect(validar(dto).map(error => error.property)).toContain('pagina');
    });
    it('PU-DT135: rechaza pagina (texto inválido)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {pagina: 'abc'});
      expect(validar(dto).map(error => error.property)).toContain('pagina');
    });
    it('PU-DT136: rechaza limite (cero)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {limite: 0});
      expect(validar(dto).map(error => error.property)).toContain('limite');
    });
    it('PU-DT137: rechaza limite (fuera de rango)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {limite: 101});
      expect(validar(dto).map(error => error.property)).toContain('limite');
    });
    it('PU-DT138: rechaza limite (fraccionario)', () => {
      const dto = plainToInstance(ConsultarTelasDto, {limite: 1.5});
      expect(validar(dto).map(error => error.property)).toContain('limite');
    });
  });

});
