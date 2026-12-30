import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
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
  VerifiedCitaDepositEvent,
  VerifiedPaymentEvent,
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
  amount?: number;
  currency?: string;
  customerId?: string | null;
  metadata?: Record<string, string>;
  paymentMethod?: {
    type?: string;
    card?: {
      brand?: string | null;
      last4?: string | null;
    };
  };
  nextAction?: {
    bankDeposit?: {
      iban?: string;
    };
    [key: string]: unknown;
  };
  iban?: string;
  bankDeposit?: {
    iban?: string;
  };
}

interface OnvoPaymentMethodResponse {
  id?: string;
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
 * Compatibilidad con webhooks heredados de ONVO Pay que envían `X-Webhook-Secret`
 * en lugar de `X-Onvo-Signature`. Compara en tiempo constante y siempre se combina
 * con re-consulta server-to-server (Capa 7).
 */
export function verifyOnvoLegacySecret(receivedSecret: string, expectedSecret: string): void {
  const recBuf = Buffer.from(receivedSecret.trim(), 'utf8');
  const expBuf = Buffer.from(expectedSecret.trim(), 'utf8');
  if (recBuf.length === 0 || recBuf.length !== expBuf.length || !timingSafeEqual(recBuf, expBuf)) {
    throw new BadRequestException({
      code: 'WEBHOOK_FIRMA_INVALIDA',
      message: 'Secreto de webhook ONVO inválido.',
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
  private readonly publishableKey: string | undefined;
  private readonly webhookSecret: string | undefined;
  private readonly sinpeDestination: string;
  private readonly bankIban: string | null;
  private readonly apiBaseUrl: string;

  constructor(private readonly config: ConfigService) {
    this.secretKey = this.config.get<string>('ONVO_SECRET_KEY')?.trim() || undefined;
    this.publishableKey = this.config.get<string>('ONVO_PUBLISHABLE_KEY')?.trim() || undefined;
    this.webhookSecret = this.config.get<string>('ONVO_WEBHOOK_SECRET')?.trim() || undefined;
    this.sinpeDestination = this.config
      .get<string>('ONVO_SINPE_DESTINATION', '+506 7019-6686')
      .trim();
    this.bankIban = this.config.get<string>('ONVO_BANK_IBAN')?.trim() || null;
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
    if (this.publishableKey?.startsWith('onvo_live_') && nodeEnv !== 'production') {
      throw new Error(
        'SEGURIDAD: Se detectó ONVO_PUBLISHABLE_KEY live fuera de NODE_ENV=production. Arranque abortado.',
      );
    }

    if (this.secretKey) {
      this.logger.log(
        `ONVO Pay provider initialized (mode=${this.getMode()}, publishableKey=${this.hasPublishableKey()})`,
      );
    } else if (this.config.get<string>('BILLING_PROVIDER', 'onvo').toLowerCase() !== 'stripe') {
      this.logger.warn('ONVO Pay provider not configured (missing ONVO_SECRET_KEY).');
    }
  }

  hasPublishableKey(): boolean {
    return Boolean(this.publishableKey);
  }

  getPublishableKey(): string | null {
    return this.publishableKey ?? null;
  }

  private normalizeCrPhone(raw: string): string {
    const cleaned = raw.replace(/[\s\-()]/g, '').trim();
    let normalized = cleaned;
    if (/^\d{8}$/.test(cleaned)) {
      normalized = `+506${cleaned}`;
    } else if (/^506\d{8}$/.test(cleaned)) {
      normalized = `+${cleaned}`;
    }
    if (!/^\+\d{10,15}$/.test(normalized)) {
      throw new BadRequestException({
        code: 'TELEFONO_INVALIDO',
        message: 'Ingresá un número de teléfono SINPE válido (ej. 88888888 o +50688888888).',
      });
    }
    return normalized;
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

  /**
   * Crea un PaymentIntent en ONVO Pay para el SDK embebido PCI-DSS (tarjeta),
   * SINPE Móvil automático o transferencia bancaria (SINPE PIN).
   * El monto siempre proviene de public.planes en el servidor.
   */
  async createPaymentIntent(
    params: CreateCheckoutParams,
    metodo: 'tarjeta' | 'sinpe' | 'transferencia',
  ): Promise<{ paymentIntentId: string; status: string; amount: number; currency: string }> {
    this.requireSecretKey();
    const currency = params.planMoneda.trim().toUpperCase();
    const unitAmount = Math.round(params.planPrecio * 100);

    const timeBucket = Math.floor(Date.now() / 60_000);
    const idempotencyKey = createHash('sha256')
      .update(`${params.negocioId}:${params.planId}:${metodo}:${timeBucket}`)
      .digest('hex');

    const intent = await this.onvoRequest<OnvoPaymentIntentResponse>('/v1/payment-intents', {
      method: 'POST',
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        amount: unitAmount,
        currency,
        description: `AgendaFlow — ${params.planNombre} · ${params.negocioNombre}`,
        metadata: {
          negocio_id: params.negocioId,
          negocio_slug: params.negocioSlug,
          plan_id: params.planId,
          plan_codigo: params.planCodigo,
          plan_duracion_dias: String(params.planDuracionDias),
          flow: 'direct_intent',
          metodo,
          expected_amount: String(params.planPrecio),
          expected_currency: currency,
        },
      }),
    });

    if (typeof intent.id !== 'string' || !intent.id) {
      throw new BadRequestException({
        code: 'INTENT_SIN_ID',
        message: 'No se pudo iniciar la orden de pago en ONVO Pay.',
      });
    }

    return {
      paymentIntentId: intent.id,
      status: intent.status ?? 'requires_payment_method',
      amount: params.planPrecio,
      currency,
    };
  }

  async initiateSinpePayment(
    params: CreateCheckoutParams,
    input: {
      phoneNumber: string;
      identificationType: number;
      identification: string;
      holderName: string;
      email: string;
    },
  ): Promise<{
    paymentIntentId: string;
    status: string;
    amount: number;
    currency: string;
    destinationPhone: string;
    mode: 'test' | 'live' | 'unconfigured';
  }> {
    const phone = this.normalizeCrPhone(input.phoneNumber);
    const intent = await this.createPaymentIntent(params, 'sinpe');

    const pm = await this.onvoRequest<OnvoPaymentMethodResponse>('/v1/payment-methods', {
      method: 'POST',
      body: JSON.stringify({
        type: 'mobile_number',
        mobileNumber: {
          number: phone,
          identification: input.identification.trim(),
          identificationType: input.identificationType,
        },
        billing: {
          name: input.holderName.trim(),
          email: input.email.trim(),
        },
      }),
    });

    if (typeof pm.id !== 'string' || !pm.id) {
      throw new BadRequestException({
        code: 'ONVO_API_ERROR',
        message: 'No se pudo registrar el método SINPE Móvil en ONVO Pay.',
      });
    }

    const confirmed = await this.onvoRequest<OnvoPaymentIntentResponse>(
      `/v1/payment-intents/${encodeURIComponent(intent.paymentIntentId)}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify({ paymentMethodId: pm.id }),
      },
    );

    return {
      paymentIntentId: intent.paymentIntentId,
      status: confirmed.status ?? 'processing',
      amount: params.planPrecio,
      currency: intent.currency,
      destinationPhone: this.sinpeDestination,
      mode: this.getMode(),
    };
  }

  async initiateBankDepositPayment(
    params: CreateCheckoutParams,
    input: {
      identificationType: number;
      identification: string;
      holderName: string;
      email: string;
    },
  ): Promise<{
    paymentIntentId: string;
    status: string;
    amount: number;
    currency: string;
    iban: string | null;
    mode: 'test' | 'live' | 'unconfigured';
  }> {
    const intent = await this.createPaymentIntent(params, 'transferencia');

    const pm = await this.onvoRequest<OnvoPaymentMethodResponse>('/v1/payment-methods', {
      method: 'POST',
      body: JSON.stringify({
        type: 'bank_deposit',
        bankDeposit: {
          identification: input.identification.trim(),
          identificationType: input.identificationType,
        },
        billing: {
          name: input.holderName.trim(),
          email: input.email.trim(),
        },
      }),
    });

    if (typeof pm.id !== 'string' || !pm.id) {
      throw new BadRequestException({
        code: 'ONVO_API_ERROR',
        message: 'No se pudo registrar el método de transferencia bancaria en ONVO Pay.',
      });
    }

    const confirmed = await this.onvoRequest<OnvoPaymentIntentResponse>(
      `/v1/payment-intents/${encodeURIComponent(intent.paymentIntentId)}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify({ paymentMethodId: pm.id }),
      },
    );

    const confirmedIban =
      confirmed.nextAction?.bankDeposit?.iban ??
      confirmed.bankDeposit?.iban ??
      confirmed.iban ??
      null;

    return {
      paymentIntentId: intent.paymentIntentId,
      status: confirmed.status ?? 'processing',
      amount: params.planPrecio,
      currency: intent.currency,
      iban: confirmedIban ?? this.bankIban,
      mode: this.getMode(),
    };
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

    // Capa 2 & 6: HMAC-SHA256 sobre rawBody + anti-replay 300s (o secreto heredado X-Webhook-Secret)
    if (signature.includes('t=') && signature.includes('v1=')) {
      verifyOnvoSignature(rawBody, signature, this.webhookSecret, 300);
    } else {
      verifyOnvoLegacySecret(signature, this.webhookSecret);
    }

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

      const canonicalEventId = `onvo_cs:${session.id ?? objId}`;

      return {
        kind: 'payment',
        provider: 'onvo',
        eventId: canonicalEventId,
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

    if (
      normalizedType === 'payment_intent.succeeded' ||
      eventType === 'payment-intent.succeeded'
    ) {
      if (!objId) {
        return { kind: 'ignored', provider: 'onvo', eventId, eventType };
      }

      const pi = await this.onvoRequest<OnvoPaymentIntentResponse>(
        `/v1/payment-intents/${encodeURIComponent(objId)}`,
      );

      if (pi.status !== 'succeeded') {
        return { kind: 'ignored', provider: 'onvo', eventId, eventType };
      }

      const objMeta =
        obj['metadata'] && typeof obj['metadata'] === 'object'
          ? (obj['metadata'] as Record<string, string>)
          : {};
      const meta: Record<string, string> = {
        ...objMeta,
        ...(pi.metadata ?? {}),
      };

      // Evita doble acreditación cuando el PaymentIntent proviene de una Checkout Session
      if (meta['flow'] === 'cita_deposit') {
        const citaId = meta['cita_id'] ?? '';
        const negocioId = meta['negocio_id'] ?? '';
        if (!citaId || !negocioId) {
          return { kind: 'ignored', provider: 'onvo', eventId, eventType };
        }
        const minorAmount =
          typeof pi.amount === 'number'
            ? pi.amount
            : typeof obj['amount'] === 'number'
              ? obj['amount']
              : 0;
        const monto = Number((minorAmount / 100).toFixed(2));
        const moneda = String(pi.currency ?? meta['expected_currency'] ?? 'CRC')
          .trim()
          .toUpperCase();
        const metodo =
          meta['metodo'] ||
          (pi.paymentMethod?.type === 'mobile_number' ? 'sinpe' : 'tarjeta');
        const resolvedId = pi.id ?? objId;

        return {
          kind: 'cita_deposit',
          provider: 'onvo',
          eventId: `onvo_cita_pi:${resolvedId}`,
          eventType: `payment_intent.succeeded:cita_deposit:${metodo}`,
          citaId,
          negocioId,
          monto,
          moneda,
          metodo,
          paymentIntentId: resolvedId,
        };
      }

      if (meta['flow'] !== 'direct_intent') {
        return { kind: 'ignored', provider: 'onvo', eventId, eventType };
      }

      const negocioId = meta['negocio_id'] ?? '';
      const planId = meta['plan_id'] ?? '';
      if (!negocioId || !planId) {
        throw new BadRequestException({
          code: 'METADATA_INCOMPLETA',
          message: 'El payment_intent no contiene negocio_id o plan_id.',
        });
      }

      const minorAmount =
        typeof pi.amount === 'number'
          ? pi.amount
          : typeof obj['amount'] === 'number'
            ? obj['amount']
            : 0;
      const monto = Number((minorAmount / 100).toFixed(2));
      const moneda = String(pi.currency ?? meta['expected_currency'] ?? 'CRC')
        .trim()
        .toUpperCase();

      const duracionDias = Math.max(1, Number(meta['plan_duracion_dias']) || 30);
      const desde = new Date();
      const hasta = new Date(desde.getTime() + duracionDias * 86_400_000);

      const metodo =
        meta['metodo'] ||
        (pi.paymentMethod?.type === 'mobile_number'
          ? 'sinpe'
          : pi.paymentMethod?.type === 'bank_deposit'
            ? 'transferencia'
            : 'tarjeta');
      const canonicalEventId = `onvo_pi:${pi.id ?? objId}`;

      return {
        kind: 'payment',
        provider: 'onvo',
        eventId: canonicalEventId,
        eventType: `payment_intent.succeeded:${metodo}`,
        negocioId,
        planId,
        monto,
        moneda,
        periodoDesde: desde.toISOString(),
        periodoHasta: hasta.toISOString(),
        customerId: pi.customerId ?? null,
        subscriptionId: null,
        paymentIntentId: pi.id ?? objId,
        cardBrand: pi.paymentMethod?.card?.brand ?? null,
        cardLast4: pi.paymentMethod?.card?.last4 ?? null,
      };
    }

    // Otros eventos no manejados se ignoran
    return { kind: 'ignored', provider: 'onvo', eventId, eventType };
  }

  /**
   * Consulta server-to-server (Capa 7) un PaymentIntent en ONVO Pay para confirmar
   * al instante desde el backend cuando el cliente termina de pagar (o reanuda tras 3DS).
   * Usa la clave canónica `onvo_pi:<id>` para que webhook + consulta nunca dupliquen el pago.
   */
  async fetchAndVerifyPaymentIntent(
    paymentIntentId: string,
    expectedNegocioId: string,
  ): Promise<{ status: string; payment: VerifiedPaymentEvent | null }> {
    const pi = await this.onvoRequest<OnvoPaymentIntentResponse>(
      `/v1/payment-intents/${encodeURIComponent(paymentIntentId)}`,
    );

    const meta = pi.metadata ?? {};
    if (meta['negocio_id'] && meta['negocio_id'] !== expectedNegocioId) {
      throw new ForbiddenException({
        code: 'NO_AUTORIZADO',
        message: 'La orden de pago no pertenece a este negocio.',
      });
    }

    const status = String(pi.status ?? 'unknown');
    if (status !== 'succeeded') {
      return { status, payment: null };
    }

    const planId = meta['plan_id'] ?? '';
    if (!planId) {
      throw new BadRequestException({
        code: 'METADATA_INCOMPLETA',
        message: 'La orden de pago no contiene plan_id.',
      });
    }

    const metodo =
      meta['metodo'] ||
      (pi.paymentMethod?.type === 'mobile_number'
        ? 'sinpe'
        : pi.paymentMethod?.type === 'bank_deposit'
          ? 'transferencia'
          : 'tarjeta');

    const minorAmount = typeof pi.amount === 'number' ? pi.amount : 0;
    const monto = Number((minorAmount / 100).toFixed(2));
    const moneda = String(pi.currency ?? meta['expected_currency'] ?? 'CRC')
      .trim()
      .toUpperCase();

    const duracionDias = Math.max(1, Number(meta['plan_duracion_dias']) || 30);
    const desde = new Date();
    const hasta = new Date(desde.getTime() + duracionDias * 86_400_000);
    const resolvedId = pi.id ?? paymentIntentId;

    return {
      status: 'succeeded',
      payment: {
        kind: 'payment',
        provider: 'onvo',
        eventId: `onvo_pi:${resolvedId}`,
        eventType: `payment_intent.succeeded:${metodo}`,
        negocioId: expectedNegocioId,
        planId,
        monto,
        moneda,
        periodoDesde: desde.toISOString(),
        periodoHasta: hasta.toISOString(),
        customerId: pi.customerId ?? null,
        subscriptionId: null,
        paymentIntentId: resolvedId,
        cardBrand: pi.paymentMethod?.card?.brand ?? null,
        cardLast4: pi.paymentMethod?.card?.last4 ?? null,
      },
    };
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

  // ---- Adelantos/señas de citas (Fase 4) ----
  async createDepositPaymentIntent(
    params: {
      citaId: string;
      negocioId: string;
      negocioNombre: string;
      servicioNombre: string;
      monto: number;
      moneda: string;
      tokenAcceso: string;
    },
    metodo: 'tarjeta' | 'sinpe',
  ): Promise<{ paymentIntentId: string; status: string; amount: number; currency: string }> {
    this.requireSecretKey();
    const currency = params.moneda.trim().toUpperCase();
    const unitAmount = Math.round(params.monto * 100);
    const timeBucket = Math.floor(Date.now() / 60_000);
    const idempotencyKey = createHash('sha256')
      .update(`cita:${params.citaId}:${metodo}:${timeBucket}`)
      .digest('hex');

    const intent = await this.onvoRequest<OnvoPaymentIntentResponse>('/v1/payment-intents', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        amount: unitAmount,
        currency,
        description: `Seña ${params.servicioNombre} · ${params.negocioNombre}`,
        metadata: {
          flow: 'cita_deposit',
          cita_id: params.citaId,
          negocio_id: params.negocioId,
          token_acceso: params.tokenAcceso,
          metodo,
          expected_amount: String(params.monto),
          expected_currency: currency,
        },
      }),
    });

    if (typeof intent.id !== 'string' || !intent.id) {
      throw new BadRequestException({
        code: 'INTENT_SIN_ID',
        message: 'No se pudo iniciar el pago de la seña en ONVO Pay.',
      });
    }

    return {
      paymentIntentId: intent.id,
      status: intent.status ?? 'requires_payment_method',
      amount: params.monto,
      currency,
    };
  }

  async initiateDepositSinpe(
    params: {
      citaId: string;
      negocioId: string;
      negocioNombre: string;
      servicioNombre: string;
      monto: number;
      moneda: string;
      tokenAcceso: string;
    },
    input: {
      phoneNumber: string;
      identificationType: number;
      identification: string;
      holderName: string;
      email: string;
    },
  ): Promise<{
    paymentIntentId: string;
    status: string;
    amount: number;
    currency: string;
    destinationPhone: string;
    mode: 'test' | 'live' | 'unconfigured';
  }> {
    const phone = this.normalizeCrPhone(input.phoneNumber);
    const intent = await this.createDepositPaymentIntent(params, 'sinpe');

    const pm = await this.onvoRequest<OnvoPaymentMethodResponse>('/v1/payment-methods', {
      method: 'POST',
      body: JSON.stringify({
        type: 'mobile_number',
        mobileNumber: {
          number: phone,
          identification: input.identification.trim(),
          identificationType: input.identificationType,
        },
        billing: {
          name: input.holderName.trim(),
          email: input.email.trim(),
        },
      }),
    });

    if (typeof pm.id !== 'string' || !pm.id) {
      throw new BadRequestException({
        code: 'ONVO_API_ERROR',
        message: 'No se pudo registrar el método SINPE Móvil en ONVO Pay.',
      });
    }

    const confirmed = await this.onvoRequest<OnvoPaymentIntentResponse>(
      `/v1/payment-intents/${encodeURIComponent(intent.paymentIntentId)}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify({ paymentMethodId: pm.id }),
      },
    );

    return {
      paymentIntentId: intent.paymentIntentId,
      status: confirmed.status ?? 'processing',
      amount: params.monto,
      currency: intent.currency,
      destinationPhone: this.sinpeDestination,
      mode: this.getMode(),
    };
  }

  async fetchAndVerifyDepositIntent(
    paymentIntentId: string,
    expectedCitaId: string,
  ): Promise<{ status: string; deposit: VerifiedCitaDepositEvent | null }> {
    const pi = await this.onvoRequest<OnvoPaymentIntentResponse>(
      `/v1/payment-intents/${encodeURIComponent(paymentIntentId)}`,
    );

    const meta = pi.metadata ?? {};
    if (meta['flow'] !== 'cita_deposit' || meta['cita_id'] !== expectedCitaId) {
      throw new ForbiddenException({
        code: 'NO_AUTORIZADO',
        message: 'La orden de pago no corresponde a esta cita.',
      });
    }

    const status = String(pi.status ?? 'unknown');
    if (status !== 'succeeded') {
      return { status, deposit: null };
    }

    const minorAmount = typeof pi.amount === 'number' ? pi.amount : 0;
    const monto = Number((minorAmount / 100).toFixed(2));
    const moneda = String(pi.currency ?? meta['expected_currency'] ?? 'CRC')
      .trim()
      .toUpperCase();
    const metodo =
      meta['metodo'] ||
      (pi.paymentMethod?.type === 'mobile_number' ? 'sinpe' : 'tarjeta');
    const resolvedId = pi.id ?? paymentIntentId;

    return {
      status: 'succeeded',
      deposit: {
        kind: 'cita_deposit',
        provider: 'onvo',
        eventId: `onvo_cita_pi:${resolvedId}`,
        eventType: `payment_intent.succeeded:cita_deposit:${metodo}`,
        citaId: expectedCitaId,
        negocioId: meta['negocio_id'] ?? '',
        monto,
        moneda,
        metodo,
        paymentIntentId: resolvedId,
      },
    };
  }
}
