import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../config/environment';
import type {
  BillingAuditEntry,
  BillingStatus,
  Bloqueo,
  CitaPanel,
  Cliente,
  EstadoCitaAccion,
  EstadoListaEspera,
  HorarioLaboral,
  IntervaloHorarioInput,
  InvitacionCreada,
  InvitacionMiembro,
  ListaEsperaItem,
  Negocio,
  OnvoCardIntentResponse,
  OnvoSinpeInstructionResponse,
  OnvoTransferInstructionResponse,
  PagoSuscripcion,
  Plan,
  Profesional,
  RecordatoriosPanelResponse,
  ReportePanel,
  ResenaPanel,
  ResumenPanel,
  Servicio,
  VerificarSlugResponse,
} from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class PanelApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  // ---- Onboarding ----
  verificarSlug(slug: string): Promise<VerificarSlugResponse> {
    return firstValueFrom(
      this.http.get<VerificarSlugResponse>(
        `${this.apiUrl}/onboarding/slug/${encodeURIComponent(slug)}`,
      ),
    );
  }

  registrarNegocio(payload: {
    nombre: string;
    slug: string;
    whatsapp?: string;
    nombreProfesional?: string;
  }): Promise<{ negocioId: string }> {
    return firstValueFrom(
      this.http.post<{ negocioId: string }>(`${this.apiUrl}/onboarding/negocio`, payload),
    );
  }

  crearSucursal(payload: {
    nombre: string;
    slug: string;
    whatsapp?: string;
    nombreProfesional?: string;
  }): Promise<{ negocioId: string }> {
    return firstValueFrom(
      this.http.post<{ negocioId: string }>(`${this.apiUrl}/onboarding/sucursal`, payload),
    );
  }

  // ---- Agenda y Citas ----
  obtenerResumen(negocioId: string, fecha: string): Promise<ResumenPanel> {
    return firstValueFrom(
      this.http.get<ResumenPanel>(`${this.apiUrl}/panel/resumen`, {
        params: { negocioId, fecha },
      }),
    );
  }

  obtenerReporte(negocioId: string, desde: string, hasta: string): Promise<ReportePanel> {
    return firstValueFrom(
      this.http.get<ReportePanel>(`${this.apiUrl}/panel/reportes`, {
        params: { negocioId, desde, hasta },
      }),
    );
  }

  listarCitas(
    negocioId: string,
    range?: { desde?: string; hasta?: string },
  ): Promise<CitaPanel[]> {
    const params: Record<string, string> = { negocioId };
    if (range?.desde) params['desde'] = range.desde;
    if (range?.hasta) params['hasta'] = range.hasta;
    return firstValueFrom(this.http.get<CitaPanel[]>(`${this.apiUrl}/panel/citas`, { params }));
  }

  crearCitaManual(payload: {
    negocioId: string;
    servicioId: string;
    profesionalId: string;
    inicio: string;
    clienteNombre: string;
    clienteWhatsapp: string;
    notasInternas?: string;
  }): Promise<{ citaId: string }> {
    return firstValueFrom(
      this.http.post<{ citaId: string }>(`${this.apiUrl}/panel/citas`, payload),
    );
  }

  cambiarEstadoCita(
    citaId: string,
    estado: EstadoCitaAccion,
    motivo?: string,
  ): Promise<{ ok: boolean }> {
    return firstValueFrom(
      this.http.patch<{ ok: boolean }>(`${this.apiUrl}/panel/citas/${citaId}/estado`, {
        estado,
        motivo: motivo?.trim() || undefined,
      }),
    );
  }

  // ---- Servicios ----
  listarServicios(negocioId: string): Promise<Servicio[]> {
    return firstValueFrom(
      this.http.get<Servicio[]>(`${this.apiUrl}/panel/servicios`, {
        params: { negocioId },
      }),
    );
  }

  crearServicio(payload: {
    negocioId: string;
    nombre: string;
    descripcion?: string;
    duracionMin: number;
    bufferMin?: number;
    precio: number;
    orden?: number;
    activo?: boolean;
    requiereAdelanto?: boolean;
    adelantoTipo?: 'fijo' | 'porcentaje';
    adelantoValor?: number;
  }): Promise<Servicio> {
    return firstValueFrom(this.http.post<Servicio>(`${this.apiUrl}/panel/servicios`, payload));
  }

  actualizarServicio(
    id: string,
    payload: {
      nombre?: string;
      descripcion?: string | null;
      duracionMin?: number;
      bufferMin?: number;
      precio?: number;
      orden?: number;
      activo?: boolean;
      requiereAdelanto?: boolean;
      adelantoTipo?: 'fijo' | 'porcentaje';
      adelantoValor?: number;
    },
  ): Promise<Servicio> {
    return firstValueFrom(
      this.http.patch<Servicio>(`${this.apiUrl}/panel/servicios/${id}`, payload),
    );
  }

  eliminarServicio(id: string): Promise<{ ok: boolean }> {
    return firstValueFrom(this.http.delete<{ ok: boolean }>(`${this.apiUrl}/panel/servicios/${id}`));
  }

  // ---- Profesionales ----
  listarProfesionales(negocioId: string): Promise<Profesional[]> {
    return firstValueFrom(
      this.http.get<Profesional[]>(`${this.apiUrl}/panel/profesionales`, {
        params: { negocioId },
      }),
    );
  }

  crearProfesional(payload: {
    negocioId: string;
    nombre: string;
    bio?: string;
    activo?: boolean;
  }): Promise<Profesional> {
    return firstValueFrom(
      this.http.post<Profesional>(`${this.apiUrl}/panel/profesionales`, payload),
    );
  }

  actualizarProfesional(
    id: string,
    payload: {
      nombre?: string;
      bio?: string | null;
      orden?: number;
      activo?: boolean;
    },
  ): Promise<Profesional> {
    return firstValueFrom(
      this.http.patch<Profesional>(`${this.apiUrl}/panel/profesionales/${id}`, payload),
    );
  }

  eliminarProfesional(id: string): Promise<{ ok: boolean }> {
    return firstValueFrom(
      this.http.delete<{ ok: boolean }>(`${this.apiUrl}/panel/profesionales/${id}`),
    );
  }

  asignarServicios(
    profesionalId: string,
    negocioId: string,
    servicioIds: string[],
  ): Promise<{ ok: boolean }> {
    return firstValueFrom(
      this.http.put<{ ok: boolean }>(
        `${this.apiUrl}/panel/profesionales/${profesionalId}/servicios`,
        { negocioId, servicioIds },
      ),
    );
  }

  // ---- Horarios & Bloqueos ----
  listarHorarios(profesionalId: string): Promise<HorarioLaboral[]> {
    return firstValueFrom(
      this.http.get<HorarioLaboral[]>(`${this.apiUrl}/panel/horarios`, {
        params: { profesionalId },
      }),
    );
  }

  guardarHorarios(
    profesionalId: string,
    intervalos: IntervaloHorarioInput[],
  ): Promise<{ ok: boolean }> {
    return firstValueFrom(
      this.http.put<{ ok: boolean }>(`${this.apiUrl}/panel/profesionales/${profesionalId}/horarios`, {
        intervalos,
      }),
    );
  }

  listarBloqueos(negocioId: string): Promise<Bloqueo[]> {
    return firstValueFrom(
      this.http.get<Bloqueo[]>(`${this.apiUrl}/panel/bloqueos`, {
        params: { negocioId },
      }),
    );
  }

  crearBloqueo(payload: {
    negocioId: string;
    profesionalId?: string;
    inicioTs: string;
    finTs: string;
    motivo?: string;
  }): Promise<Bloqueo> {
    return firstValueFrom(this.http.post<Bloqueo>(`${this.apiUrl}/panel/bloqueos`, payload));
  }

  eliminarBloqueo(id: string): Promise<{ ok: boolean }> {
    return firstValueFrom(this.http.delete<{ ok: boolean }>(`${this.apiUrl}/panel/bloqueos/${id}`));
  }

  // ---- Clientes ----
  listarClientes(negocioId: string): Promise<Cliente[]> {
    return firstValueFrom(
      this.http.get<Cliente[]>(`${this.apiUrl}/panel/clientes`, {
        params: { negocioId },
      }),
    );
  }

  actualizarCliente(
    id: string,
    payload: { nombre?: string; email?: string | null; notas?: string | null },
  ): Promise<Cliente> {
    return firstValueFrom(this.http.patch<Cliente>(`${this.apiUrl}/panel/clientes/${id}`, payload));
  }

  // ---- Negocio & Suscripción ----
  actualizarNegocio(
    id: string,
    payload: Partial<
      Pick<
        Negocio,
        | 'nombre'
        | 'descripcion'
        | 'whatsapp'
        | 'telefono'
        | 'direccion'
        | 'google_maps_url'
        | 'instagram'
        | 'color_primario'
        | 'intervalo_slots_min'
        | 'anticipacion_min_horas'
        | 'ventana_reserva_dias'
        | 'cancelacion_limite_horas'
        | 'confirmacion_automatica'
        | 'ocultar_branding'
      >
    >,
  ): Promise<Negocio> {
    return firstValueFrom(this.http.patch<Negocio>(`${this.apiUrl}/panel/negocio/${id}`, payload));
  }

  listarPagos(suscripcionId: string): Promise<PagoSuscripcion[]> {
    return firstValueFrom(
      this.http.get<PagoSuscripcion[]>(`${this.apiUrl}/panel/pagos`, {
        params: { suscripcionId },
      }),
    );
  }

  listarPlanes(): Promise<Plan[]> {
    return firstValueFrom(this.http.get<Plan[]>(`${this.apiUrl}/planes`));
  }

  // ---- Billing seguro (10 capas) ----
  obtenerEstadoBilling(): Promise<BillingStatus> {
    return firstValueFrom(this.http.get<BillingStatus>(`${this.apiUrl}/billing/status`));
  }

  iniciarCheckout(
    negocioId: string,
    planId: string,
  ): Promise<{ checkoutUrl: string; provider: string }> {
    return firstValueFrom(
      this.http.post<{ checkoutUrl: string; provider: string }>(`${this.apiUrl}/billing/checkout`, {
        negocioId,
        planId,
      }),
    );
  }

  abrirPortalBilling(negocioId: string): Promise<{ portalUrl: string }> {
    return firstValueFrom(
      this.http.post<{ portalUrl: string }>(`${this.apiUrl}/billing/portal`, { negocioId }),
    );
  }

  crearIntentTarjetaOnvo(negocioId: string, planId: string): Promise<OnvoCardIntentResponse> {
    return firstValueFrom(
      this.http.post<OnvoCardIntentResponse>(`${this.apiUrl}/billing/onvo/intent`, {
        negocioId,
        planId,
      }),
    );
  }

  iniciarSinpeOnvo(payload: {
    negocioId: string;
    planId: string;
    phoneNumber: string;
    identificationType: number;
    identification: string;
    holderName: string;
    email: string;
  }): Promise<OnvoSinpeInstructionResponse> {
    return firstValueFrom(
      this.http.post<OnvoSinpeInstructionResponse>(`${this.apiUrl}/billing/onvo/sinpe`, payload),
    );
  }

  iniciarTransferenciaOnvo(payload: {
    negocioId: string;
    planId: string;
    identificationType: number;
    identification: string;
    holderName: string;
    email: string;
  }): Promise<OnvoTransferInstructionResponse> {
    return firstValueFrom(
      this.http.post<OnvoTransferInstructionResponse>(
        `${this.apiUrl}/billing/onvo/transferencia`,
        payload,
      ),
    );
  }

  confirmarIntentOnvo(
    negocioId: string,
    paymentIntentId: string,
  ): Promise<{ confirmed: boolean; status: string; result?: unknown }> {
    return firstValueFrom(
      this.http.post<{ confirmed: boolean; status: string; result?: unknown }>(
        `${this.apiUrl}/billing/onvo/confirmar-intent`,
        { negocioId, paymentIntentId },
      ),
    );
  }

  listarAuditoriaBilling(negocioId?: string): Promise<BillingAuditEntry[]> {
    const params: Record<string, string> = {};
    if (negocioId) params['negocioId'] = negocioId;
    return firstValueFrom(
      this.http.get<BillingAuditEntry[]>(`${this.apiUrl}/billing/audit`, { params }),
    );
  }

  // ---- Invitaciones de equipo (Fase 3) ----
  listarInvitaciones(negocioId: string): Promise<InvitacionMiembro[]> {
    return firstValueFrom(
      this.http.get<InvitacionMiembro[]>(`${this.apiUrl}/panel/invitaciones`, {
        params: { negocioId },
      }),
    );
  }

  crearInvitacion(payload: {
    negocioId: string;
    profesionalId: string;
    email: string;
  }): Promise<InvitacionCreada> {
    return firstValueFrom(
      this.http.post<InvitacionCreada>(`${this.apiUrl}/panel/invitaciones`, payload),
    );
  }

  revocarInvitacion(id: string): Promise<{ ok: boolean }> {
    return firstValueFrom(
      this.http.delete<{ ok: boolean }>(`${this.apiUrl}/panel/invitaciones/${id}`),
    );
  }

  aceptarInvitacion(token: string): Promise<{
    ok: boolean;
    negocio_id: string;
    negocio_nombre: string;
    profesional_id: string;
  }> {
    return firstValueFrom(
      this.http.post<{
        ok: boolean;
        negocio_id: string;
        negocio_nombre: string;
        profesional_id: string;
      }>(`${this.apiUrl}/invitaciones/${encodeURIComponent(token)}/aceptar`, {}),
    );
  }

  // ---- Lista de espera (Fase 3) ----
  listarListaEspera(negocioId: string): Promise<ListaEsperaItem[]> {
    return firstValueFrom(
      this.http.get<ListaEsperaItem[]>(`${this.apiUrl}/panel/lista-espera`, {
        params: { negocioId },
      }),
    );
  }

  actualizarEstadoListaEspera(id: string, estado: EstadoListaEspera): Promise<ListaEsperaItem> {
    return firstValueFrom(
      this.http.patch<ListaEsperaItem>(`${this.apiUrl}/panel/lista-espera/${id}`, { estado }),
    );
  }

  // ---- Reseñas verificadas (Fase 3) ----
  listarResenas(negocioId: string): Promise<ResenaPanel[]> {
    return firstValueFrom(
      this.http.get<ResenaPanel[]>(`${this.apiUrl}/panel/resenas`, {
        params: { negocioId },
      }),
    );
  }

  actualizarResena(id: string, visible: boolean): Promise<ResenaPanel> {
    return firstValueFrom(
      this.http.patch<ResenaPanel>(`${this.apiUrl}/panel/resenas/${id}`, { visible }),
    );
  }

  // ---- Recordatorios y notificaciones (Fase 3) ----
  listarRecordatorios(negocioId: string): Promise<RecordatoriosPanelResponse> {
    return firstValueFrom(
      this.http.get<RecordatoriosPanelResponse>(`${this.apiUrl}/panel/recordatorios`, {
        params: { negocioId },
      }),
    );
  }
}
