import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { validarPermisoConsulta } from '../auth/alcance-consulta';
import type { UsuarioAutenticado } from '../auth/interfaces/authenticated-request.interface';
import { InventarioRepository } from './inventario.repository';
import { InventarioService } from './inventario.service';
import type { RegistrarAjusteDto } from './dto/registrar-ajuste.dto';
@Injectable()
export class AjustesService {
  constructor(private readonly repository: InventarioRepository, private readonly inventario: InventarioService) {}
  async registrar(dto: RegistrarAjusteDto, usuario: UsuarioAutenticado) {
    validarPermisoConsulta(usuario, 'INVENTARIO_AJUSTAR');
    // La RPC valida identidad, alcance, saldo y token dentro de la transacción.
    const { data, error } = await this.repository.registrarAjuste(dto, usuario.id_usuario);
    if (error) this.inventario.manejarError(error, 'registrar el ajuste');
    if (!data) throw new InternalServerErrorException('No se pudo recuperar el ajuste registrado');
    return { mensaje: 'Ajuste registrado correctamente', movimiento: data };
  }
}
