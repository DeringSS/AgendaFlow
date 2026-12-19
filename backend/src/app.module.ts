import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SupabaseModule } from './config/supabase.module';
import { SupabaseAuthGuard } from './common/guards/supabase-auth.guard';
import { HealthController } from './modules/health/health.controller';
import { PlanesController } from './modules/planes/planes.controller';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { PortalController } from './modules/portal/portal.controller';
import { CitasPublicasController } from './modules/citas-publicas/citas-publicas.controller';
import { OnboardingController } from './modules/onboarding/onboarding.controller';
import { PanelController } from './modules/panel/panel.controller';
import { SuperAdminController } from './modules/superadmin/superadmin.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 120,
      },
    ]),
    SupabaseModule,
  ],
  controllers: [
    HealthController,
    PlanesController,
    AuthController,
    PortalController,
    CitasPublicasController,
    OnboardingController,
    PanelController,
    SuperAdminController,
  ],
  providers: [
    AuthService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SupabaseAuthGuard },
  ],
})
export class AppModule {}
