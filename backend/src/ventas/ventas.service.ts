import { BadRequestException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { validarPermisoConsulta } from '../auth/alcance-consulta';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
import { alcanceComercial, manejarErrorComercial, paginacion, validarFechas, validarId } from '../comercial/comercial.util';
import { VentasRepository } from './ventas.repository';
import type { ConsultarVentasDto, CrearVentaDto } from './dto/ventas.dto';
import type { VentaConsulta } from './interfaces/venta.interface';
@Injectable()
export class VentasService {
  private readonly logger = new Logger(VentasService.name);
  constructor(private readonly repository: VentasRepository) {}
  private alcance(usuario: UsuarioAutenticado, solicitada?: number) {
    // El guard exige el permiso común; aquí se exige además el permiso de consulta específico.
    validarPermisoConsulta(usuario, 'VENTAS_CONSULTAR_TOTALES');
    if (usuario.permisos?.includes('VENTAS_CONSULTAR_TODAS')) return solicitada;
    return alcanceComercial(usuario, 'VENTAS_CONSULTAR_SUCURSAL', solicitada, 'VENTAS_CONSULTAR_TODAS');
  }
  async registrar(dto: CrearVentaDto, usuario: UsuarioAutenticado) {
    validarPermisoConsulta(usuario, 'VENTAS_REGISTRAR');
    if (new Set(dto.detalles.map(d => d.id_rollo)).size !== dto.detalles.length) throw new BadRequestException('No se permiten rollos duplicados en una venta');
    if (new Set(dto.pagos.map(p => p.metodo_pago)).size !== dto.pagos.length) throw new BadRequestException('No se permiten métodos de pago duplicados');
    // No consultar estado ni precio antes de la RPC: impediría recuperar reintentos idempotentes.
    // El usuario y el alcance de la caja se comprueban dentro de la transacción.
    const { data, error } = await this.repository.registrar(dto, usuario.id_usuario);
    if (error) manejarErrorComercial(error, 'registrar la venta', this.logger);
    if (!data || data.id_usuario !== usuario.id_usuario || data.id_caja !== dto.id_caja || !Array.isArray(data.detalles) || !Array.isArray(data.pagos)) throw new InternalServerErrorException('No se pudo recuperar la venta registrada');
    return { mensaje: data.solicitud_repetida ? 'Venta previamente registrada' : 'Venta registrada correctamente', venta: {
      id_venta: data.id_venta, codigo_venta: data.codigo_venta, id_caja: data.id_caja, id_sucursal: data.id_sucursal, id_usuario: data.id_usuario,
      referencia_cliente: data.referencia_cliente, fecha_registro: data.fecha_registro, total_venta: data.total_venta, solicitud_repetida: data.solicitud_repetida,
      detalles: data.detalles.map(d => ({ id_detalle_venta: d.id_detalle_venta, id_rollo: d.id_rollo, codigo_rollo: d.codigo_rollo, id_tela: d.id_tela, metros_vendidos: d.metros_vendidos, precio_venta_metro: d.precio_venta_metro, subtotal: d.subtotal })),
      pagos: data.pagos.map(p => ({ metodo_pago: p.metodo_pago, monto: p.monto })),
    } };
  }
  private resumen(v: VentaConsulta) {
    if (!v.caja || !Array.isArray(v.pagos)) throw new InternalServerErrorException('La venta contiene datos incompletos');
    return { id_venta: v.id_venta, codigo_venta: v.codigo_venta, id_caja: v.id_caja, id_sucursal: v.caja.id_sucursal, id_usuario: v.id_usuario, referencia_cliente: v.referencia_cliente, total_venta: v.total_venta, fecha_registro: v.fecha_registro, caja: v.caja, sucursal: v.caja.sucursal, usuario: v.usuario, pagos: v.pagos };
  }
  async listar(f: ConsultarVentasDto, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario, f.id_sucursal); validarFechas(f);
    const { data, error, count } = await this.repository.listar(f, sucursal);
    if (error) manejarErrorComercial(error, 'consultar ventas', this.logger);
    if (!data || data.some(v => !v.caja || (sucursal !== undefined && v.caja.id_sucursal !== sucursal))) throw new InternalServerErrorException('Respuesta de ventas inválida');
    return { ventas: data.map(v => this.resumen(v)), paginacion: paginacion(f, count ?? 0) };
  }
  async obtener(id: number, usuario: UsuarioAutenticado) {
    const sucursal = this.alcance(usuario); validarId(id);
    const { data, error } = await this.repository.obtener(id, sucursal);
    if (error) manejarErrorComercial(error, 'consultar la venta', this.logger);
    if (!data || !data.caja || (sucursal !== undefined && data.caja.id_sucursal !== sucursal)) throw new NotFoundException('La venta no existe o no está disponible');
    if (!data.detalles?.length) throw new InternalServerErrorException('La venta no contiene detalles');
    const detalles = [...data.detalles].sort((a,b) => a.id_detalle_venta-b.id_detalle_venta).map(d => {
      if (!d.rollo?.existencia?.tela) throw new InternalServerErrorException('El detalle no tiene un rollo válido');
      return { id_detalle_venta: d.id_detalle_venta, id_rollo: d.id_rollo, id_movimiento: d.id_movimiento, codigo_rollo: d.rollo.codigo_rollo, id_tela: d.rollo.id_tela, tela: d.rollo.existencia.tela, metros_vendidos: d.metros_vendidos, precio_venta_metro: d.precio_venta_metro, subtotal: d.subtotal };
    });
    return { venta: { ...this.resumen(data), detalles } };
  }
}
