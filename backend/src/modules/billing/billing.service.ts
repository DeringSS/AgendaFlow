import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User } from '@supabase/supabase-js';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';
import { redactSensitive } from '../../common/utils/redact.util';
import type { Json } from '../../common/types/database.types';
import type {
  BillingProvider,
  BillingProviderName,
  CreateCheckoutParams,
  VerifiedCitaDepositEvent,
  VerifiedPaymentEvent,
} from './providers/billing-provider.interface';
import { StripeBillingProvider } from './providers/stripe-billing.provider';
import { OnvoBillingProvider } from './providers/onvo-billing.provider';
import type { CreateBankTransferDto, CreateSinpePaymentDto } from './dto/billing.dto';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly activeProvider: BillingProvider;
  private readonly frontendBaseUrl: string;

  constructor(
    private readonly config: ConfigService,
    private readonly supabase: SupabaseService,
    private readonly stripeProvider: StripeBillingProvider,
    private readonly onvoProvider: OnvoBillingProvider,
  ) {
    const selected = this.config.get<string>('BILLING_PROVIDER', 'onvo').toLowerCase();
    this.activeProvider = selected === 'stripe' ? this.stripeProvider : this.onvoProvider;
    const rawFrontend = this.config.get<string>('FRONTEND_URL', 'http://localhost:4200');
    this.frontendBaseUrl = rawFrontend.split(',')[0].trim().replace(/\/+$/, '');
  }

  getStatus() {
    return {
      provider: this.activeProvider.name,
      configured: this.activeProvider.isConfigured() && this.supabase.hasServiceClient(),
      mode: this.activeProvider.getMode(),
      providers: {
        stripe: this.stripeProvider.isConfigured(),
        onvo: this.onvoProvider.isConfigured(),
      },
      webhookReady: this.supabase.hasServiceClient(),
      supportsPortal: this.activeProvider.name === 'stripe',
      onvoPublishableKeyReady: this.onvoProvider.hasPublishableKey(),
    };
  }

  private async loadAuthorizedCheckoutParams(
    negocioId: string,
    planId: string,
    user: User,
    accessToken: string,
  ): Promise<CreateCheckoutParams> {
    const userClient = this.supabase.getUserClient(accessToken);

    // Verificar pertenencia y rol admin usando RLS del usuario
    const { data: miembro } = await userClient
      .from('miembros_negocio')
      .select('rol')
      .eq('negocio_id', negocioId)
      .eq('user_id', user.id)
      .eq('activo', true)
      .maybeSingle();

    if (!miembro || !['owner', 'admin'].includes(miembro.rol)) {
      throw new ForbiddenException({
        code: 'NO_AUTORIZADO',
        message: 'Solo el administrador del negocio puede gestionar la suscripción.',
      });
    }

    // Capa 3: precio SIEMPRE leído del servidor (nunca del frontend)
    const [negRes, planRes, susRes, profCountRes] = await Promise.all([
      userClient.from('negocios').select('id, nombre, slug').eq('id', negocioId).maybeSingle(),
      userClient.from('planes').select('*').eq('id', planId).eq('activo', true).maybeSingle(),
      userClient
        .from('suscripciones')
        .select('provider, provider_customer_id')
        .eq('negocio_id', negocioId)
        .maybeSingle(),
      userClient
        .from('profesionales')
        .select('id', { count: 'exact', head: true })
        .eq('negocio_id', negocioId)
        .eq('activo', true),
    ]);

    throwIfSupabaseError(negRes.error);
    throwIfSupabaseError(planRes.error);
    throwIfSupabaseError(susRes.error);
    throwIfSupabaseError(profCountRes.error);

    if (!negRes.data) {
      throw new NotFoundException({ code: 'NEGOCIO_NO_ENCONTRADO', message: 'Negocio no encontrado.' });
    }
    if (!planRes.data) {
      throw new NotFoundException({ code: 'PLAN_NO_ENCONTRADO', message: 'Plan no disponible.' });
    }

    const activos = profCountRes.count ?? 0;
    const limiteDestino = planRes.data.max_profesionales;
    if (limiteDestino !== null && activos > limiteDestino) {
      const excedente = activos - limiteDestino;
      throw new ConflictException({
        code: 'DOWNGRADE_EXCEDE_PROFESIONALES',
        message: `Tenés ${activos} profesionales activos y ${planRes.data.nombre} permite hasta ${limiteDestino}. Desactivá ${excedente} antes de cambiar de plan.`,
      });
    }

    const existingCustomerId =
      susRes.data?.provider === this.activeProvider.name
        ? susRes.data.provider_customer_id
        : null;

    return {
      negocioId: negRes.data.id,
      negocioNombre: negRes.data.nombre,
      negocioSlug: negRes.data.slug,
      planId: planRes.data.id,
      planCodigo: planRes.data.codigo,
      planNombre: planRes.data.nombre,
      planPrecio: planRes.data.precio,
      planMoneda: planRes.data.moneda,
      planDuracionDias: planRes.data.duracion_dias,
      stripePriceId: planRes.data.stripe_price_id ?? null,
      customerEmail: user.email,
      existingCustomerId,
      successUrl: `${this.frontendBaseUrl}/panel/suscripcion?checkout=success`,
      cancelUrl: `${this.frontendBaseUrl}/panel/suscripcion?checkout=cancel`,
    };
  }

  async createCheckout(
    negocioId: string,
    planId: string,
    user: User,
    accessToken: string,
    ip: string,
  ) {
    const params = await this.loadAuthorizedCheckoutParams(negocioId, planId, user, accessToken);
    const result = await this.activeProvider.createCheckoutSession(params);

    await this.safeAudit({
      negocioId: params.negocioId,
      actorId: user.id,
      provider: this.activeProvider.name,
      action: 'checkout_initiated',
      eventId: result.sessionId,
      ip,
      metadata: { plan: params.planCodigo, monto: params.planPrecio },
    });

    this.logger.log(
      JSON.stringify(
        redactSensitive({
          event: 'checkout_initiated',
          provider: this.activeProvider.name,
          negocioId: params.negocioId,
          plan: params.planCodigo,
          sessionId: result.sessionId,
        }),
      ),
    );

    return { checkoutUrl: result.url, provider: this.activeProvider.name };
  }

  async createOnvoCardIntent(
    negocioId: string,
    planId: string,
    user: User,
    accessToken: string,
    ip: string,
  ) {
    const publicKey = this.onvoProvider.getPublishableKey();
    if (!publicKey) {
      throw new ServiceUnavailableException({
        code: 'ONVO_PUBLIC_KEY_FALTANTE',
        message: 'Falta ONVO_PUBLISHABLE_KEY en Render para mostrar el formulario embebido de tarjeta.',
      });
    }

    const params = await this.loadAuthorizedCheckoutParams(negocioId, planId, user, accessToken);
    const intent = await this.onvoProvider.createPaymentIntent(params, 'tarjeta');

    await this.safeAudit({
      negocioId: params.negocioId,
      actorId: user.id,
      provider: 'onvo',
      action: 'card_intent_created',
      eventId: intent.paymentIntentId,
      ip,
      metadata: { plan: params.planCodigo, monto: params.planPrecio },
    });

    return {
      paymentIntentId: intent.paymentIntentId,
      publicKey,
      amount: intent.amount,
      currency: intent.currency,
      mode: this.onvoProvider.getMode(),
    };
  }

  async createOnvoSinpePayment(
    dto: CreateSinpePaymentDto,
    user: User,
    accessToken: string,
    ip: string,
  ) {
    const params = await this.loadAuthorizedCheckoutParams(
      dto.negocioId,
      dto.planId,
      user,
      accessToken,
    );
    const result = await this.onvoProvider.initiateSinpePayment(params, {
      phoneNumber: dto.phoneNumber,
      identificationType: dto.identificationType,
      identification: dto.identification,
      holderName: dto.holderName,
      email: dto.email,
    });

    await this.safeAudit({
      negocioId: params.negocioId,
      actorId: user.id,
      provider: 'onvo',
      action: 'sinpe_payment_initiated',
      eventId: result.paymentIntentId,
      ip,
      metadata: { plan: params.planCodigo, monto: params.planPrecio },
    });

    return result;
  }

  async createOnvoBankTransferPayment(
    dto: CreateBankTransferDto,
    user: User,
    accessToken: string,
    ip: string,
  ) {
    const params = await this.loadAuthorizedCheckoutParams(
      dto.negocioId,
      dto.planId,
      user,
      accessToken,
    );
    const result = await this.onvoProvider.initiateBankDepositPayment(params, {
      identificationType: dto.identificationType,
      identification: dto.identification,
      holderName: dto.holderName,
      email: dto.email,
    });

    await this.safeAudit({
      negocioId: params.negocioId,
      actorId: user.id,
      provider: 'onvo',
      action: 'bank_transfer_initiated',
      eventId: result.paymentIntentId,
      ip,
      metadata: { plan: params.planCodigo, monto: params.planPrecio },
    });

    return result;
  }

  async confirmOnvoPaymentIntent(
    negocioId: string,
    paymentIntentId: string,
    user: User,
    accessToken: string,
    ip: string,
  ) {
    const userClient = this.supabase.getUserClient(accessToken);
    const { data: miembro } = await userClient
      .from('miembros_negocio')
      .select('rol')
      .eq('negocio_id', negocioId)
      .eq('user_id', user.id)
      .eq('activo', true)
      .maybeSingle();

    if (!miembro || !['owner', 'admin'].includes(miembro.rol)) {
      throw new ForbiddenException({
        code: 'NO_AUTORIZADO',
        message: 'Solo el administrador del negocio puede confirmar la suscripción.',
      });
    }

    const { status, payment } = await this.onvoProvider.fetchAndVerifyPaymentIntent(
      paymentIntentId,
      negocioId,
    );

    if (!payment) {
      return { confirmed: false, status };
    }

    const result = await this.persistVerifiedPayment(payment, ip);
    return { confirmed: true, status: 'succeeded', result };
  }

  private async persistVerifiedPayment(parsed: VerifiedPaymentEvent, ip: string) {
    const serviceClient = this.supabase.getServiceClient();
    const { data, error } = await serviceClient.rpc('billing_procesar_pago_webhook', {
      p_provider: parsed.provider,
      p_event_id: parsed.eventId,
      p_event_type: parsed.eventType,
      p_negocio_id: parsed.negocioId,
      p_plan_id: parsed.planId,
      p_monto: parsed.monto,
      p_moneda: parsed.moneda,
      p_periodo_desde: parsed.periodoDesde,
      p_periodo_hasta: parsed.periodoHasta,
      p_customer_id: (parsed.customerId || null) as unknown as string,
      p_subscription_id: (parsed.subscriptionId || null) as unknown as string,
      p_payment_intent_id: (parsed.paymentIntentId || null) as unknown as string,
      p_card_brand: parsed.cardBrand ?? undefined,
      p_card_last4: parsed.cardLast4 ?? undefined,
      p_ip: ip,
    });
    throwIfSupabaseError(error);

    this.logger.log(
      JSON.stringify(
        redactSensitive({
          event: 'webhook_payment_processed',
          provider: parsed.provider,
          eventId: parsed.eventId,
          eventType: parsed.eventType,
          negocioId: parsed.negocioId,
          result: data,
        }),
      ),
    );
    return data;
  }

  async createPortal(negocioId: string, user: User, accessToken: string, ip: string) {
    const userClient = this.supabase.getUserClient(accessToken);

    const { data: sus, error } = await userClient
      .from('suscripciones')
      .select('provider, provider_customer_id')
      .eq('negocio_id', negocioId)
      .maybeSingle();

    throwIfSupabaseError(error);

    if (!sus?.provider_customer_id) {
      throw new BadRequestException({
        code: 'SIN_CLIENTE_FACTURACION',
        message: 'Aún no tenés un método de pago registrado con tarjeta.',
      });
    }

    const portal = await this.activeProvider.createCustomerPortalSession({
      customerId: sus.provider_customer_id,
      returnUrl: `${this.frontendBaseUrl}/panel/suscripcion`,
    });

    await this.safeAudit({
      negocioId,
      actorId: user.id,
      provider: this.activeProvider.name,
      action: 'portal_opened',
      ip,
    });

    return { portalUrl: portal.url };
  }

  async handleWebhook(
    providerName: BillingProviderName,
    rawBody: Buffer | undefined,
    signature: string | undefined,
    ip: string,
    eventIdHeader?: string,
  ) {
    if (!rawBody || !signature) {
      await this.safeAudit({
        provider: providerName,
        action: 'webhook_missing_signature',
        ip,
      });
      throw new BadRequestException({
        code: 'WEBHOOK_FIRMA_INVALIDA',
        message: `Falta el cuerpo crudo o la firma del webhook (${providerName}).`,
      });
    }

    const provider = providerName === 'onvo' ? this.onvoProvider : this.stripeProvider;

    let parsed;
    try {
      parsed = await provider.verifyAndParseWebhook(rawBody, signature, eventIdHeader);
    } catch (err) {
      await this.safeAudit({
        provider: providerName,
        action: 'webhook_signature_rejected',
        ip,
      });
      throw err;
    }

    if (parsed.kind === 'ignored') {
      return { received: true, status: 'ignored', eventType: parsed.eventType };
    }

    const serviceClient = this.supabase.getServiceClient();

    if (parsed.kind === 'payment') {
      const data = await this.persistVerifiedPayment(parsed, ip);
      return { received: true, status: 'processed', result: data };
    }

    if (parsed.kind === 'cita_deposit') {
      const data = await this.persistVerifiedCitaDeposit(parsed);
      return { received: true, status: 'processed', result: data };
    }

    const { data, error } = await serviceClient.rpc('billing_procesar_estado_webhook', {
      p_provider: parsed.provider,
      p_event_id: parsed.eventId,
      p_event_type: parsed.eventType,
      p_subscription_id: (parsed.subscriptionId || null) as unknown as string,
      p_customer_id: (parsed.customerId || null) as unknown as string,
      p_nuevo_estado: parsed.nuevoEstado ?? undefined,
      p_cancel_at_period_end: parsed.cancelAtPeriodEnd ?? undefined,
      p_motivo: parsed.motivo ?? undefined,
      p_ip: ip,
    });
    throwIfSupabaseError(error);

    this.logger.log(
      JSON.stringify(
        redactSensitive({
          event: 'webhook_status_processed',
          provider: parsed.provider,
          eventId: parsed.eventId,
          eventType: parsed.eventType,
          result: data,
        }),
      ),
    );
    return { received: true, status: 'processed', result: data };
  }

  // ---- Adelantos/señas de citas públicas (Fase 4) ----
  getDepositPaymentStatus() {
    return {
      onvoConfigured: this.onvoProvider.isConfigured() && this.supabase.hasServiceClient(),
      onvoPublishableKeyReady: this.onvoProvider.hasPublishableKey(),
      mode: this.onvoProvider.getMode(),
    };
  }

  private async loadPayableCitaByToken(token: string) {
    const serviceClient = this.supabase.getServiceClient();
    const { data, error } = await serviceClient.rpc('obtener_cita_pago_interno', {
      p_token: token,
    });
    throwIfSupabaseError(error);
    if (!data || typeof data !== 'object') {
      throw new NotFoundException({
        code: 'CITA_NO_ENCONTRADA',
        message: 'No encontramos la cita solicitada.',
      });
    }
    const row = data as Record<string, unknown>;
    const adelanto = Number(row['adelanto_requerido'] ?? 0);
    const pagado = Number(row['adelanto_pagado'] ?? 0);
    const estado = String(row['estado'] ?? '');
    const expira = row['expira_pago_en'] ? String(row['expira_pago_en']) : null;

    if (adelanto <= 0) {
      throw new BadRequestException({
        code: 'PAGO_NO_REQUERIDO',
        message: 'Esta cita no requiere pago de adelanto.',
      });
    }
    if (pagado >= adelanto || estado !== 'pendiente_pago') {
      throw new BadRequestException({
        code: 'ADELANTO_YA_PAGADO',
        message: 'El adelanto de esta cita ya fue pagado o la cita no está pendiente de pago.',
      });
    }
    if (expira && new Date(expira).getTime() <= Date.now()) {
      throw new BadRequestException({
        code: 'PAGO_EXPIRADO',
        message: 'El plazo para pagar el adelanto de esta cita expiró.',
      });
    }

    return {
      citaId: String(row['cita_id']),
      negocioId: String(row['negocio_id']),
      negocioNombre: String(row['negocio_nombre']),
      servicioNombre: String(row['servicio']),
      monto: adelanto,
      moneda: String(row['moneda'] ?? 'CRC'),
      tokenAcceso: String(row['token_acceso']),
    };
  }

  private async persistVerifiedCitaDeposit(deposit: VerifiedCitaDepositEvent) {
    const serviceClient = this.supabase.getServiceClient();
    const { data, error } = await serviceClient.rpc('confirmar_pago_cita_webhook', {
      p_cita_id: deposit.citaId,
      p_negocio_id: deposit.negocioId,
      p_monto: deposit.monto,
      p_moneda: deposit.moneda,
      p_metodo: deposit.metodo,
      p_payment_intent_id: deposit.paymentIntentId,
    });
    throwIfSupabaseError(error);
    return data;
  }

  async createCitaDepositCardIntent(token: string) {
    const publicKey = this.onvoProvider.getPublishableKey();
    if (!publicKey) {
      throw new ServiceUnavailableException({
        code: 'ONVO_PUBLIC_KEY_FALTANTE',
        message: 'El pago con tarjeta en línea no está habilitado todavía.',
      });
    }
    const cita = await this.loadPayableCitaByToken(token);
    const intent = await this.onvoProvider.createDepositPaymentIntent(cita, 'tarjeta');
    return {
      paymentIntentId: intent.paymentIntentId,
      publicKey,
      amount: intent.amount,
      currency: intent.currency,
      mode: this.onvoProvider.getMode(),
    };
  }

  async createCitaDepositSinpe(
    token: string,
    input: {
      phoneNumber: string;
      identificationType: number;
      identification: string;
      holderName: string;
      email: string;
    },
  ) {
    const cita = await this.loadPayableCitaByToken(token);
    return this.onvoProvider.initiateDepositSinpe(cita, input);
  }

  async confirmCitaDepositIntent(token: string, paymentIntentId: string) {
    const serviceClient = this.supabase.getServiceClient();
    const { data: citaRaw, error } = await serviceClient.rpc('obtener_cita_pago_interno', {
      p_token: token,
    });
    throwIfSupabaseError(error);
    if (!citaRaw || typeof citaRaw !== 'object') {
      throw new NotFoundException({
        code: 'CITA_NO_ENCONTRADA',
        message: 'No encontramos la cita solicitada.',
      });
    }
    const citaId = String((citaRaw as Record<string, unknown>)['cita_id']);
    const { status, deposit } = await this.onvoProvider.fetchAndVerifyDepositIntent(
      paymentIntentId,
      citaId,
    );
    if (!deposit) {
      return { confirmed: false, status };
    }
    const result = await this.persistVerifiedCitaDeposit(deposit);
    return { confirmed: true, status: 'succeeded', result };
  }

  async listAuditLog(accessToken: string, negocioId?: string) {
    let query = this.supabase
      .getUserClient(accessToken)
      .from('billing_audit_log')
      .select('id, negocio_id, provider, action, event_id, ip_address, metadata, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    if (negocioId) {
      query = query.eq('negocio_id', negocioId);
    }

    const { data, error } = await query;
    throwIfSupabaseError(error);
    return data ?? [];
  }

  private async safeAudit(entry: {
    negocioId?: string;
    actorId?: string;
    provider: string;
    action: string;
    eventId?: string;
    ip?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    if (!this.supabase.hasServiceClient()) return;
    try {
      await this.supabase.getServiceClient().rpc('billing_registrar_auditoria', {
        p_negocio_id: entry.negocioId ?? (null as unknown as string),
        p_actor_id: entry.actorId ?? (null as unknown as string),
        p_provider: entry.provider,
        p_action: entry.action,
        p_event_id: entry.eventId ?? undefined,
        p_ip: entry.ip ?? undefined,
        p_metadata: (redactSensitive(entry.metadata ?? {}) ?? {}) as Json,
      });
    } catch (err) {
      this.logger.warn(`Audit write failed: ${err instanceof Error ? err.message : 'unknown'}`);
    }
  }
}
