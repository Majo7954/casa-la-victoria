import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { validarPermisoConsulta } from '../auth/alcance-consulta';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
import { InventarioRepository } from './inventario.repository';
import { InventarioService } from './inventario.service';
import type { RegistrarDescarteDto } from './dto/registrar-descarte.dto';
@Injectable()
export class DescartesService {
  constructor(private readonly repository: InventarioRepository, private readonly inventario: InventarioService) {}
  async registrar(dto: RegistrarDescarteDto, usuario: UsuarioAutenticado) {
    validarPermisoConsulta(usuario, 'INVENTARIO_DESCARTAR');
    // La RPC valida identidad, alcance, saldo y token dentro de la transacción.
    const { data, error } = await this.repository.registrarDescarte(dto, usuario.id_usuario);
    if (error) this.inventario.manejarError(error, 'registrar el descarte');
    if (!data) throw new InternalServerErrorException('No se pudo recuperar el descarte registrado');
    return { mensaje: 'Descarte registrado correctamente', movimiento: data };
  }
}
