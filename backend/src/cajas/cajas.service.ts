import { Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
import { alcanceComercial, manejarErrorComercial, paginacion, validarFechas, validarId } from '../comercial/comercial.util';
import type { ErrorBD } from '../comercial/comercial.util';
import { CajasRepository } from './cajas.repository';
import type { AbrirCajaDto, CerrarCajaDto, ConsultarCajasDto, ConsultarEstadoCajaDto } from './dto/cajas.dto';
@Injectable()
export class CajasService {
  private readonly logger = new Logger(CajasService.name);
  constructor(private readonly repository: CajasRepository) {}
  private resultado<T>(r: { data: T | null; error: ErrorBD | null }, operacion: string): T {
    if (r.error) manejarErrorComercial(r.error, operacion, this.logger);
    if (!r.data) throw new InternalServerErrorException(`No se pudo ${operacion}`);
    return r.data;
  }
  async abrir(dto: AbrirCajaDto, usuario: UsuarioAutenticado) {
    alcanceComercial(usuario, 'CAJAS_ABRIR', dto.id_sucursal);
    const caja = this.resultado(await this.repository.abrir(dto, usuario.id_usuario), 'abrir caja');
    return { mensaje: 'Caja abierta correctamente', caja };
  }
  async estado(dto: ConsultarEstadoCajaDto, usuario: UsuarioAutenticado) {
    const sucursal = alcanceComercial(usuario, 'CAJAS_CONSULTAR_ESTADO', dto.id_sucursal) ?? usuario.id_sucursal;
    validarId(sucursal);
    const c = this.resultado(await this.repository.estado(sucursal, usuario.id_usuario), 'consultar el estado de caja');
    // Lista explícita: ni siquiera una respuesta ampliada de la RPC revela montos.
    if (c.id_sucursal !== sucursal) throw new InternalServerErrorException('Estado de caja inválido');
    return { caja: { id_sucursal: c.id_sucursal, estado: c.estado, id_caja: c.id_caja, codigo_caja: c.codigo_caja, fecha_apertura: c.fecha_apertura } };
  }
  async resumen(id: number, usuario: UsuarioAutenticado) {
    alcanceComercial(usuario, 'CAJAS_CONSULTAR_RESUMEN'); validarId(id);
    // La RPC comprueba el alcance y mantiene una lectura coherente con las ventas.
    return { caja: this.resultado(await this.repository.resumen(id, usuario.id_usuario), 'consultar el resumen de caja') };
  }
  async cerrar(id: number, dto: CerrarCajaDto, usuario: UsuarioAutenticado) {
    alcanceComercial(usuario, 'CAJAS_CERRAR'); validarId(id);
    // La diferencia se calcula en la misma transacción que cierra la caja.
    return { mensaje: 'Caja cerrada correctamente', caja: this.resultado(await this.repository.cerrar(id, dto, usuario.id_usuario), 'cerrar caja') };
  }
  async listar(f: ConsultarCajasDto, usuario: UsuarioAutenticado) {
    const sucursal = alcanceComercial(usuario, 'CAJAS_CONSULTAR_HISTORIAL', f.id_sucursal); validarFechas(f);
    const { data, error, count } = await this.repository.listar(f, sucursal);
    if (error) manejarErrorComercial(error, 'consultar cajas', this.logger);
    if (!data || data.some(c => sucursal !== undefined && c.id_sucursal !== sucursal)) throw new InternalServerErrorException('Respuesta de cajas inválida');
    return { cajas: data, paginacion: paginacion(f, count ?? 0) };
  }
  async obtener(id: number, usuario: UsuarioAutenticado) {
    const sucursal = alcanceComercial(usuario, 'CAJAS_CONSULTAR_HISTORIAL'); validarId(id);
    const { data, error } = await this.repository.obtener(id, sucursal);
    if (error) manejarErrorComercial(error, 'consultar caja', this.logger);
    if (!data || (sucursal !== undefined && data.id_sucursal !== sucursal)) throw new NotFoundException('La caja no existe o no está disponible');
    // El detalle incorpora responsables; el resumen actualizado se consulta aparte.
    return { caja: data };
  }
}
