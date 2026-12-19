import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../config/environment';
import type {
  Bloqueo,
  Cliente,
  HorarioLaboral,
  IntervaloHorarioInput,
  Negocio,
  PagoSuscripcion,
  Plan,
  Profesional,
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
}
