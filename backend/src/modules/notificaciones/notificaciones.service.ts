import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseService } from '../../config/supabase.service';

export interface RecordatorioPendiente {
  cita_id: string;
  negocio_id: string;
  negocio_nombre: string;
  negocio_slug: string;
  zona_horaria: string;
  direccion: string | null;
  tipo: 'recordatorio_24h' | 'recordatorio_2h';
  inicio_ts: string;
  servicio: string;
  profesional: string;
  token_acceso: string;
  cliente_nombre: string;
  cliente_whatsapp: string;
  cliente_email: string | null;
}

@Injectable()
export class NotificacionesService {
  private readonly logger = new Logger(NotificacionesService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: ConfigService,
  ) {}

  buildWhatsappReminderText(item: {
    cliente_nombre: string;
    negocio_nombre: string;
    servicio: string;
    profesional: string;
    inicio_ts: string;
    zona_horaria: string;
    token_acceso: string;
    tipo?: 'recordatorio_24h' | 'recordatorio_2h';
  }): string {
    const fecha = new Intl.DateTimeFormat('es-CR', {
      timeZone: item.zona_horaria || 'America/Costa_Rica',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(item.inicio_ts));

    const hora = new Intl.DateTimeFormat('es-CR', {
      timeZone: item.zona_horaria || 'America/Costa_Rica',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(item.inicio_ts));

    const appUrl = (this.config.get<string>('APP_URL') ?? 'https://agendaflow.app').replace(
      /\/+$/,
      '',
    );
    const prefijo = item.tipo === 'recordatorio_2h' ? '¡En unas horas' : 'Recordatorio:';

    return `${prefijo} tenés tu cita de ${item.servicio} en ${item.negocio_nombre} con ${item.profesional} el ${fecha} a las ${hora}. Podés verla, reprogramarla o cancelarla aquí: ${appUrl}/cita/${item.token_acceso}`;
  }

  private async sendEmail(
    to: string,
    subject: string,
    text: string,
  ): Promise<{ ok: boolean; dryRun?: boolean; error?: string }> {
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    const from =
      this.config.get<string>('RESEND_FROM_EMAIL')?.trim() ||
      'AgendaFlow <recordatorios@agendaflow.app>';

    if (!apiKey) {
      this.logger.log(`[dry_run] Email no enviado (sin RESEND_API_KEY) a ${to}: ${subject}`);
      return { ok: false, dryRun: true, error: 'RESEND_API_KEY no configurada' };
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, text }),
      });

      if (!response.ok) {
        const body = await response.text();
        return { ok: false, error: `Resend HTTP ${response.status}: ${body.slice(0, 200)}` };
      }

      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Error enviando email' };
    }
  }

  async procesarRecordatoriosPendientes() {
    if (!this.supabase.hasServiceClient()) {
      return { skipped: true, reason: 'SERVICE_ROLE_NO_CONFIGURADO', procesados: 0, enviados: 0 };
    }

    const client = this.supabase.getServiceClient();
    const { data, error } = await client.rpc('obtener_recordatorios_pendientes');
    if (error) {
      this.logger.error('Error consultando recordatorios pendientes', error.message);
      return { skipped: false, error: error.message, procesados: 0, enviados: 0 };
    }

    const pendientes = (Array.isArray(data) ? data : []) as unknown as RecordatorioPendiente[];
    let enviados = 0;
    let fallidos = 0;
    let dryRuns = 0;

    for (const item of pendientes) {
      const mensaje = this.buildWhatsappReminderText(item);

      // Registrar plantilla de WhatsApp (para seguimiento/envío asistido o futuro webhook WA API)
      await client.from('notificaciones_cita').upsert(
        {
          negocio_id: item.negocio_id,
          cita_id: item.cita_id,
          tipo: item.tipo,
          canal: 'whatsapp',
          destinatario: item.cliente_whatsapp,
          mensaje,
          estado: 'pendiente',
        },
        { onConflict: 'cita_id,tipo,canal', ignoreDuplicates: true },
      );

      // Enviar email si el cliente tiene correo registrado
      if (item.cliente_email) {
        const subject =
          item.tipo === 'recordatorio_2h'
            ? `Tu cita en ${item.negocio_nombre} es pronto`
            : `Recordatorio de tu cita en ${item.negocio_nombre}`;
        const sendRes = await this.sendEmail(item.cliente_email, subject, mensaje);

        if (sendRes.ok) {
          enviados += 1;
        } else if (sendRes.dryRun) {
          dryRuns += 1;
        } else {
          fallidos += 1;
        }

        await client.from('notificaciones_cita').upsert(
          {
            negocio_id: item.negocio_id,
            cita_id: item.cita_id,
            tipo: item.tipo,
            canal: 'email',
            destinatario: item.cliente_email,
            mensaje,
            estado: sendRes.ok ? 'enviada' : sendRes.dryRun ? 'pendiente' : 'fallida',
            error_detalle: sendRes.error ?? null,
            enviado_en: sendRes.ok ? new Date().toISOString() : null,
          },
          { onConflict: 'cita_id,tipo,canal', ignoreDuplicates: true },
        );
      }
    }

    // Procesar correos pendientes de lista de espera
    const { data: waitlistEmails } = await client
      .from('notificaciones_cita')
      .select('id, destinatario, mensaje')
      .eq('tipo', 'waitlist_disponible')
      .eq('canal', 'email')
      .eq('estado', 'pendiente')
      .limit(20);

    for (const row of waitlistEmails ?? []) {
      const sendRes = await this.sendEmail(
        row.destinatario,
        '¡Se liberó un espacio en tu lista de espera!',
        row.mensaje ?? 'Ya hay un espacio disponible para tu reserva en AgendaFlow.',
      );
      if (sendRes.ok) {
        enviados += 1;
        await client
          .from('notificaciones_cita')
          .update({
            estado: 'enviada',
            error_detalle: null,
            enviado_en: new Date().toISOString(),
          })
          .eq('id', row.id);
      } else if (sendRes.dryRun) {
        dryRuns += 1;
      } else {
        fallidos += 1;
        await client
          .from('notificaciones_cita')
          .update({
            estado: 'fallida',
            error_detalle: sendRes.error ?? 'Error desconocido',
          })
          .eq('id', row.id);
      }
    }

    return {
      skipped: false,
      procesados: pendientes.length + (waitlistEmails?.length ?? 0),
      enviados,
      fallidos,
      dryRuns,
    };
  }
}
