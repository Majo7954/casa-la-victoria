import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CrearProveedorDto } from './crear-proveedor.dto';
import { ActualizarProveedorDto } from './actualizar-proveedor.dto';
import { CambiarEstadoProveedorDto } from './cambiar-estado-proveedor.dto';
import { ConsultarProveedoresDto } from './consultar-proveedores.dto';

const validar = (dto: object) => validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });

describe('DTO de proveedores', () => {
  it('normaliza razón social y correo, convierte NIT vacío en null', () => {
    const dto = plainToInstance(CrearProveedorDto, { razon_social: '  Casa   Textil ', correo: ' VENTAS@EXAMPLE.COM ', nit: '  ' });
    expect(validar(dto)).toHaveLength(0);
    expect(dto.razon_social).toBe('Casa Textil');
    expect(dto.correo).toBe('ventas@example.com');
    expect(dto.nit).toBeNull();
  });
  it.each([{}, { razon_social: null }, { razon_social: ' ' }, { razon_social: 12 }, { razon_social: 'a'.repeat(151) }, { razon_social: 'Textil', correo: 'invalido' }, { razon_social: 'Textil', telefono: 123 }, { razon_social: 'Textil', activo: false }])('rechaza creación inválida %j', datos => {
    expect(validar(plainToInstance(CrearProveedorDto, datos)).length).toBeGreaterThan(0);
  });
  it('permite limpiar un campo opcional en PATCH', () => {
    expect(validar(plainToInstance(ActualizarProveedorDto, { nit: null }))).toHaveLength(0);
  });
  it('rechaza razón social nula en PATCH', () => {
    expect(validar(plainToInstance(ActualizarProveedorDto, { razon_social: null })).length).toBeGreaterThan(0);
  });
  it('permite false en el DTO de estado', () => {
    expect(validar(plainToInstance(CambiarEstadoProveedorDto, { activo: false }))).toHaveLength(0);
  });
  it('rechaza estado como cadena', () => {
    expect(validar(plainToInstance(CambiarEstadoProveedorDto, { activo: 'false' })).length).toBeGreaterThan(0);
  });
  it('convierte paginación de query a números', () => {
    const dto = plainToInstance(ConsultarProveedoresDto, { pagina: '2', limite: '5', estado: 'INACTIVO' });
    expect(validar(dto)).toHaveLength(0);
    expect(dto.pagina).toBe(2);
    expect(dto.limite).toBe(5);
  });
  it.each([{ pagina: 0 }, { limite: 101 }, { estado: 'DESCONOCIDO' }])('rechaza filtros inválidos %j', datos => {
    expect(validar(plainToInstance(ConsultarProveedoresDto, datos)).length).toBeGreaterThan(0);
  });
});
