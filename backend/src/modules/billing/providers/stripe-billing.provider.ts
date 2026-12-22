import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe = require('stripe');
import type {
  BillingProvider,
  CreateCheckoutParams,
  CreatePortalParams,
  VerifiedWebhookResult,
} from './billing-provider.interface';

const ZERO_DECIMAL_CURRENCIES = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);

function toMinorUnits(amount: number, currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase())
    ? Math.round(amount)
    : Math.round(amount * 100);
}

function fromMinorUnits(amountMinor: number, currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase())
    ? amountMinor
    : Number((amountMinor / 100).toFixed(2));
}

function extractPeriod(sub: Stripe.Subscription | null | undefined, fallbackDays = 30): {
  desde: string;
  hasta: string;
} {
  const item = sub?.items?.data?.[0] as
    | { current_period_start?: number; current_period_end?: number }
    | undefined;
  const rawSub = sub as unknown as {
    current_period_start?: number;
    current_period_end?: number;
  } | null;

  const startSec = item?.current_period_start ?? rawSub?.current_period_start;
  const endSec = item?.current_period_end ?? rawSub?.current_period_end;

  const startDate = startSec ? new Date(startSec * 1000) : new Date();
  const endDate = endSec
    ? new Date(endSec * 1000)
    : new Date(startDate.getTime() + fallbackDays * 24 * 60 * 60 * 1000);

  return {
    desde: startDate.toISOString(),
    hasta: endDate.toISOString(),
  };
}

@Injectable()
export class StripeBillingProvider implements BillingProvider, OnModuleInit {
  readonly name = 'stripe' as const;
  private readonly logger = new Logger(StripeBillingProvider.name);
  private readonly secretKey: string | undefined;
  private readonly webhookSecret: string | undefined;
  private readonly stripe: Stripe | null;

  constructor(private readonly config: ConfigService) {
    this.secretKey = this.config.get<string>('STRIPE_SECRET_KEY')?.trim() || undefined;
    this.webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET')?.trim() || undefined;
    this.stripe = this.secretKey ? new Stripe(this.secretKey) : null;
  }

  onModuleInit(): void {
    // Capa 10: validación fail-fast — impide arrancar con claves live fuera de producción
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development');
    if (this.secretKey?.startsWith('sk_live_') && nodeEnv !== 'production') {
      throw new Error(
        'SEGURIDAD: Se detectó STRIPE_SECRET_KEY live fuera de NODE_ENV=production. Arranque abortado.',
      );
    }

    if (this.stripe) {
      this.logger.log(`Stripe provider initialized (mode=${this.getMode()})`);
    } else if (this.config.get<string>('BILLING_PROVIDER', 'onvo').toLowerCase() === 'stripe') {
      this.logger.warn('Stripe provider not configured (missing STRIPE_SECRET_KEY).');
    }
  }

  isConfigured(): boolean {
    return this.stripe !== null;
  }

  getMode(): 'test' | 'live' | 'unconfigured' {
    if (!this.secretKey) return 'unconfigured';
    return this.secretKey.startsWith('sk_live_') ? 'live' : 'test';
  }

  private requireClient(): Stripe {
    if (!this.stripe) {
      throw new ServiceUnavailableException({
        code: 'STRIPE_NO_CONFIGURADO',
        message: 'Stripe no está configurado todavía en el servidor.',
      });
    }
    return this.stripe;
  }

  async createCheckoutSession(
    params: CreateCheckoutParams,
  ): Promise<{ url: string; sessionId: string }> {
    const stripe = this.requireClient();
    const currency = params.planMoneda.trim().toLowerCase();
    const interval = params.planDuracionDias >= 360 ? 'year' : 'month';

    // Capa 7: metadatos firmados para verificación cruzada en webhook
    const metadata: Record<string, string> = {
      negocio_id: params.negocioId,
      negocio_slug: params.negocioSlug,
      plan_id: params.planId,
      plan_codigo: params.planCodigo,
      expected_amount: String(params.planPrecio),
      expected_currency: currency.toUpperCase(),
    };

    // Capa 8: Idempotency-Key determinística por ventana de 5 minutos (evita doble cobro)
    const timeBucket = Math.floor(Date.now() / 300_000);
    const idempotencyKey = createHash('sha256')
      .update(`${params.negocioId}:${params.planId}:${timeBucket}`)
      .digest('hex');

    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = params.stripePriceId
      ? { price: params.stripePriceId, quantity: 1 }
      : {
          quantity: 1,
          price_data: {
            currency,
            unit_amount: toMinorUnits(params.planPrecio, currency),
            recurring: { interval },
            product_data: {
              name: `AgendaFlow — ${params.planNombre}`,
              description: `Suscripción ${interval === 'year' ? 'anual' : 'mensual'} para ${params.negocioNombre}`,
            },
          },
        };

    const session = await stripe.checkout.sessions.create(
      {
        mode: 'subscription',
        line_items: [lineItem],
        success_url: params.successUrl,
        cancel_url: params.cancelUrl,
        client_reference_id: params.negocioId,
        metadata,
        subscription_data: { metadata },
        ...(params.existingCustomerId
          ? { customer: params.existingCustomerId }
          : params.customerEmail
            ? { customer_email: params.customerEmail }
            : {}),
        // Capa 10: forzar 3D Secure 2 / SCA en pagos con tarjeta
        payment_method_options: {
          card: {
            request_three_d_secure: 'any',
          },
        },
        allow_promotion_codes: false,
      },
      { idempotencyKey },
    );

    if (!session.url) {
      throw new BadRequestException({
        code: 'CHECKOUT_SIN_URL',
        message: 'No se pudo generar el enlace seguro de pago.',
      });
    }

    return { url: session.url, sessionId: session.id };
  }

  async createCustomerPortalSession(params: CreatePortalParams): Promise<{ url: string }> {
    const stripe = this.requireClient();
    const portal = await stripe.billingPortal.sessions.create({
      customer: params.customerId,
      return_url: params.returnUrl,
    });
    return { url: portal.url };
  }

  async verifyAndParseWebhook(rawBody: Buffer, signature: string): Promise<VerifiedWebhookResult> {
    const stripe = this.requireClient();
    if (!this.webhookSecret) {
      throw new ServiceUnavailableException({
        code: 'WEBHOOK_SECRET_FALTANTE',
        message: 'Falta STRIPE_WEBHOOK_SECRET en el servidor.',
      });
    }

    // Capa 2 & 6: verificación HMAC-SHA256 sobre rawBody + tolerancia anti-replay de 300s (5 min)
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret, 300);
    } catch {
      throw new BadRequestException({
        code: 'WEBHOOK_FIRMA_INVALIDA',
        message: 'Firma criptográfica de webhook inválida o expirada.',
      });
    }

    // Capa 7: re-consulta server-to-server contra la API oficial de Stripe
    switch (event.type) {
      case 'checkout.session.completed': {
        const rawSession = event.data.object as Stripe.Checkout.Session;
        const session = await stripe.checkout.sessions.retrieve(rawSession.id, {
          expand: ['subscription'],
        });

        if (session.payment_status !== 'paid') {
          return { kind: 'ignored', provider: 'stripe', eventId: event.id, eventType: event.type };
        }

        const negocioId = session.metadata?.['negocio_id'] ?? session.client_reference_id ?? '';
        const planId = session.metadata?.['plan_id'] ?? '';
        if (!negocioId || !planId) {
          throw new BadRequestException({
            code: 'METADATA_INCOMPLETA',
            message: 'El evento no contiene negocio_id o plan_id.',
          });
        }

        const subscription =
          typeof session.subscription === 'object' ? session.subscription : null;
        const period = extractPeriod(subscription);
        const currency = (session.currency ?? 'crc').toUpperCase();
        const monto = fromMinorUnits(session.amount_total ?? 0, currency);

        const cardInfo = await this.fetchCardSummary(stripe, subscription);

        return {
          kind: 'payment',
          provider: 'stripe',
          eventId: event.id,
          eventType: event.type,
          negocioId,
          planId,
          monto,
          moneda: currency,
          periodoDesde: period.desde,
          periodoHasta: period.hasta,
          customerId: typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null,
          subscriptionId: subscription?.id ?? (typeof session.subscription === 'string' ? session.subscription : null),
          paymentIntentId:
            typeof session.payment_intent === 'string'
              ? session.payment_intent
              : session.payment_intent?.id ?? null,
          cardBrand: cardInfo.brand,
          cardLast4: cardInfo.last4,
        };
      }

      case 'invoice.paid': {
        const rawInvoice = event.data.object as Stripe.Invoice;
        const invoice = await stripe.invoices.retrieve(rawInvoice.id, {
          expand: ['subscription'],
        });

        if (invoice.status !== 'paid') {
          return { kind: 'ignored', provider: 'stripe', eventId: event.id, eventType: event.type };
        }

        const rawInv = invoice as unknown as {
          subscription?: Stripe.Subscription | string | null;
          payment_intent?: string | { id?: string } | null;
        };
        const subObj =
          typeof rawInv.subscription === 'object' && rawInv.subscription
            ? rawInv.subscription
            : null;
        const negocioId = subObj?.metadata?.['negocio_id'] ?? invoice.metadata?.['negocio_id'] ?? '';
        const planId = subObj?.metadata?.['plan_id'] ?? invoice.metadata?.['plan_id'] ?? '';

        if (!negocioId || !planId) {
          return { kind: 'ignored', provider: 'stripe', eventId: event.id, eventType: event.type };
        }

        const period = extractPeriod(subObj);
        const currency = (invoice.currency ?? 'crc').toUpperCase();
        const monto = fromMinorUnits(invoice.amount_paid ?? 0, currency);
        const cardInfo = await this.fetchCardSummary(stripe, subObj);

        return {
          kind: 'payment',
          provider: 'stripe',
          eventId: event.id,
          eventType: event.type,
          negocioId,
          planId,
          monto,
          moneda: currency,
          periodoDesde: period.desde,
          periodoHasta: period.hasta,
          customerId:
            typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id ?? null,
          subscriptionId:
            subObj?.id ?? (typeof rawInv.subscription === 'string' ? rawInv.subscription : null),
          paymentIntentId:
            typeof rawInv.payment_intent === 'string'
              ? rawInv.payment_intent
              : rawInv.payment_intent?.id ?? invoice.id,
          cardBrand: cardInfo.brand,
          cardLast4: cardInfo.last4,
        };
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice & {
          subscription?: string | { id?: string } | null;
        };
        return {
          kind: 'status',
          provider: 'stripe',
          eventId: event.id,
          eventType: event.type,
          subscriptionId:
            typeof invoice.subscription === 'string'
              ? invoice.subscription
              : invoice.subscription?.id ?? null,
          customerId:
            typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id ?? null,
          nuevoEstado: 'vencida',
          cancelAtPeriodEnd: null,
          motivo: 'Fallo en cobro automático de renovación',
        };
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription;
        return {
          kind: 'status',
          provider: 'stripe',
          eventId: event.id,
          eventType: event.type,
          subscriptionId: sub.id,
          customerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
          nuevoEstado: null,
          cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
          motivo: sub.cancel_at_period_end ? 'Cancelación programada al final del periodo' : null,
        };
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        return {
          kind: 'status',
          provider: 'stripe',
          eventId: event.id,
          eventType: event.type,
          subscriptionId: sub.id,
          customerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
          nuevoEstado: 'cancelada',
          cancelAtPeriodEnd: true,
          motivo: 'Suscripción cancelada en Stripe',
        };
      }

      // Capa 9: reacción automática ante disputas / contracargos y reembolsos
      case 'charge.dispute.created': {
        const dispute = event.data.object as Stripe.Dispute;
        const charge =
          typeof dispute.charge === 'string'
            ? await stripe.charges.retrieve(dispute.charge)
            : dispute.charge;
        return {
          kind: 'status',
          provider: 'stripe',
          eventId: event.id,
          eventType: event.type,
          subscriptionId: null,
          customerId: typeof charge?.customer === 'string' ? charge.customer : charge?.customer?.id ?? null,
          nuevoEstado: 'suspendida',
          cancelAtPeriodEnd: null,
          motivo: `Disputa bancaria recibida (${dispute.reason})`,
        };
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        return {
          kind: 'status',
          provider: 'stripe',
          eventId: event.id,
          eventType: event.type,
          subscriptionId: null,
          customerId: typeof charge.customer === 'string' ? charge.customer : charge.customer?.id ?? null,
          nuevoEstado: 'suspendida',
          cancelAtPeriodEnd: null,
          motivo: 'Cargo reembolsado en Stripe',
        };
      }

      default:
        return { kind: 'ignored', provider: 'stripe', eventId: event.id, eventType: event.type };
    }
  }

  private async fetchCardSummary(
    stripe: Stripe,
    subscription: Stripe.Subscription | null,
  ): Promise<{ brand: string | null; last4: string | null }> {
    try {
      const pmId =
        typeof subscription?.default_payment_method === 'string'
          ? subscription.default_payment_method
          : subscription?.default_payment_method?.id;
      if (!pmId) return { brand: null, last4: null };

      const pm = await stripe.paymentMethods.retrieve(pmId);
      return {
        brand: pm.card?.brand ?? null,
        last4: pm.card?.last4 ?? null,
      };
    } catch {
      return { brand: null, last4: null };
    }
  }
}
