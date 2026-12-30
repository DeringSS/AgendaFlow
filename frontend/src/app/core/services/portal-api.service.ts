import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../config/environment';
import type {
  CitaCreadaPublica,
  CitaToken,
  InvitacionPublica,
  PortalPayload,
} from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class PortalApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  obtenerPortal(slug: string): Promise<PortalPayload> {
    return firstValueFrom(
      this.http.get<PortalPayload>(`${this.apiUrl}/portal/${encodeURIComponent(slug)}`),
    );
  }

  obtenerDias(
    slug: string,
    query: { servicioId: string; desde: string; hasta: string; profesionalId?: string },
  ): Promise<Array<{ fecha: string }>> {
    let params = new HttpParams()
      .set('servicioId', query.servicioId)
      .set('desde', query.desde)
      .set('hasta', query.hasta);
    if (query.profesionalId) {
      params = params.set('profesionalId', query.profesionalId);
    }
    return firstValueFrom(
      this.http.get<Array<{ fecha: string }>>(
        `${this.apiUrl}/portal/${encodeURIComponent(slug)}/dias`,
        { params },
      ),
    );
  }

  obtenerHoras(
    slug: string,
    query: { servicioId: string; fecha: string; profesionalId?: string },
  ): Promise<Array<{ inicio: string }>> {
    let params = new HttpParams().set('servicioId', query.servicioId).set('fecha', query.fecha);
    if (query.profesionalId) {
      params = params.set('profesionalId', query.profesionalId);
    }
    return firstValueFrom(
      this.http.get<Array<{ inicio: string }>>(
        `${this.apiUrl}/portal/${encodeURIComponent(slug)}/horas`,
        { params },
      ),
    );
  }

  crearCita(
    slug: string,
    payload: {
      servicioId: string;
      inicio: string;
      nombre: string;
      whatsapp: string;
      profesionalId?: string;
      notas?: string;
    },
  ): Promise<CitaCreadaPublica> {
    return firstValueFrom(
      this.http.post<CitaCreadaPublica>(
        `${this.apiUrl}/portal/${encodeURIComponent(slug)}/citas`,
        payload,
      ),
    );
  }

  obtenerCitaPorToken(token: string): Promise<CitaToken> {
    return firstValueFrom(
      this.http.get<CitaToken>(`${this.apiUrl}/citas/token/${encodeURIComponent(token)}`),
    );
  }

  cancelarCitaPorToken(token: string, motivo?: string): Promise<CitaToken> {
    return firstValueFrom(
      this.http.post<CitaToken>(
        `${this.apiUrl}/citas/token/${encodeURIComponent(token)}/cancelar`,
        { motivo: motivo?.trim() || undefined },
      ),
    );
  }

  reprogramarCitaPorToken(
    token: string,
    inicio: string,
    profesionalId?: string,
  ): Promise<CitaToken> {
    return firstValueFrom(
      this.http.post<CitaToken>(
        `${this.apiUrl}/citas/token/${encodeURIComponent(token)}/reprogramar`,
        { inicio, profesionalId: profesionalId || undefined },
      ),
    );
  }

  crearResenaPorToken(
    token: string,
    calificacion: number,
    comentario?: string,
  ): Promise<CitaToken> {
    return firstValueFrom(
      this.http.post<CitaToken>(
        `${this.apiUrl}/citas/token/${encodeURIComponent(token)}/resena`,
        { calificacion, comentario: comentario?.trim() || undefined },
      ),
    );
  }

  unirseListaEspera(
    slug: string,
    payload: {
      servicioId: string;
      fecha: string;
      nombre: string;
      whatsapp: string;
      profesionalId?: string;
      email?: string;
      notas?: string;
    },
  ): Promise<{ id: string; fecha_deseada: string; estado: string; servicio: string; negocio_nombre: string }> {
    return firstValueFrom(
      this.http.post<{
        id: string;
        fecha_deseada: string;
        estado: string;
        servicio: string;
        negocio_nombre: string;
      }>(`${this.apiUrl}/portal/${encodeURIComponent(slug)}/lista-espera`, payload),
    );
  }

  obtenerInvitacionPorToken(token: string): Promise<InvitacionPublica> {
    return firstValueFrom(
      this.http.get<InvitacionPublica>(`${this.apiUrl}/invitaciones/${encodeURIComponent(token)}`),
    );
  }

  obtenerEstadoPagoCita(token: string): Promise<{
    onvoConfigured: boolean;
    onvoPublishableKeyReady: boolean;
    mode: 'test' | 'live' | 'unconfigured';
  }> {
    return firstValueFrom(
      this.http.get<{
        onvoConfigured: boolean;
        onvoPublishableKeyReady: boolean;
        mode: 'test' | 'live' | 'unconfigured';
      }>(`${this.apiUrl}/citas/token/${encodeURIComponent(token)}/pago/status`),
    );
  }

  crearIntentPagoCita(token: string): Promise<{
    paymentIntentId: string;
    publicKey: string;
    amount: number;
    currency: string;
    mode: 'test' | 'live' | 'unconfigured';
  }> {
    return firstValueFrom(
      this.http.post<{
        paymentIntentId: string;
        publicKey: string;
        amount: number;
        currency: string;
        mode: 'test' | 'live' | 'unconfigured';
      }>(`${this.apiUrl}/citas/token/${encodeURIComponent(token)}/pago/intent`, {}),
    );
  }

  iniciarSinpePagoCita(
    token: string,
    payload: {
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
    return firstValueFrom(
      this.http.post<{
        paymentIntentId: string;
        status: string;
        amount: number;
        currency: string;
        destinationPhone: string;
        mode: 'test' | 'live' | 'unconfigured';
      }>(`${this.apiUrl}/citas/token/${encodeURIComponent(token)}/pago/sinpe`, payload),
    );
  }

  confirmarPagoCita(
    token: string,
    paymentIntentId: string,
  ): Promise<{ confirmed: boolean; status: string }> {
    return firstValueFrom(
      this.http.post<{ confirmed: boolean; status: string }>(
        `${this.apiUrl}/citas/token/${encodeURIComponent(token)}/pago/confirmar`,
        { paymentIntentId },
      ),
    );
  }
}
