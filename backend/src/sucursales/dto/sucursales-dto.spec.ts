
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CrearSucursalDto } from './crear-sucursal.dto';
import { ActualizarSucursalDto } from './actualizar-sucursal.dto';
import { CambiarEstadoSucursalDto } from './cambiar-estado-sucursal.dto';
import { ConsultarSucursalesDto } from './consultar-sucursales.dto';

describe('DTO de sucursales', () => {
  const datosValidos = {
    nombre: 'Sucursal Norte',
    direccion: 'Av. América',
  };

  const validar = (dto: object) =>
    validateSync(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

  describe('CrearSucursalDto', () => {
    it('PU-DS01: acepta datos válidos sin teléfono', () => {
      const dto = plainToInstance(CrearSucursalDto, datosValidos);
      expect(validar(dto)).toHaveLength(0);
    });

    it('PU-DS02: normaliza nombre y dirección', () => {
      const dto = plainToInstance(CrearSucursalDto, {
        nombre: '  Sucursal   Norte  ',
        direccion: '  Av.   América  ',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.nombre).toBe('Sucursal Norte');
      expect(dto.direccion).toBe('Av. América');
    });

    it.each([
      ['PU-DS03', { direccion: 'Av. América' }, 'nombre'],
      ['PU-DS04', { nombre: 'Sucursal Norte' }, 'direccion'],
      ['PU-DS05', { ...datosValidos, nombre: '   ' }, 'nombre'],
      ['PU-DS06', { ...datosValidos, direccion: '   ' }, 'direccion'],
      ['PU-DS07', { ...datosValidos, nombre: 'a'.repeat(101) }, 'nombre'],
      ['PU-DS08', { ...datosValidos, direccion: 'a'.repeat(251) }, 'direccion'],
      ['PU-DS09', { ...datosValidos, nombre: 123 }, 'nombre'],
      ['PU-DS10', { ...datosValidos, direccion: 123 }, 'direccion'],
      ['PU-DS11', { ...datosValidos, telefono: 123 }, 'telefono'],
      ['PU-DS12', { ...datosValidos, telefono: '1'.repeat(26) }, 'telefono'],
    ])('%s: rechaza datos inválidos', (_, datos, campo) => {
      const dto = plainToInstance(CrearSucursalDto, datos);
      expect(validar(dto).map((error) => error.property)).toContain(campo);
    });

    it('PU-DS13: acepta teléfono nulo', () => {
      const dto = plainToInstance(CrearSucursalDto, {
        ...datosValidos,
        telefono: null,
      });
      expect(validar(dto)).toHaveLength(0);
    });

    it('PU-DS14: convierte teléfono vacío en null', () => {
      const dto = plainToInstance(CrearSucursalDto, {
        ...datosValidos,
        telefono: '   ',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.telefono).toBeNull();
    });

    it('PU-DS15: elimina espacios externos del teléfono', () => {
      const dto = plainToInstance(CrearSucursalDto, {
        ...datosValidos,
        telefono: '  70712345  ',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.telefono).toBe('70712345');
    });

    it('PU-DS16: rechaza campos no permitidos', () => {
      const dto = plainToInstance(CrearSucursalDto, {
        ...datosValidos,
        es_matriz: true,
      });
      expect(validar(dto).map((error) => error.property))
        .toContain('es_matriz');
    });

    it('PU-DS17: acepta las longitudes máximas', () => {
      const dto = plainToInstance(CrearSucursalDto, {
        nombre: 'a'.repeat(100),
        direccion: 'a'.repeat(250),
        telefono: '1'.repeat(25),
      });
      expect(validar(dto)).toHaveLength(0);
    });
  });

  describe('ActualizarSucursalDto', () => {
    it('PU-DS18: acepta actualización parcial', () => {
      const dto = plainToInstance(ActualizarSucursalDto, {
        nombre: 'Sucursal Sur',
      });
      expect(validar(dto)).toHaveLength(0);
    });

    it('PU-DS19: acepta campos omitidos en el DTO', () => {
      const dto = plainToInstance(ActualizarSucursalDto, {});
      expect(validar(dto)).toHaveLength(0);
    });

    it('PU-DS20: normaliza nombre y dirección', () => {
      const dto = plainToInstance(ActualizarSucursalDto, {
        nombre: '  Sucursal   Sur  ',
        direccion: '  Av.   Blanco Galindo  ',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.nombre).toBe('Sucursal Sur');
      expect(dto.direccion).toBe('Av. Blanco Galindo');
    });

    it.each([
      ['PU-DS21', { nombre: null }, 'nombre'],
      ['PU-DS22', { direccion: null }, 'direccion'],
      ['PU-DS23', { nombre: '   ' }, 'nombre'],
      ['PU-DS24', { direccion: '   ' }, 'direccion'],
      ['PU-DS25', { nombre: 'a'.repeat(101) }, 'nombre'],
      ['PU-DS26', { direccion: 'a'.repeat(251) }, 'direccion'],
      ['PU-DS27', { nombre: 123 }, 'nombre'],
      ['PU-DS28', { direccion: 123 }, 'direccion'],
      ['PU-DS29', { telefono: 123 }, 'telefono'],
      ['PU-DS30', { telefono: '1'.repeat(26) }, 'telefono'],
    ])('%s: rechaza actualización inválida', (_, datos, campo) => {
      const dto = plainToInstance(ActualizarSucursalDto, datos);
      expect(validar(dto).map((error) => error.property)).toContain(campo);
    });

    it('PU-DS31: permite eliminar el teléfono', () => {
      const dto = plainToInstance(ActualizarSucursalDto, {
        telefono: null,
      });
      expect(validar(dto)).toHaveLength(0);
    });

    it('PU-DS32: convierte teléfono vacío en null', () => {
      const dto = plainToInstance(ActualizarSucursalDto, {
        telefono: '   ',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.telefono).toBeNull();
    });

    it('PU-DS33: normaliza el teléfono', () => {
      const dto = plainToInstance(ActualizarSucursalDto, {
        telefono: '  70712345  ',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.telefono).toBe('70712345');
    });

    it('PU-DS34: rechaza modificar el estado directamente', () => {
      const dto = plainToInstance(ActualizarSucursalDto, {
        activo: false,
      });
      expect(validar(dto).map((error) => error.property))
        .toContain('activo');
    });
  });

  describe('CambiarEstadoSucursalDto', () => {
    it.each([
      ['PU-DS35', true],
      ['PU-DS36', false],
    ])('%s: acepta estado booleano', (_, activo) => {
      const dto = plainToInstance(CambiarEstadoSucursalDto, { activo });
      expect(validar(dto)).toHaveLength(0);
    });

    it.each([
      ['PU-DS37', 'true'],
      ['PU-DS38', 'false'],
      ['PU-DS39', 1],
      ['PU-DS40', null],
      ['PU-DS41', undefined],
    ])('%s: rechaza estado inválido', (_, activo) => {
      const dto = plainToInstance(CambiarEstadoSucursalDto, { activo });
      expect(validar(dto).map((error) => error.property))
        .toContain('activo');
    });
  });

  describe('ConsultarSucursalesDto', () => {
    it('PU-DS42: aplica paginación por defecto', () => {
      const dto = plainToInstance(ConsultarSucursalesDto, {});
      expect(validar(dto)).toHaveLength(0);
      expect(dto.pagina).toBe(1);
      expect(dto.limite).toBe(10);
    });

    it('PU-DS43: transforma parámetros numéricos', () => {
      const dto = plainToInstance(ConsultarSucursalesDto, {
        pagina: '2',
        limite: '20',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.pagina).toBe(2);
      expect(dto.limite).toBe(20);
    });

    it('PU-DS44: normaliza búsqueda', () => {
      const dto = plainToInstance(ConsultarSucursalesDto, {
        busqueda: '  Casa   Matriz  ',
      });
      expect(validar(dto)).toHaveLength(0);
      expect(dto.busqueda).toBe('Casa Matriz');
    });

    it.each([
      ['PU-DS45', 'ACTIVA'],
      ['PU-DS46', 'INACTIVA'],
    ])('%s: acepta estado permitido', (_, estado) => {
      const dto = plainToInstance(ConsultarSucursalesDto, { estado });
      expect(validar(dto)).toHaveLength(0);
    });

    it.each([
      ['PU-DS47', { estado: 'TODAS' }, 'estado'],
      ['PU-DS48', { busqueda: 123 }, 'busqueda'],
      ['PU-DS49', { busqueda: 'a'.repeat(251) }, 'busqueda'],
      ['PU-DS50', { pagina: 0 }, 'pagina'],
      ['PU-DS51', { pagina: 1000001 }, 'pagina'],
      ['PU-DS52', { pagina: 1.5 }, 'pagina'],
      ['PU-DS53', { limite: 0 }, 'limite'],
      ['PU-DS54', { limite: 101 }, 'limite'],
      ['PU-DS55', { limite: 2.5 }, 'limite'],
      ['PU-DS56', { pagina: 'abc' }, 'pagina'],
    ])('%s: rechaza filtro inválido', (_, datos, campo) => {
      const dto = plainToInstance(ConsultarSucursalesDto, datos);
      expect(validar(dto).map((error) => error.property)).toContain(campo);
    });

    it('PU-DS57: acepta los límites superiores', () => {
      const dto = plainToInstance(ConsultarSucursalesDto, {
        pagina: 1000000,
        limite: 100,
        busqueda: 'a'.repeat(250),
      });
      expect(validar(dto)).toHaveLength(0);
    });
  });
});
