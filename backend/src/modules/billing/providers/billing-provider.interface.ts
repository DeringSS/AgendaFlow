export type BillingProviderName = 'stripe' | 'onvo';

export interface CreateCheckoutParams {
  negocioId: string;
  negocioNombre: string;
  negocioSlug: string;
  planId: string;
  planCodigo: string;
  planNombre: string;
  planPrecio: number;
  planMoneda: string;
  planDuracionDias: number;
  stripePriceId: string | null;
  customerEmail?: string;
  existingCustomerId?: string | null;
  successUrl: string;
  cancelUrl: string;
}

export interface CreatePortalParams {
  customerId: string;
  returnUrl: string;
}

export interface VerifiedPaymentEvent {
  kind: 'payment';
  provider: BillingProviderName;
  eventId: string;
  eventType: string;
  negocioId: string;
  planId: string;
  monto: number;
  moneda: string;
  periodoDesde: string;
  periodoHasta: string;
  customerId: string | null;
  subscriptionId: string | null;
  paymentIntentId: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
}

export interface VerifiedStatusEvent {
  kind: 'status';
  provider: BillingProviderName;
  eventId: string;
  eventType: string;
  subscriptionId: string | null;
  customerId: string | null;
  nuevoEstado: 'trial' | 'activa' | 'vencida' | 'suspendida' | 'cancelada' | null;
  cancelAtPeriodEnd: boolean | null;
  motivo: string | null;
}

export interface VerifiedCitaDepositEvent {
  kind: 'cita_deposit';
  provider: BillingProviderName;
  eventId: string;
  eventType: string;
  citaId: string;
  negocioId: string;
  monto: number;
  moneda: string;
  metodo: string;
  paymentIntentId: string;
}

export interface IgnoredWebhookEvent {
  kind: 'ignored';
  provider: BillingProviderName;
  eventId: string;
  eventType: string;
}

export type VerifiedWebhookResult =
  | VerifiedPaymentEvent
  | VerifiedStatusEvent
  | VerifiedCitaDepositEvent
  | IgnoredWebhookEvent;

export interface BillingProvider {
  readonly name: BillingProviderName;
  isConfigured(): boolean;
  getMode(): 'test' | 'live' | 'unconfigured';
  createCheckoutSession(params: CreateCheckoutParams): Promise<{ url: string; sessionId: string }>;
  createCustomerPortalSession(params: CreatePortalParams): Promise<{ url: string }>;
  verifyAndParseWebhook(
    rawBody: Buffer,
    signature: string,
    eventIdHeader?: string,
  ): Promise<VerifiedWebhookResult>;
}
