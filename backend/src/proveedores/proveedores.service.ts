import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { ProveedoresRepository } from './proveedores.repository';
import { CrearProveedorDto } from './dto/crear-proveedor.dto';
import { ActualizarProveedorDto } from './dto/actualizar-proveedor.dto';
import { CambiarEstadoProveedorDto } from './dto/cambiar-estado-proveedor.dto';
import { ConsultarProveedoresDto } from './dto/consultar-proveedores.dto';
import type { DatosActualizarProveedor, ResultadoProveedores } from './interfaces/proveedor.interface';

@Injectable()
export class ProveedoresService {
  private readonly logger = new Logger(ProveedoresService.name);
  constructor(private readonly repository: ProveedoresRepository) {}

  private normalizarTexto(valor: string): string {
    return valor.trim().replace(/\s+/g, ' ').toLowerCase();
  }

  private manejarError(error: { code: string; message: string }, operacion: string): never {
    if (error.code === '23505') {
      throw new ConflictException('Ya existe un proveedor con la razón social o NIT indicados');
    }
    if (['23514', '23502', '22001', '22023'].includes(error.code)) {
      throw new BadRequestException('Los datos del proveedor no son válidos');
    }
    // No registrar datos personales que pudieran aparecer en el mensaje SQL.
    this.logger.error(`Error al ${operacion}: ${error.code}`);
    throw new InternalServerErrorException(`No se pudo ${operacion}`);
  }

  async listarProveedores(filtros: ConsultarProveedoresDto): Promise<ResultadoProveedores> {
    const { data, error } = await this.repository.listar({
      activo: filtros.estado === 'ACTIVO' ? true : filtros.estado === 'INACTIVO' ? false : undefined,
    });
    if (error) this.manejarError(error, 'consultar los proveedores');
    let proveedores = data ?? [];
    if (filtros.busqueda) {
      const busqueda = this.normalizarTexto(filtros.busqueda);
      proveedores = proveedores.filter(p => [p.razon_social, p.nit, p.persona_contacto]
        .some(valor => valor !== null && this.normalizarTexto(valor).includes(busqueda)));
    }
    const pagina = filtros.pagina ?? 1;
    const limite = filtros.limite ?? 10;
    const total = proveedores.length;
    const inicio = (pagina - 1) * limite;
    return { proveedores: proveedores.slice(inicio, inicio + limite),
      paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } };
  }

  private async buscarProveedor(id: number) {
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      throw new BadRequestException('El identificador del proveedor no es válido');
    }
    const { data, error } = await this.repository.obtenerPorId(id);
    if (error) this.manejarError(error, 'consultar el proveedor');
    if (!data) throw new NotFoundException('El proveedor no existe');
    return data;
  }

  async obtenerProveedor(id: number) {
    return { proveedor: await this.buscarProveedor(id) };
  }

  async crearProveedor(dto: CrearProveedorDto) {
    const { data, error } = await this.repository.crear({
      razon_social: dto.razon_social,
      nit: dto.nit ?? null,
      persona_contacto: dto.persona_contacto ?? null,
      telefono: dto.telefono ?? null,
      correo: dto.correo ?? null,
      direccion: dto.direccion ?? null,
      observaciones: dto.observaciones ?? null,
    });
    if (error) this.manejarError(error, 'registrar el proveedor');
    if (!data) throw new InternalServerErrorException('No se pudo recuperar el proveedor registrado');
    return { mensaje: 'Proveedor registrado correctamente', proveedor: data };
  }

  async actualizarProveedor(id: number, dto: ActualizarProveedorDto) {
    await this.buscarProveedor(id);
    const cambios: DatosActualizarProveedor = {};
    if (dto.razon_social !== undefined) cambios.razon_social = dto.razon_social;
    if (dto.nit !== undefined) cambios.nit = dto.nit;
    if (dto.persona_contacto !== undefined) cambios.persona_contacto = dto.persona_contacto;
    if (dto.telefono !== undefined) cambios.telefono = dto.telefono;
    if (dto.correo !== undefined) cambios.correo = dto.correo;
    if (dto.direccion !== undefined) cambios.direccion = dto.direccion;
    if (dto.observaciones !== undefined) cambios.observaciones = dto.observaciones;
    if (Object.keys(cambios).length === 0) {
      throw new BadRequestException('Debe proporcionar al menos un dato para modificar');
    }
    const { data, error } = await this.repository.actualizar(id, cambios);
    if (error) this.manejarError(error, 'modificar el proveedor');
    if (!data) throw new NotFoundException('El proveedor no existe');
    return { mensaje: 'Proveedor modificado correctamente', proveedor: data };
  }

  async cambiarEstadoProveedor(id: number, dto: CambiarEstadoProveedorDto) {
    const proveedor = await this.buscarProveedor(id);
    if (proveedor.activo === dto.activo) {
      throw new ConflictException(dto.activo ? 'El proveedor ya se encuentra activo' : 'El proveedor ya se encuentra inactivo');
    }
    const { data, error } = await this.repository.cambiarEstado(id, proveedor.activo, dto.activo);
    if (error) this.manejarError(error, 'cambiar el estado del proveedor');
    if (!data) throw new ConflictException('El estado del proveedor cambió durante la operación. Intente nuevamente.');
    return { mensaje: dto.activo ? 'Proveedor reactivado correctamente' : 'Proveedor desactivado correctamente', proveedor: data };
  }

  async validarProveedorActivo(id: number): Promise<void> {
    const proveedor = await this.buscarProveedor(id);
    if (!proveedor.activo) throw new ConflictException('El proveedor seleccionado no está activo');
  }
}
