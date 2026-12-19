import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../config/environment';
import type {
  SuperAdminMetricas,
  SuperAdminNegocioDetalle,
  SuperAdminNegocioItem,
} from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class SuperAdminApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/superadmin`;

  obtenerMetricas(): Promise<SuperAdminMetricas> {
    return firstValueFrom(this.http.get<SuperAdminMetricas>(`${this.baseUrl}/metricas`));
  }

  listarNegocios(): Promise<SuperAdminNegocioItem[]> {
    return firstValueFrom(this.http.get<SuperAdminNegocioItem[]>(`${this.baseUrl}/negocios`));
  }

  obtenerDetalleNegocio(id: string): Promise<SuperAdminNegocioDetalle> {
    return firstValueFrom(
      this.http.get<SuperAdminNegocioDetalle>(`${this.baseUrl}/negocios/${encodeURIComponent(id)}`),
    );
  }

  registrarPago(
    negocioId: string,
    payload: { planId: string; monto: number; metodo: string; referencia?: string },
  ): Promise<{ estado: string; fecha_fin: string; plan: string }> {
    return firstValueFrom(
      this.http.post<{ estado: string; fecha_fin: string; plan: string }>(
        `${this.baseUrl}/negocios/${encodeURIComponent(negocioId)}/pagos`,
        payload,
      ),
    );
  }

  cambiarEstadoSuscripcion(
    negocioId: string,
    payload: {
      estado: 'trial' | 'activa' | 'vencida' | 'suspendida' | 'cancelada';
      notas?: string;
    },
  ): Promise<{ ok: boolean }> {
    return firstValueFrom(
      this.http.patch<{ ok: boolean }>(
        `${this.baseUrl}/negocios/${encodeURIComponent(negocioId)}/suscripcion`,
        payload,
      ),
    );
  }

  cambiarActivo(negocioId: string, activo: boolean): Promise<{ ok: boolean }> {
    return firstValueFrom(
      this.http.patch<{ ok: boolean }>(
        `${this.baseUrl}/negocios/${encodeURIComponent(negocioId)}/activo`,
        { activo },
      ),
    );
  }
}
