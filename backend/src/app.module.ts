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
import { BillingController } from './modules/billing/billing.controller';
import { BillingService } from './modules/billing/billing.service';
import { StripeBillingProvider } from './modules/billing/providers/stripe-billing.provider';
import { OnvoBillingProvider } from './modules/billing/providers/onvo-billing.provider';
import { InvitacionesController } from './modules/invitaciones/invitaciones.controller';
import { NotificacionesController } from './modules/notificaciones/notificaciones.controller';
import { NotificacionesService } from './modules/notificaciones/notificaciones.service';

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
    BillingController,
    InvitacionesController,
    NotificacionesController,
  ],
  providers: [
    AuthService,
    StripeBillingProvider,
    OnvoBillingProvider,
    BillingService,
    NotificacionesService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SupabaseAuthGuard },
  ],
})
export class AppModule {}
