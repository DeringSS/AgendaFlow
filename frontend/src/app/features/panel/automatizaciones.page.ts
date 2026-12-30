import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type {
  EstadoListaEspera,
  ListaEsperaItem,
  RecordatoriosPanelResponse,
  ResenaPanel,
} from '../../core/models/api.models';
import {
  formatFechaHoraLocal,
  formatFechaLargaLocal,
  formatHoraLocal,
  getApiErrorMessage,
} from '../../shared/utils/format.util';
import { buildWhatsappUrl } from '../../shared/utils/calendar.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

type AutoTab = 'recordatorios' | 'espera' | 'resenas';

@Component({
  selector: 'app-automatizaciones-page',
  standalone: true,
  imports: [RouterLink, AfIconComponent],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-[#1B1113]">Automatizaciones</h1>
        <p class="text-sm text-[#524245]">
          Reducí ausencias con recordatorios (24 h / 2 h), gestioná tu lista de espera y moderá reseñas verificadas.
        </p>
      </div>

      <!-- Tabs -->
      <div class="inline-flex flex-wrap rounded-xl border border-[var(--af-border)] bg-[#F4EEED] p-1">
        <button
          type="button"
          (click)="tab.set('recordatorios')"
          class="rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm"
          [class]="tab() === 'recordatorios' ? 'bg-[#E11D3A] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
        >
          Recordatorios
        </button>
        <button
          type="button"
          (click)="tab.set('espera')"
          class="rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm"
          [class]="tab() === 'espera' ? 'bg-[#E11D3A] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
        >
          Lista de espera
          @if (esperandoCount() > 0) {
            <span
              class="ml-1.5 rounded-full px-1.5 py-0.5 font-mono text-[10px]"
              [class]="tab() === 'espera' ? 'bg-white/25 text-white' : 'bg-[#FFE8EB] text-[#8F0417]'"
            >
              {{ esperandoCount() }}
            </span>
          }
        </button>
        <button
          type="button"
          (click)="tab.set('resenas')"
          class="rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm"
          [class]="tab() === 'resenas' ? 'bg-[#E11D3A] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
        >
          Reseñas verificadas
        </button>
      </div>

      @if (!auth.tieneFeature('lista_espera') && !auth.tieneFeature('recordatorios_email')) {
        <div class="af-card space-y-3 rounded-2xl border-[#FFA3AE] bg-[#FFE8EB] p-8 text-center">
          <span class="inline-flex rounded-full bg-[#5B0A14] px-3 py-1 text-[11px] font-bold uppercase text-[#FFE8EB]">
            Plan Profesional
          </span>
          <h2 class="text-xl font-bold text-[#1B1113]">Recordatorios, lista de espera y reseñas verificadas</h2>
          <p class="mx-auto max-w-md text-sm text-[#524245]">
            Activá las automatizaciones anti no-show mejorando tu cuenta al plan Profesional o Estudio Pro.
          </p>
          <a
            routerLink="/panel/suscripcion"
            class="af-btn-primary mt-2 inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-semibold"
          >
            Mejorar plan en Suscripción
          </a>
        </div>
      } @else if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando automatizaciones...</div>
      } @else if (tab() === 'recordatorios') {
        <div class="space-y-6">
          <section class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-base font-bold text-[#1B1113]">Próximas citas (siguientes 48 h)</h2>
              <span class="font-mono text-xs text-[#6E5B5F]">
                {{ recordatorios().proximas_citas.length }} citas
              </span>
            </div>

            @if (recordatorios().proximas_citas.length === 0) {
              <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-10 text-center text-sm text-[#524245]">
                No hay citas activas en las próximas 48 horas.
              </div>
            } @else {
              <div class="space-y-2.5">
                @for (c of recordatorios().proximas_citas; track c.cita_id) {
                  <div class="af-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
                    <div class="space-y-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono text-sm font-semibold text-[#8F0417]">
                          {{ formatFechaHoraLocal(c.inicio_ts, zona()) }}
                        </span>
                        <span
                          class="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                          [class]="
                            c.recordatorio_24h_enviado
                              ? 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B]'
                              : 'border-[var(--af-border)] bg-[#F4EEED] text-[#6E5B5F]'
                          "
                        >
                          24h: {{ c.recordatorio_24h_enviado ? 'Enviado' : 'Pendiente' }}
                        </span>
                        <span
                          class="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                          [class]="
                            c.recordatorio_2h_enviado
                              ? 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B]'
                              : 'border-[var(--af-border)] bg-[#F4EEED] text-[#6E5B5F]'
                          "
                        >
                          2h: {{ c.recordatorio_2h_enviado ? 'Enviado' : 'Pendiente' }}
                        </span>
                      </div>
                      <p class="text-sm text-[#524245]">
                        <strong class="text-[#1B1113]">{{ c.cliente_nombre }}</strong> ·
                        {{ c.servicio }} · {{ c.profesional }}
                      </p>
                      <p class="font-mono text-xs text-[#6E5B5F]">
                        {{ c.cliente_whatsapp }}
                        @if (c.cliente_email) {
                          <span> · {{ c.cliente_email }}</span>
                        }
                      </p>
                    </div>
                    <a
                      [href]="whatsappRecordatorioUrl(c)"
                      target="_blank"
                      rel="noreferrer"
                      class="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#B6DFD0] bg-[#EAF6F1] px-3.5 text-xs font-semibold text-[#0F6B4B] transition-colors hover:bg-[#d7efe5]"
                    >
                      <app-icon name="chat" sizeClass="h-3.5 w-3.5" />
                      Enviar por WhatsApp
                    </a>
                  </div>
                }
              </div>
            }
          </section>

          <section class="space-y-3">
            <h2 class="text-base font-bold text-[#1B1113]">Historial reciente de notificaciones</h2>
            @if (recordatorios().notificaciones_recientes.length === 0) {
              <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-8 text-center text-xs text-[#6E5B5F]">
                Todavía no se registran notificaciones enviadas o en cola.
              </div>
            } @else {
              <div class="af-card overflow-x-auto rounded-2xl">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-[var(--af-border)] bg-[#FAF7F6] text-[11px] uppercase tracking-wider text-[#6E5B5F]">
                    <tr>
                      <th class="px-4 py-2.5">Tipo</th>
                      <th class="px-4 py-2.5">Canal</th>
                      <th class="px-4 py-2.5">Destinatario</th>
                      <th class="px-4 py-2.5">Estado</th>
                      <th class="px-4 py-2.5">Fecha</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--af-border)]">
                    @for (n of recordatorios().notificaciones_recientes; track n.id) {
                      <tr>
                        <td class="px-4 py-2.5 font-semibold text-[#1B1113]">{{ tipoLabel(n.tipo) }}</td>
                        <td class="px-4 py-2.5 uppercase text-[#524245]">{{ n.canal }}</td>
                        <td class="px-4 py-2.5 font-mono text-[#524245]">{{ n.destinatario }}</td>
                        <td class="px-4 py-2.5">
                          <span
                            class="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                            [class]="notifBadgeClass(n.estado)"
                          >
                            {{ n.estado }}
                          </span>
                        </td>
                        <td class="px-4 py-2.5 font-mono text-[#6E5B5F]">
                          {{ formatFechaHoraLocal(n.created_at, zona()) }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        </div>
      } @else if (tab() === 'espera') {
        <div class="space-y-4">
          @if (listaEspera().length === 0) {
            <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
              <p class="font-bold text-[#1B1113]">La lista de espera está vacía</p>
              <p class="mt-1 text-sm text-[#524245]">
                Cuando un día no tenga horas libres, tus clientes podrán anotarse desde el enlace público de reserva.
              </p>
            </div>
          } @else {
            <div class="space-y-3">
              @for (item of listaEspera(); track item.id) {
                <div class="af-card flex flex-col justify-between gap-4 rounded-2xl p-4 lg:flex-row lg:items-center">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-mono text-sm font-semibold text-[#8F0417]">
                        {{ item.fecha_deseada }}
                      </span>
                      <span
                        class="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                        [class]="waitlistBadgeClass(item.estado)"
                      >
                        {{ waitlistLabel(item.estado) }}
                      </span>
                    </div>
                    <p class="text-sm text-[#524245]">
                      <strong class="text-[#1B1113]">{{ item.nombre }}</strong> ·
                      {{ item.servicios?.nombre ?? 'Servicio' }}
                      @if (item.profesionales?.nombre) {
                        <span> · con {{ item.profesionales!.nombre }}</span>
                      }
                    </p>
                    <p class="font-mono text-xs text-[#6E5B5F]">
                      {{ item.whatsapp }}
                      @if (item.email) {
                        <span> · {{ item.email }}</span>
                      }
                    </p>
                    @if (item.notas) {
                      <p class="text-xs text-[#524245]">Nota: {{ item.notas }}</p>
                    }
                  </div>

                  <div class="flex flex-wrap items-center gap-1.5">
                    <a
                      [href]="whatsappWaitlistUrl(item)"
                      target="_blank"
                      rel="noreferrer"
                      class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#B6DFD0] bg-[#EAF6F1] px-3 text-xs font-semibold text-[#0F6B4B] transition-colors hover:bg-[#d7efe5]"
                    >
                      Avisar por WhatsApp
                    </a>
                    @if (auth.negocioOperativo() && item.estado !== 'notificado' && item.estado !== 'reservado') {
                      <button
                        type="button"
                        (click)="cambiarEstadoWaitlist(item, 'notificado')"
                        class="af-btn-secondary h-8 rounded-lg px-2.5 text-xs font-semibold"
                      >
                        Marcar avisado
                      </button>
                    }
                    @if (auth.negocioOperativo() && item.estado !== 'reservado') {
                      <button
                        type="button"
                        (click)="cambiarEstadoWaitlist(item, 'reservado')"
                        class="h-8 rounded-lg border border-[#FFA3AE] bg-[#FFE8EB] px-2.5 text-xs font-semibold text-[#8F0417] transition-colors hover:bg-[#fad4da]"
                      >
                        Reservó
                      </button>
                    }
                    @if (auth.negocioOperativo() && item.estado !== 'expirado') {
                      <button
                        type="button"
                        (click)="cambiarEstadoWaitlist(item, 'expirado')"
                        class="af-btn-danger h-8 rounded-lg px-2.5 text-xs"
                      >
                        Cerrar
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </div>
      } @else {
        <!-- Reseñas -->
        <div class="space-y-4">
          @if (resenas().length > 0) {
            <div class="af-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
              <div class="flex items-center gap-3">
                <div class="flex h-12 w-12 items-center justify-center rounded-xl border border-[#FFA3AE] bg-[#FFE8EB] text-[#8F0417]">
                  <app-icon name="star" sizeClass="h-6 w-6" />
                </div>
                <div>
                  <p class="font-mono text-2xl font-bold text-[#1B1113]">{{ promedioResenas() }}</p>
                  <p class="text-xs text-[#524245]">
                    Promedio sobre {{ resenasVisiblesCount() }}
                    {{ resenasVisiblesCount() === 1 ? 'reseña visible' : 'reseñas visibles' }}
                  </p>
                </div>
              </div>
              <p class="text-xs text-[#6E5B5F]">
                Solo los clientes con cita completada pueden publicar reseñas verificadas.
              </p>
            </div>
          }

          @if (resenas().length === 0) {
            <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
              <p class="font-bold text-[#1B1113]">Aún no hay reseñas verificadas</p>
              <p class="mt-1 text-sm text-[#524245]">
                Cuando marques una cita como completada, tu cliente podrá calificar su visita desde su enlace único.
              </p>
            </div>
          } @else {
            <div class="grid gap-3 md:grid-cols-2">
              @for (r of resenas(); track r.id) {
                <div
                  class="af-card flex flex-col justify-between gap-3 rounded-2xl p-5"
                  [class]="r.visible ? '' : 'opacity-70 bg-[#FAF7F6]'"
                >
                  <div class="space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <p class="font-bold text-[#1B1113]">{{ r.cliente_nombre }}</p>
                        <p class="text-xs text-[#6E5B5F]">
                          {{ r.servicios?.nombre ?? 'Servicio' }}
                          @if (r.profesionales?.nombre) {
                            <span> · {{ r.profesionales!.nombre }}</span>
                          }
                        </p>
                      </div>
                      <span class="font-mono text-xs font-bold text-[#8F0417]">
                        {{ '★'.repeat(r.calificacion) }}{{ '☆'.repeat(5 - r.calificacion) }}
                      </span>
                    </div>
                    @if (r.comentario) {
                      <p class="text-sm text-[#524245]">“{{ r.comentario }}”</p>
                    }
                  </div>

                  <div class="flex items-center justify-between border-t border-[var(--af-border)] pt-3">
                    <span class="font-mono text-[11px] text-[#6E5B5F]">
                      {{ formatFechaHoraLocal(r.created_at, zona()) }}
                    </span>
                    <button
                      type="button"
                      [disabled]="!auth.negocioOperativo()"
                      (click)="toggleResenaVisible(r)"
                      class="rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50"
                      [class]="
                        r.visible
                          ? 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B] hover:bg-[#d7efe5]'
                          : 'border-[var(--af-border-strong)] bg-white text-[#524245] hover:bg-[#F4EEED]'
                      "
                    >
                      {{ r.visible ? 'Visible en portal' : 'Oculta' }}
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class AutomatizacionesPage implements OnInit {
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly tab = signal<AutoTab>('recordatorios');
  readonly loading = signal(true);
  readonly recordatorios = signal<RecordatoriosPanelResponse>({
    proximas_citas: [],
    notificaciones_recientes: [],
  });
  readonly listaEspera = signal<ListaEsperaItem[]>([]);
  readonly resenas = signal<ResenaPanel[]>([]);

  readonly formatFechaHoraLocal = formatFechaHoraLocal;
  readonly zona = computed(() => this.auth.negocio()?.zona_horaria ?? 'America/Costa_Rica');
  readonly esperandoCount = computed(
    () => this.listaEspera().filter((item) => item.estado === 'esperando').length,
  );
  readonly resenasVisiblesCount = computed(() => this.resenas().filter((r) => r.visible).length);
  readonly promedioResenas = computed(() => {
    const visibles = this.resenas().filter((r) => r.visible);
    if (visibles.length === 0) return '0.0';
    const avg = visibles.reduce((acc, r) => acc + r.calificacion, 0) / visibles.length;
    return avg.toFixed(1);
  });

  async ngOnInit(): Promise<void> {
    if (!this.auth.tieneFeature('lista_espera') && !this.auth.tieneFeature('recordatorios_email')) {
      this.loading.set(false);
      return;
    }
    await this.loadAll();
  }

  async loadAll(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      const [rec, espera, res] = await Promise.all([
        this.api.listarRecordatorios(neg.id),
        this.api.listarListaEspera(neg.id),
        this.api.listarResenas(neg.id),
      ]);
      this.recordatorios.set(rec);
      this.listaEspera.set(espera);
      this.resenas.set(res);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  tipoLabel(tipo: string): string {
    switch (tipo) {
      case 'recordatorio_24h':
        return 'Recordatorio 24 h';
      case 'recordatorio_2h':
        return 'Recordatorio 2 h';
      case 'waitlist_disponible':
        return 'Lista de espera';
      default:
        return tipo;
    }
  }

  notifBadgeClass(estado: string): string {
    switch (estado) {
      case 'enviada':
        return 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B]';
      case 'fallida':
        return 'border-[#FFA3AE] bg-[#FFE8EB] text-[#8F0417]';
      default:
        return 'border-[#F2D39C] bg-[#FEF6E7] text-[#92400E]';
    }
  }

  waitlistLabel(estado: EstadoListaEspera): string {
    const map: Record<EstadoListaEspera, string> = {
      esperando: 'Esperando',
      notificado: 'Avisado',
      reservado: 'Reservó',
      expirado: 'Cerrado',
    };
    return map[estado];
  }

  waitlistBadgeClass(estado: EstadoListaEspera): string {
    switch (estado) {
      case 'esperando':
        return 'border-[#F2D39C] bg-[#FEF6E7] text-[#92400E]';
      case 'notificado':
        return 'border-[#FFA3AE] bg-[#FFE8EB] text-[#8F0417]';
      case 'reservado':
        return 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B]';
      default:
        return 'border-[var(--af-border)] bg-[#F4EEED] text-[#524245]';
    }
  }

  whatsappRecordatorioUrl(c: RecordatoriosPanelResponse['proximas_citas'][number]): string {
    const neg = this.auth.negocio();
    const fecha = formatFechaLargaLocal(c.inicio_ts, this.zona());
    const hora = formatHoraLocal(c.inicio_ts, this.zona());
    const link = `${window.location.origin}/cita/${c.token_acceso}`;
    return buildWhatsappUrl(
      c.cliente_whatsapp,
      `Hola ${c.cliente_nombre}, te recordamos tu cita de ${c.servicio} en ${neg?.nombre ?? 'nuestro local'} con ${c.profesional} el ${fecha} a las ${hora}. Gestioná tu cita aquí: ${link}`,
    );
  }

  whatsappWaitlistUrl(item: ListaEsperaItem): string {
    const neg = this.auth.negocio();
    const link = neg ? `${window.location.origin}/b/${neg.slug}/reservar` : window.location.origin;
    return buildWhatsappUrl(
      item.whatsapp,
      `¡Hola ${item.nombre}! Se liberó un espacio en ${neg?.nombre ?? 'nuestro local'} para ${item.servicios?.nombre ?? 'tu servicio'} el ${item.fecha_deseada}. Podés reservar aquí antes de que se ocupe: ${link}`,
    );
  }

  async cambiarEstadoWaitlist(item: ListaEsperaItem, estado: EstadoListaEspera): Promise<void> {
    try {
      await this.api.actualizarEstadoListaEspera(item.id, estado);
      this.listaEspera.update((list) =>
        list.map((row) => (row.id === item.id ? { ...row, estado } : row)),
      );
      this.toast.success('Lista de espera actualizada');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    }
  }

  async toggleResenaVisible(r: ResenaPanel): Promise<void> {
    const next = !r.visible;
    try {
      await this.api.actualizarResena(r.id, next);
      this.resenas.update((list) =>
        list.map((row) => (row.id === r.id ? { ...row, visible: next } : row)),
      );
      this.toast.success(next ? 'Reseña visible en el portal' : 'Reseña ocultada del portal');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    }
  }
}
