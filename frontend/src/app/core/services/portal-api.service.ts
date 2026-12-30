import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../config/environment';
import type { CitaCreadaPublica, CitaToken, PortalPayload } from '../models/api.models';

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
}
