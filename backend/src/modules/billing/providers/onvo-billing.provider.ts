import { Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  BillingProvider,
  CreateCheckoutParams,
  CreatePortalParams,
  VerifiedWebhookResult,
} from './billing-provider.interface';

/**
 * Adapter listo para enchufar ONVO Pay (Costa Rica: tarjetas + SINPE Móvil automático).
 * Cuando tengás credenciales de comercio ONVO Pay, solo implementás estos 3 métodos
 * y cambiás BILLING_PROVIDER=onvo en Render.
 */
@Injectable()
export class OnvoBillingProvider implements BillingProvider {
  readonly name = 'onvo' as const;
  private readonly secretKey: string | undefined;

  constructor(private readonly config: ConfigService) {
    this.secretKey = this.config.get<string>('ONVO_SECRET_KEY')?.trim() || undefined;
  }

  isConfigured(): boolean {
    return Boolean(this.secretKey);
  }

  getMode(): 'test' | 'live' | 'unconfigured' {
    if (!this.secretKey) return 'unconfigured';
    return this.secretKey.includes('test') ? 'test' : 'live';
  }

  async createCheckoutSession(
    _params: CreateCheckoutParams,
  ): Promise<{ url: string; sessionId: string }> {
    throw new NotImplementedException({
      code: 'ONVO_PENDIENTE',
      message: 'El adaptador ONVO Pay está listo para conectar tus credenciales de comercio CR.',
    });
  }

  async createCustomerPortalSession(_params: CreatePortalParams): Promise<{ url: string }> {
    throw new NotImplementedException({
      code: 'ONVO_PENDIENTE',
      message: 'El portal de gestión de ONVO Pay aún no está habilitado.',
    });
  }

  async verifyAndParseWebhook(
    _rawBody: Buffer,
    _signature: string,
  ): Promise<VerifiedWebhookResult> {
    throw new NotImplementedException({
      code: 'ONVO_PENDIENTE',
      message: 'La verificación de webhook ONVO Pay aún no está habilitada.',
    });
  }
}
