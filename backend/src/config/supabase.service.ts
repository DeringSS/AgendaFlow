import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../common/types/database.types';

export type TypedSupabaseClient = SupabaseClient<Database>;

@Injectable()
export class SupabaseService {
  private readonly url: string;
  private readonly anonKey: string;
  private readonly anonClient: TypedSupabaseClient;
  private readonly serviceClient: TypedSupabaseClient | null;

  constructor(private readonly config: ConfigService) {
    this.url = this.config.getOrThrow<string>('SUPABASE_URL');
    this.anonKey = this.config.getOrThrow<string>('SUPABASE_ANON_KEY');
    this.anonClient = createClient<Database>(this.url, this.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const serviceRoleKey = this.config.get<string>('SUPABASE_SERVICE_ROLE_KEY')?.trim();
    this.serviceClient = serviceRoleKey
      ? createClient<Database>(this.url, serviceRoleKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        })
      : null;
  }

  /** Cliente anónimo para endpoints públicos (planes, portal, reservas por RPC). */
  getAnonClient(): TypedSupabaseClient {
    return this.anonClient;
  }

  /** Cliente por request con el JWT del usuario para preservar RLS y auth.uid(). */
  getUserClient(accessToken: string): TypedSupabaseClient {
    return createClient<Database>(this.url, this.anonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  hasServiceClient(): boolean {
    return this.serviceClient !== null;
  }

  /**
   * Cliente privilegiado EXCLUSIVO para el procesador interno de webhooks de pago
   * y auditoría (NUNCA exponer ni usar para requests normales de usuario).
   */
  getServiceClient(): TypedSupabaseClient {
    if (!this.serviceClient) {
      throw new ServiceUnavailableException({
        code: 'BILLING_NO_CONFIGURADO',
        message: 'Falta SUPABASE_SERVICE_ROLE_KEY en el servidor para procesar webhooks de pago.',
      });
    }
    return this.serviceClient;
  }
}
