export type PlanFeatureKey =
  | 'portal_publico'
  | 'qr_descargable'
  | 'reprogramacion_token'
  | 'login_profesional'
  | 'recordatorios_email'
  | 'reportes_completos'
  | 'lista_espera'
  | 'resenas_verificadas'
  | 'adelantos_onvo'
  | 'multi_sucursal'
  | 'marca_blanca';

export interface Plan {
  id: string;
  codigo: string;
  nombre: string;
  precio: number;
  moneda: string;
  duracion_dias: number;
  max_profesionales: number | null;
  tier?: 'basico' | 'profesional' | 'pro' | null;
  ciclo?: 'mensual' | 'anual' | null;
  features?: Record<string, boolean>;
}

export interface UsoPlan {
  profesionalesActivos: number;
  maxProfesionales: number | null;
}

export interface AuthUser {
  id: string;
  email?: string;
  userMetadata?: Record<string, unknown>;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface RegisterResponse {
  accessToken: string | null;
  refreshToken: string | null;
  requiresEmailConfirmation: boolean;
  user: AuthUser | null;
}

export interface Negocio {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string | null;
  logo_url: string | null;
  portada_url: string | null;
  whatsapp: string | null;
  telefono: string | null;
  direccion: string | null;
  google_maps_url: string | null;
  instagram: string | null;
  color_primario: string;
  moneda: string;
  zona_horaria: string;
  intervalo_slots_min: number;
  anticipacion_min_horas: number;
  ventana_reserva_dias: number;
  cancelacion_limite_horas: number;
  confirmacion_automatica: boolean;
  ocultar_branding?: boolean;
  activo: boolean;
}

export interface NegocioResumen {
  id: string;
  nombre: string;
  slug: string;
  rol: 'owner' | 'admin' | 'profesional';
  activo: boolean;
}

export interface Suscripcion {
  id: string;
  negocio_id: string;
  plan_id: string | null;
  estado: 'trial' | 'activa' | 'vencida' | 'suspendida' | 'cancelada';
  fecha_inicio: string;
  fecha_fin: string;
  provider?: 'manual' | 'stripe' | 'onvo';
  provider_customer_id?: string | null;
  card_brand?: string | null;
  card_last4?: string | null;
  cancel_at_period_end?: boolean;
}

export interface AuthMeResponse {
  user: AuthUser;
  isSuperAdmin: boolean;
  miembro: { id: string; negocio_id: string; rol: 'owner' | 'admin' | 'profesional' } | null;
  miProfesionalId?: string | null;
  negocios?: NegocioResumen[];
  negocio: Negocio | null;
  suscripcion: Suscripcion | null;
  plan?: Plan | null;
  features?: Record<string, boolean>;
  negocioOperativo: boolean;
  enPeriodoGracia?: boolean;
  horasGraciaRestantes?: number;
  uso?: UsoPlan;
}

export interface PortalPayload {
  disponible: boolean;
  negocio: Pick<
    Negocio,
    | 'id'
    | 'slug'
    | 'nombre'
    | 'descripcion'
    | 'logo_url'
    | 'portada_url'
    | 'whatsapp'
    | 'direccion'
    | 'google_maps_url'
    | 'instagram'
    | 'color_primario'
    | 'moneda'
    | 'zona_horaria'
    | 'ventana_reserva_dias'
    | 'ocultar_branding'
  >;
  servicios: Array<{
    id: string;
    nombre: string;
    descripcion: string | null;
    duracion_min: number;
    precio: number;
    requiere_adelanto?: boolean;
    adelanto_tipo?: 'fijo' | 'porcentaje';
    adelanto_valor?: number;
  }>;
  profesionales: Array<{
    id: string;
    nombre: string;
    foto_url: string | null;
    bio: string | null;
    servicio_ids: string[];
  }>;
  resenas_resumen?: {
    promedio: number;
    total: number;
  };
  resenas?: ResenaPublica[];
}

export interface ResumenPanel {
  total: number;
  pendientes: number;
  confirmadas: number;
  completadas: number;
  canceladas: number;
  no_asistio: number;
  ingreso_estimado: number;
  ingreso_real: number;
}

export type EstadoCitaAccion = 'confirmada' | 'completada' | 'no_asistio' | 'cancelada_negocio';

export interface CitaPanel {
  id: string;
  inicio_ts: string;
  fin_ts: string;
  estado: string;
  origen?: string;
  servicio_nombre_snapshot: string;
  duracion_congelada: number;
  precio_congelado: number;
  adelanto_requerido?: number;
  adelanto_pagado?: number;
  expira_pago_en?: string | null;
  notas_cliente?: string | null;
  notas_internas?: string | null;
  clientes: { id: string; nombre: string; whatsapp: string } | null;
  profesionales: { id: string; nombre: string } | null;
}

export interface ApiErrorBody {
  statusCode?: number;
  code?: string;
  message?: string | string[];
}

export interface VerificarSlugResponse {
  disponible: boolean;
  motivo?: 'FORMATO_INVALIDO' | 'RESERVADO' | 'EN_USO' | string;
}

export interface Servicio {
  id: string;
  negocio_id: string;
  nombre: string;
  descripcion: string | null;
  duracion_min: number;
  buffer_min: number;
  precio: number;
  orden: number;
  activo: boolean;
  requiere_adelanto?: boolean;
  adelanto_tipo?: 'fijo' | 'porcentaje';
  adelanto_valor?: number;
}

export interface Profesional {
  id: string;
  negocio_id: string;
  user_id?: string | null;
  nombre: string;
  foto_url: string | null;
  bio: string | null;
  orden: number;
  activo: boolean;
  profesional_servicios?: Array<{ servicio_id: string }>;
}

export interface HorarioLaboral {
  id: string;
  negocio_id: string;
  profesional_id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

export interface IntervaloHorarioInput {
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

export interface Bloqueo {
  id: string;
  negocio_id: string;
  profesional_id: string | null;
  inicio_ts: string;
  fin_ts: string;
  motivo: string | null;
}

export interface Cliente {
  id: string;
  negocio_id: string;
  nombre: string;
  whatsapp: string;
  email: string | null;
  notas: string | null;
  created_at: string;
  total_citas?: number;
  citas_completadas?: number;
  ultima_cita_ts?: string | null;
  ultimo_servicio?: string | null;
  dias_sin_visita?: number | null;
}

export interface ReportePanel {
  resumen: {
    total: number;
    pendientes: number;
    confirmadas: number;
    completadas: number;
    canceladas: number;
    no_asistio: number;
    tasa_no_asistio: number;
    ingreso_estimado: number;
    ingreso_real: number;
    ticket_promedio: number;
  };
  por_profesional: Array<{
    profesional_id: string;
    nombre: string;
    total_citas: number;
    completadas: number;
    no_asistio: number;
    ingreso_real: number;
  }>;
  por_servicio: Array<{
    servicio_nombre: string;
    total_citas: number;
    completadas: number;
    ingreso_real: number;
  }>;
  por_dia: Array<{
    fecha: string;
    total_citas: number;
    completadas: number;
    ingreso_real: number;
  }>;
}

export interface PagoSuscripcion {
  id: string;
  monto: number;
  moneda?: string;
  metodo: string;
  provider?: 'manual' | 'stripe' | 'onvo';
  referencia: string | null;
  periodo_desde: string;
  periodo_hasta: string;
  created_at: string;
  planes: { nombre: string; codigo: string } | null;
}

export interface CitaCreadaPublica {
  token: string;
  estado: string;
  inicio: string;
  fin: string;
  servicio: string;
  precio: number;
  profesional: string;
  adelanto_requerido?: number;
  expira_pago_en?: string | null;
  requiere_pago?: boolean;
}

export interface CitaToken {
  estado: string;
  inicio: string;
  fin: string;
  servicio_id?: string;
  servicio: string;
  duracion_min: number;
  precio: number;
  adelanto_requerido?: number;
  adelanto_pagado?: number;
  expira_pago_en?: string | null;
  cliente_nombre: string;
  profesional_id?: string;
  profesional: string;
  reprogramaciones_count?: number;
  puede_cancelar: boolean;
  puede_reprogramar?: boolean;
  puede_resenar?: boolean;
  resena?: {
    calificacion: number;
    comentario: string | null;
    created_at: string;
  } | null;
  negocio: {
    slug: string;
    nombre: string;
    logo_url: string | null;
    whatsapp: string | null;
    direccion: string | null;
    google_maps_url: string | null;
    color_primario: string;
    moneda: string;
    zona_horaria: string;
    cancelacion_limite_horas: number;
    ventana_reserva_dias?: number;
    ocultar_branding?: boolean;
  };
}

export interface SuperAdminMetricas {
  negocios_total: number;
  negocios_trial: number;
  negocios_activos: number;
  negocios_vencidos: number;
  citas_total: number;
  citas_mes: number;
  ingresos_mes: number;
}

export interface SuperAdminNegocioItem {
  negocio_id: string;
  slug: string;
  nombre: string;
  activo: boolean;
  owner_email: string | null;
  plan_codigo: string | null;
  estado: 'trial' | 'activa' | 'vencida' | 'suspendida' | 'cancelada' | null;
  fecha_fin: string | null;
  total_citas: number;
  created_at: string;
}

export interface SuperAdminNegocioDetalle {
  negocio: Negocio;
  suscripcion: (Suscripcion & { notas?: string | null }) | null;
  pagos: PagoSuscripcion[];
}

export interface BillingStatus {
  provider: string;
  configured: boolean;
  mode: 'test' | 'live' | 'unconfigured';
  providers: {
    stripe: boolean;
    onvo: boolean;
  };
  webhookReady: boolean;
  supportsPortal?: boolean;
  onvoPublishableKeyReady?: boolean;
}

export interface OnvoCardIntentResponse {
  paymentIntentId: string;
  publicKey: string;
  amount: number;
  currency: string;
  mode: 'test' | 'live' | 'unconfigured';
}

export interface OnvoSinpeInstructionResponse {
  paymentIntentId: string;
  status: string;
  amount: number;
  currency: string;
  destinationPhone: string;
  mode: 'test' | 'live' | 'unconfigured';
}

export interface OnvoTransferInstructionResponse {
  paymentIntentId: string;
  status: string;
  amount: number;
  currency: string;
  iban: string | null;
  mode: 'test' | 'live' | 'unconfigured';
}

export interface BillingAuditEntry {
  id: string;
  negocio_id: string | null;
  provider: string;
  action: string;
  event_id: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface InvitacionMiembro {
  id: string;
  negocio_id: string;
  profesional_id: string;
  email: string;
  token: string;
  estado: 'pendiente' | 'aceptada' | 'revocada' | 'expirada';
  expira_en: string;
  created_at: string;
  profesionales?: { id: string; nombre: string } | null;
}

export interface InvitacionCreada {
  id: string;
  token: string;
  email: string;
  estado: string;
  expira_en: string;
  profesional_id: string;
  profesional_nombre: string;
}

export interface InvitacionPublica {
  estado: 'pendiente' | 'aceptada' | 'revocada' | 'expirada';
  expira_en: string;
  email_enmascarado: string;
  negocio_nombre: string;
  negocio_slug: string;
  profesional_nombre: string;
}

export type EstadoListaEspera = 'esperando' | 'notificado' | 'reservado' | 'expirado';

export interface ListaEsperaItem {
  id: string;
  negocio_id: string;
  servicio_id: string;
  profesional_id: string | null;
  fecha_deseada: string;
  nombre: string;
  whatsapp: string;
  email: string | null;
  notas: string | null;
  estado: EstadoListaEspera;
  notificado_en: string | null;
  created_at: string;
  servicios?: { id: string; nombre: string } | null;
  profesionales?: { id: string; nombre: string } | null;
}

export interface ResenaPublica {
  id: string;
  cliente_nombre: string;
  calificacion: number;
  comentario: string | null;
  profesional_nombre: string | null;
  servicio_nombre: string | null;
  created_at: string;
}

export interface ResenaPanel {
  id: string;
  negocio_id: string;
  cita_id: string;
  cliente_nombre: string;
  calificacion: number;
  comentario: string | null;
  visible: boolean;
  created_at: string;
  profesionales?: { id: string; nombre: string } | null;
  servicios?: { id: string; nombre: string } | null;
}

export interface RecordatoriosPanelResponse {
  proximas_citas: Array<{
    cita_id: string;
    inicio_ts: string;
    estado: string;
    servicio: string;
    profesional: string;
    cliente_nombre: string;
    cliente_whatsapp: string;
    cliente_email: string | null;
    token_acceso: string;
    recordatorio_24h_enviado: boolean;
    recordatorio_2h_enviado: boolean;
  }>;
  notificaciones_recientes: Array<{
    id: string;
    cita_id: string | null;
    lista_espera_id: string | null;
    tipo: 'recordatorio_24h' | 'recordatorio_2h' | 'waitlist_disponible';
    canal: 'email' | 'whatsapp';
    destinatario: string;
    mensaje: string | null;
    estado: 'pendiente' | 'enviada' | 'fallida';
    error_detalle: string | null;
    enviado_en: string | null;
    created_at: string;
  }>;
}
