import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  BillingProvider,
  CreateCheckoutParams,
  CreatePortalParams,
  VerifiedWebhookResult,
} from './billing-provider.interface';

interface OnvoCheckoutLineItem {
  quantity?: number;
  price?: {
    unitAmount?: number;
    currency?: string;
  };
}

interface OnvoCheckoutSessionResponse {
  id?: string;
  url?: string;
  status?: string;
  paymentStatus?: string;
  amountTotal?: number;
  currency?: string;
  customerId?: string | null;
  subscriptionId?: string | null;
  paymentIntentId?: string | null;
  lineItems?: OnvoCheckoutLineItem[];
  metadata?: Record<string, string>;
}

interface OnvoPaymentIntentResponse {
  id?: string;
  status?: string;
  paymentMethod?: {
    card?: {
      brand?: string | null;
      last4?: string | null;
    };
  };
}

interface OnvoSubscriptionResponse {
  id?: string;
  status?: string;
  customerId?: string | null;
  metadata?: Record<string, string>;
}

interface OnvoWebhookEnvelope {
  id?: string;
  type?: string;
  data?: {
    object?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

/**
 * Capa 2 & 6: Verifica la firma HMAC-SHA256 de ONVO Pay (`X-Onvo-Signature: t=...,v1=...`)
 * sobre el cuerpo crudo, soporta rotación de claves (múltiples v1) y rechaza eventos
 * fuera de la ventana anti-replay (por defecto 300 segundos).
 */
export function verifyOnvoSignature(
  rawBody: Buffer,
  signatureHeader: string,
  secret: string,
  toleranceSeconds = 300,
): void {
  const parts = signatureHeader
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const timestampPart = parts.find((p) => p.startsWith('t='));
  const signatureParts = parts.filter((p) => p.startsWith('v1='));

  if (!timestampPart || signatureParts.length === 0) {
    throw new BadRequestException({
      code: 'WEBHOOK_FIRMA_INVALIDA',
      message: 'Firma criptográfica de webhook ONVO inválida o incompleta.',
    });
  }

  const timestampStr = timestampPart.slice(2).trim();
  if (!/^\d+$/.test(timestampStr)) {
    throw new BadRequestException({
      code: 'WEBHOOK_FIRMA_INVALIDA',
      message: 'Marca de tiempo inválida en firma ONVO.',
    });
  }

  const timestamp = Number.parseInt(timestampStr, 10);
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > toleranceSeconds) {
    throw new BadRequestException({
      code: 'WEBHOOK_FIRMA_INVALIDA',
      message: 'Firma criptográfica de webhook ONVO expirada.',
    });
  }

  const signedPayload = `${timestampStr}.${rawBody.toString('utf8')}`;
  const expectedHex = createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  const isValid = signatureParts.some((sigPart) => {
    const candidate = sigPart.slice(3).trim();
    if (!/^[0-9a-f]+$/i.test(candidate)) return false;
    const candidateBuf = Buffer.from(candidate, 'hex');
    if (candidateBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(expectedBuf, candidateBuf);
  });

  if (!isValid) {
    throw new BadRequestException({
      code: 'WEBHOOK_FIRMA_INVALIDA',
      message: 'Firma criptográfica de webhook ONVO inválida o expirada.',
    });
  }
}

/**
 * Adapter oficial de ONVO Pay (Costa Rica: tarjetas CRC/USD + SINPE Móvil)
 * cumpliendo las 10 capas de seguridad de AgendaFlow.
 */
@Injectable()
export class OnvoBillingProvider implements BillingProvider, OnModuleInit {
  readonly name = 'onvo' as const;
  private readonly logger = new Logger(OnvoBillingProvider.name);
  private readonly secretKey: string | undefined;
  private readonly webhookSecret: string | undefined;
  private readonly apiBaseUrl: string;

  constructor(private readonly config: ConfigService) {
    this.secretKey = this.config.get<string>('ONVO_SECRET_KEY')?.trim() || undefined;
    this.webhookSecret = this.config.get<string>('ONVO_WEBHOOK_SECRET')?.trim() || undefined;
    const rawBase = this.config.get<string>('ONVO_API_BASE_URL', 'https://api.onvopay.com').trim();
    this.apiBaseUrl = rawBase.replace(/\/+$/, '');
  }

  onModuleInit(): void {
    // Capa 10: validación fail-fast — impide arrancar con claves live fuera de producción
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development');
    if (this.secretKey?.startsWith('onvo_live_') && nodeEnv !== 'production') {
      throw new Error(
        'SEGURIDAD: Se detectó ONVO_SECRET_KEY live fuera de NODE_ENV=production. Arranque abortado.',
      );
    }

    if (this.secretKey) {
      this.logger.log(`ONVO Pay provider initialized (mode=${this.getMode()})`);
    } else {
      this.logger.warn('ONVO Pay provider not configured (missing ONVO_SECRET_KEY).');
    }
  }

  isConfigured(): boolean {
    return Boolean(this.secretKey);
  }

  getMode(): 'test' | 'live' | 'unconfigured' {
    if (!this.secretKey) return 'unconfigured';
    return this.secretKey.startsWith('onvo_live_') ? 'live' : 'test';
  }

  private requireSecretKey(): string {
    if (!this.secretKey) {
      throw new ServiceUnavailableException({
        code: 'ONVO_NO_CONFIGURADO',
        message: 'ONVO Pay no está configurado todavía en el servidor.',
      });
    }
    return this.secretKey;
  }

  private async onvoRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
    const secretKey = this.requireSecretKey();
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${secretKey}`);
    headers.set('Accept', 'application/json');
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    let res: Response;
    try {
      res = await fetch(`${this.apiBaseUrl}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new BadRequestException({
        code: 'ONVO_API_ERROR',
        message: 'No se pudo conectar con la API de ONVO Pay.',
      });
    }

    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const apiMsg =
        typeof parsed?.['message'] === 'string'
          ? parsed['message']
          : typeof parsed?.['error'] === 'string'
            ? parsed['error']
            : `HTTP ${res.status}`;
      this.logger.warn(`ONVO Pay API error on ${path}: ${res.status}`);
      throw new BadRequestException({
        code: 'ONVO_API_ERROR',
        message: `Error de ONVO Pay: ${apiMsg}`,
      });
    }

    return (parsed ?? {}) as T;
  }

  async createCheckoutSession(
    params: CreateCheckoutParams,
  ): Promise<{ url: string; sessionId: string }> {
    this.requireSecretKey();
    const currency = params.planMoneda.trim().toUpperCase();
    // ONVO requiere el monto como entero en la unidad menor (céntimos para CRC, centavos para USD)
    const unitAmount = Math.round(params.planPrecio * 100);
    const ciclo = params.planDuracionDias >= 360 ? 'Anual' : 'Mensual';

    // Capa 8: Idempotency-Key determinística por ventana de 5 minutos (evita doble cobro)
    const timeBucket = Math.floor(Date.now() / 300_000);
    const idempotencyKey = createHash('sha256')
      .update(`${params.negocioId}:${params.planId}:${timeBucket}`)
      .digest('hex');

    // Capa 7: metadatos para verificación cruzada en webhook
    const metadata: Record<string, string> = {
      negocio_id: params.negocioId,
      negocio_slug: params.negocioSlug,
      plan_id: params.planId,
      plan_codigo: params.planCodigo,
      plan_duracion_dias: String(params.planDuracionDias),
      expected_amount: String(params.planPrecio),
      expected_currency: currency,
    };

    const session = await this.onvoRequest<OnvoCheckoutSessionResponse>(
      '/v1/checkout/sessions/one-time-link',
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          lineItems: [
            {
              quantity: 1,
              unitAmount,
              currency,
              description: `AgendaFlow — ${params.planNombre} (${ciclo}) · ${params.negocioNombre}`,
            },
          ],
          ...(params.customerEmail ? { customerEmail: params.customerEmail } : {}),
          redirectUrl: params.successUrl,
          cancelUrl: params.cancelUrl,
          metadata,
        }),
      },
    );

    if (
      typeof session.id !== 'string' ||
      !session.id ||
      typeof session.url !== 'string' ||
      !session.url.startsWith('https://')
    ) {
      throw new BadRequestException({
        code: 'CHECKOUT_SIN_URL',
        message: 'No se pudo generar un enlace seguro de pago en ONVO Pay.',
      });
    }

    return { url: session.url, sessionId: session.id };
  }

  async createCustomerPortalSession(_params: CreatePortalParams): Promise<{ url: string }> {
    throw new BadRequestException({
      code: 'PORTAL_NO_DISPONIBLE_ONVO',
      message:
        'ONVO Pay no utiliza portal externo; podés renovar o cambiar de plan directamente desde los planes disponibles.',
    });
  }

  async verifyAndParseWebhook(
    rawBody: Buffer,
    signature: string,
    eventIdHeader?: string,
  ): Promise<VerifiedWebhookResult> {
    this.requireSecretKey();
    if (!this.webhookSecret) {
      throw new ServiceUnavailableException({
        code: 'WEBHOOK_SECRET_FALTANTE',
        message: 'Falta ONVO_WEBHOOK_SECRET en el servidor.',
      });
    }

    // Capa 2 & 6: HMAC-SHA256 sobre rawBody + tolerancia anti-replay de 300s
    verifyOnvoSignature(rawBody, signature, this.webhookSecret, 300);

    let payload: OnvoWebhookEnvelope;
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as OnvoWebhookEnvelope;
    } catch {
      throw new BadRequestException({
        code: 'WEBHOOK_PAYLOAD_INVALIDO',
        message: 'El cuerpo del webhook ONVO no es JSON válido.',
      });
    }

    const eventType = String(payload.type ?? '').trim();
    const obj = (payload.data?.object ?? payload.data ?? {}) as Record<string, unknown>;
    const objId = typeof obj['id'] === 'string' ? obj['id'].trim() : '';
    const eventId = String(payload.id ?? eventIdHeader ?? objId).trim();

    if (!eventId || !eventType) {
      throw new BadRequestException({
        code: 'WEBHOOK_PAYLOAD_INVALIDO',
        message: 'El evento ONVO no contiene id o type válido.',
      });
    }

    const normalizedType = eventType.replace(/-/g, '_').replace(/\./g, '.');

    // Capa 7: re-consulta server-to-server contra la API oficial de ONVO Pay
    if (
      normalizedType === 'checkout_session.succeeded' ||
      eventType === 'checkout-session.succeeded'
    ) {
      if (!objId) {
        throw new BadRequestException({
          code: 'WEBHOOK_PAYLOAD_INVALIDO',
          message: 'El evento checkout_session.succeeded no contiene id de sesión.',
        });
      }

      const session = await this.onvoRequest<OnvoCheckoutSessionResponse>(
        `/v1/checkout/sessions/${encodeURIComponent(objId)}`,
      );

      if (session.paymentStatus !== 'paid') {
        return { kind: 'ignored', provider: 'onvo', eventId, eventType };
      }

      const objMeta =
        obj['metadata'] && typeof obj['metadata'] === 'object'
          ? (obj['metadata'] as Record<string, string>)
          : {};
      const meta: Record<string, string> = {
        ...objMeta,
        ...(session.metadata ?? {}),
      };

      const negocioId = meta['negocio_id'] ?? '';
      const planId = meta['plan_id'] ?? '';
      if (!negocioId || !planId) {
        throw new BadRequestException({
          code: 'METADATA_INCOMPLETA',
          message: 'El evento no contiene negocio_id o plan_id.',
        });
      }

      let minorAmount: number;
      if (typeof session.amountTotal === 'number') {
        minorAmount = session.amountTotal;
      } else if (Array.isArray(session.lineItems) && session.lineItems.length > 0) {
        minorAmount = session.lineItems.reduce(
          (sum, item) => sum + (item.price?.unitAmount ?? 0) * (item.quantity ?? 1),
          0,
        );
      } else if (typeof obj['amountTotal'] === 'number') {
        minorAmount = obj['amountTotal'];
      } else {
        minorAmount = 0;
      }

      const monto = Number((minorAmount / 100).toFixed(2));
      const moneda = String(
        session.currency ??
          session.lineItems?.[0]?.price?.currency ??
          meta['expected_currency'] ??
          'CRC',
      )
        .trim()
        .toUpperCase();

      const duracionDias = Math.max(1, Number(meta['plan_duracion_dias']) || 30);
      const desde = new Date();
      const hasta = new Date(desde.getTime() + duracionDias * 86_400_000);

      const paymentIntentId =
        typeof session.paymentIntentId === 'string' && session.paymentIntentId
          ? session.paymentIntentId
          : session.id ?? objId;

      const cardInfo = await this.fetchCardSummary(session.paymentIntentId ?? null);

      return {
        kind: 'payment',
        provider: 'onvo',
        eventId,
        eventType,
        negocioId,
        planId,
        monto,
        moneda,
        periodoDesde: desde.toISOString(),
        periodoHasta: hasta.toISOString(),
        customerId: session.customerId ?? null,
        subscriptionId: session.subscriptionId ?? null,
        paymentIntentId,
        cardBrand: cardInfo.brand,
        cardLast4: cardInfo.last4,
      };
    }

    if (
      normalizedType === 'subscription_renewal.succeeded' ||
      eventType === 'subscription.renewal.succeeded'
    ) {
      const subscriptionId =
        typeof obj['subscriptionId'] === 'string' ? obj['subscriptionId'].trim() : '';
      if (!subscriptionId) {
        return { kind: 'ignored', provider: 'onvo', eventId, eventType };
      }

      const sub = await this.onvoRequest<OnvoSubscriptionResponse>(
        `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
      );

      if (sub.status !== 'active') {
        return { kind: 'ignored', provider: 'onvo', eventId, eventType };
      }

      const objMeta =
        obj['metadata'] && typeof obj['metadata'] === 'object'
          ? (obj['metadata'] as Record<string, string>)
          : {};
      const meta: Record<string, string> = {
        ...objMeta,
        ...(sub.metadata ?? {}),
      };

      const negocioId = meta['negocio_id'] ?? '';
      const planId = meta['plan_id'] ?? '';
      if (!negocioId || !planId) {
        return { kind: 'ignored', provider: 'onvo', eventId, eventType };
      }

      const totalMinor = typeof obj['total'] === 'number' ? obj['total'] : 0;
      const monto = Number((totalMinor / 100).toFixed(2));
      const moneda = String(obj['currency'] ?? meta['expected_currency'] ?? 'CRC')
        .trim()
        .toUpperCase();

      const periodoDesde =
        typeof obj['periodStart'] === 'string' && obj['periodStart']
          ? new Date(obj['periodStart']).toISOString()
          : new Date().toISOString();
      const periodoHasta =
        typeof obj['periodEnd'] === 'string' && obj['periodEnd']
          ? new Date(obj['periodEnd']).toISOString()
          : new Date(Date.now() + 30 * 86_400_000).toISOString();

      return {
        kind: 'payment',
        provider: 'onvo',
        eventId,
        eventType,
        negocioId,
        planId,
        monto,
        moneda,
        periodoDesde,
        periodoHasta,
        customerId: sub.customerId ?? (typeof obj['customerId'] === 'string' ? obj['customerId'] : null),
        subscriptionId,
        paymentIntentId: objId || eventId,
        cardBrand: null,
        cardLast4: null,
      };
    }

    if (
      normalizedType === 'subscription_renewal.failed' ||
      eventType === 'subscription.renewal.failed'
    ) {
      return {
        kind: 'status',
        provider: 'onvo',
        eventId,
        eventType,
        subscriptionId:
          typeof obj['subscriptionId'] === 'string' ? obj['subscriptionId'].trim() || null : null,
        customerId:
          typeof obj['customerId'] === 'string' ? obj['customerId'].trim() || null : null,
        nuevoEstado: 'vencida',
        cancelAtPeriodEnd: null,
        motivo: 'Fallo en cobro automático de renovación (ONVO Pay)',
      };
    }

    // Otros eventos (incluye payment_intent.succeeded para evitar doble acreditación) se ignoran
    return { kind: 'ignored', provider: 'onvo', eventId, eventType };
  }

  private async fetchCardSummary(
    paymentIntentId: string | null,
  ): Promise<{ brand: string | null; last4: string | null }> {
    if (!paymentIntentId) return { brand: null, last4: null };
    try {
      const pi = await this.onvoRequest<OnvoPaymentIntentResponse>(
        `/v1/payment-intents/${encodeURIComponent(paymentIntentId)}`,
      );
      return {
        brand: pi.paymentMethod?.card?.brand ?? null,
        last4: pi.paymentMethod?.card?.last4 ?? null,
      };
    } catch {
      return { brand: null, last4: null };
    }
  }
}
