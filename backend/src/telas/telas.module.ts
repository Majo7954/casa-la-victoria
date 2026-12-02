import { Module } from '@nestjs/common';
import { SucursalesModule } from '../sucursales/sucursales.module';
import { SucursalesService } from '../sucursales/sucursales.service';
import { CONSULTA_SUCURSAL_ACTIVA } from './interfaces/tela.interface';
import { TelasController } from './telas.controller';
import { TelasService } from './telas.service';
import { TelasRepository } from './telas.repository';
import { TiposTelaController } from './tipos-tela.controller';
import { TiposTelaService } from './tipos-tela.service';
import { TiposTelaRepository } from './tipos-tela.repository';

@Module({
  imports: [SucursalesModule],
  controllers: [TelasController, TiposTelaController],
  providers: [TelasService, TelasRepository, TiposTelaService, TiposTelaRepository,
    { provide: CONSULTA_SUCURSAL_ACTIVA, useExisting: SucursalesService },
  ],
})
export class TelasModule {}
