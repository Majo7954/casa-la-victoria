import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, minutes } from '@nestjs/throttler';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SupabaseModule } from './supabase/supabase.module';
import { AuthModule } from './auth/auth.module';
import { AuthGuard } from './auth/guards/auth.guard';
import { PermissionsGuard } from './auth/guards/permissions.guard';

import { UsuariosModule } from './usuarios/usuarios.module';
import { SucursalesModule } from './sucursales/sucursales.module';
import { TelasModule } from './telas/telas.module';
import { ProveedoresModule } from './proveedores/proveedores.module';
import { RecepcionesModule } from './recepciones/recepciones.module';
import { InventarioModule } from './inventario/inventario.module';
import { CajasModule } from './cajas/cajas.module';
import { VentasModule } from './ventas/ventas.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: minutes(1),
          limit: 5,
        },
      ],
      errorMessage:
        'Demasiadas solicitudes. Intente nuevamente más tarde.',
    }),
    SupabaseModule,
    AuthModule,
    UsuariosModule,
    SucursalesModule,
    TelasModule,
    ProveedoresModule,
    RecepcionesModule,
    InventarioModule,
    CajasModule,
    VentasModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
})
export class AppModule {}
