import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PortalApiService } from '../../core/services/portal-api.service';
import { PortalBrandingService } from '../../core/services/portal-branding.service';
import { ToastService } from '../../core/services/toast.service';
import type { PortalPayload } from '../../core/models/api.models';
import {
  formatDuracion,
  formatFechaDiaCalendario,
  formatFechaLargaLocal,
  formatHoraLocal,
  formatPrecio,
  getApiErrorMessage,
  hoyEnZona,
  normalizarWhatsappCR,
  sumarDiasYyyyMmDd,
} from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

type ServicioPublico = PortalPayload['servicios'][number];
type ProfesionalPublico = PortalPayload['profesionales'][number];

@Component({
  selector: 'app-reservar-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AfIconComponent],
  template: `
    @if (loadingPortal()) {
      <div class="py-16 text-center text-sm font-medium text-[#6E5B5F]">Cargando agenda...</div>
    } @else if (!portal()) {
      <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
        <h1 class="font-editorial text-2xl font-bold text-[#1B1113]">Negocio no encontrado</h1>
        <p class="mt-1.5 text-sm text-[#524245]">Revisá que el enlace sea correcto.</p>
      </div>
    } @else if (!portal()!.disponible) {
      <div class="space-y-4 rounded-2xl border border-[#F2D39C] bg-[#FEF6E7] px-6 py-12 text-center">
        <h1 class="text-lg font-bold text-[#78350F]">Reservas temporalmente no disponibles</h1>
        <p class="text-sm text-[#92400E]">
          {{ portal()!.negocio.nombre }} no está recibiendo reservas en línea en este momento.
        </p>
        <a
          [routerLink]="['/b', slug()]"
          class="inline-flex h-10 items-center rounded-xl bg-[#92400E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#78350F]"
        >
          Volver al inicio
        </a>
      </div>
    } @else {
      @let neg = portal()!.negocio;
      <div class="space-y-5">
        <!-- Header del negocio -->
        <div
          class="flex items-center justify-between gap-4 rounded-2xl px-5 py-4 text-white"
          [style.backgroundColor]="neg.color_primario || '#5B0A14'"
        >
          <div class="min-w-0">
            <a
              [routerLink]="['/b', neg.slug]"
              class="inline-flex items-center gap-1 text-xs font-medium text-white/85 hover:text-white"
            >
              ← {{ neg.nombre }}
            </a>
            <h1 class="mt-0.5 truncate text-lg font-bold">Reservar cita</h1>
          </div>
          <span class="shrink-0 rounded-full bg-white/15 px-3 py-1 font-mono text-xs font-semibold ring-1 ring-white/25">
            Paso {{ step() }}/4
          </span>
        </div>

        <!-- Stepper -->
        <div class="grid grid-cols-4 gap-2">
          @for (s of steps; track s.num) {
            <button
              type="button"
              [disabled]="!canJumpTo(s.num)"
              (click)="goToStep(s.num)"
              class="rounded-xl border px-2 py-2 text-center text-xs font-semibold transition-colors disabled:cursor-not-allowed"
              [class]="
                step() === s.num
                  ? 'border-[#1C242B] bg-[#EEF2F5] text-[#1C242B]'
                  : s.num < step()
                    ? 'border-[var(--af-border-strong)] bg-white text-[#1C242B] hover:border-[#1C242B]'
                    : 'border-[var(--af-border)] bg-[#F1F5F9] text-[#64748B]'
              "
            >
              <span class="hidden font-mono sm:inline">{{ s.num }}. </span>{{ s.label }}
            </button>
          }
        </div>

        <!-- PASO 1: Servicio -->
        @if (step() === 1) {
          <section class="space-y-3">
            <h2 class="text-lg font-bold text-[#1B1113]">1. Elegí tu servicio</h2>
            @if (portal()!.servicios.length === 0) {
              <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] p-10 text-center text-sm text-[#524245]">
                Este negocio aún no tiene servicios disponibles.
              </div>
            } @else {
              <div class="space-y-2.5">
                @for (srv of portal()!.servicios; track srv.id) {
                  <button
                    type="button"
                    (click)="selectServicio(srv)"
                    class="af-card flex w-full items-center justify-between gap-4 rounded-2xl p-4 text-left transition-colors active:scale-[0.99] hover:border-[#1C242B]"
                    [class]="
                      selectedServicio()?.id === srv.id
                        ? 'border-[#1C242B] bg-[#EEF2F5]'
                        : ''
                    "
                  >
                    <div class="min-w-0">
                      <p class="font-bold text-[#1C242B]">{{ srv.nombre }}</p>
                      @if (srv.descripcion) {
                        <p class="mt-0.5 text-xs text-[#475569]">{{ srv.descripcion }}</p>
                      }
                      <p class="mt-1.5 inline-flex items-center gap-1 font-mono text-xs text-[#64748B]">
                        <app-icon name="clock" sizeClass="h-3.5 w-3.5 text-[#64748B]" />
                        {{ formatDuracion(srv.duracion_min) }}
                      </p>
                    </div>
                    <span class="shrink-0 font-mono text-base font-semibold text-[#1C242B]">
                      {{ formatPrecio(srv.precio, neg.moneda) }}
                    </span>
                  </button>
                }
              </div>
            }
          </section>
        }

        <!-- PASO 2: Profesional -->
        @if (step() === 2) {
          <section class="space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-lg font-bold text-[#1B1113]">2. ¿Con quién querés atenderte?</h2>
              <button
                type="button"
                (click)="step.set(1)"
                class="text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
              >
                Cambiar servicio
              </button>
            </div>

            <div class="space-y-2.5">
              <button
                type="button"
                (click)="selectProfesional(null)"
                class="af-card flex w-full items-center gap-3 rounded-2xl p-4 text-left transition-colors active:scale-[0.99] hover:border-[#1C242B]"
                [class]="
                  selectedProfesional() === null && profesionalChosen()
                    ? 'border-[#1C242B] bg-[#EEF2F5]'
                    : ''
                "
              >
                <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1C242B] text-white">
                  <app-icon name="sparkles" sizeClass="h-5 w-5" />
                </div>
                <div>
                  <p class="font-bold text-[#1B1113]">Cualquier profesional disponible</p>
                  <p class="text-xs text-[#524245]">Te mostramos más horarios libres y asignamos automáticamente.</p>
                </div>
              </button>

              @for (prof of profesionalesElegibles(); track prof.id) {
                <button
                  type="button"
                  (click)="selectProfesional(prof)"
                  class="af-card flex w-full items-center gap-3 rounded-2xl p-4 text-left transition-colors active:scale-[0.99] hover:border-[#1C242B]"
                  [class]="
                    selectedProfesional()?.id === prof.id
                      ? 'border-[#1C242B] bg-[#EEF2F5]'
                      : ''
                  "
                >
                  <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#CBD5E1] bg-[#EEF2F5] text-sm font-bold text-[#1C242B]">
                    {{ initials(prof.nombre) }}
                  </div>
                  <div class="min-w-0">
                    <p class="font-bold text-[#1B1113]">{{ prof.nombre }}</p>
                    @if (prof.bio) {
                      <p class="mt-0.5 text-xs text-[#524245]">{{ prof.bio }}</p>
                    }
                  </div>
                </button>
              }
            </div>
          </section>
        }

        <!-- PASO 3: Fecha y hora -->
        @if (step() === 3) {
          <section class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-lg font-bold text-[#1B1113]">3. Elegí día y hora</h2>
              <button
                type="button"
                (click)="step.set(profesionalesElegibles().length > 1 ? 2 : 1)"
                class="text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
              >
                ← Atrás
              </button>
            </div>

            <!-- Días disponibles -->
            <div class="af-card space-y-2.5 rounded-2xl p-4">
              <p class="text-xs font-semibold uppercase tracking-wider text-[#6E5B5F]">Días disponibles</p>
              @if (loadingDias()) {
                <p class="py-6 text-center text-sm text-[#6E5B5F]">Buscando fechas libres...</p>
              } @else if (diasDisponibles().length === 0) {
                <div class="py-6 text-center">
                  <p class="text-sm font-semibold text-[#1B1113]">No hay fechas libres próximas</p>
                  <p class="mt-1 text-xs text-[#524245]">
                    Probá eligiendo otro profesional o servicio.
                  </p>
                </div>
              } @else {
                <div class="flex gap-2 overflow-x-auto pb-2">
                  @for (d of diasFormateados(); track d.fecha) {
                    <button
                      type="button"
                      (click)="selectFecha(d.fecha)"
                      class="flex min-w-16 shrink-0 flex-col items-center rounded-xl border px-3 py-2.5 text-center transition-colors active:scale-[0.97]"
                      [class]="
                        selectedFecha() === d.fecha
                          ? 'border-[#1C242B] bg-[#1C242B] text-white'
                          : 'border-[var(--af-border-strong)] bg-[#F8FAFC] text-[#1C242B] hover:border-[#1C242B] hover:bg-[#EEF2F5]'
                      "
                    >
                      <span class="text-[11px] uppercase opacity-85">{{ d.diaSemana }}</span>
                      <span class="font-mono text-lg font-bold leading-tight">{{ d.diaNum }}</span>
                      <span class="text-[11px] capitalize opacity-85">{{ d.mes }}</span>
                    </button>
                  }
                </div>
              }
            </div>

            <!-- Horas disponibles -->
            @if (selectedFecha()) {
              <div class="af-card space-y-3 rounded-2xl p-4">
                <p class="text-xs font-semibold uppercase tracking-wider text-[#6E5B5F]">
                  Horas libres ({{ selectedServicio()?.duracion_min }} min)
                </p>

                @if (loadingHoras()) {
                  <p class="py-6 text-center text-sm text-[#6E5B5F]">Calculando horarios...</p>
                } @else if (horasDisponibles().length === 0) {
                  <p class="py-6 text-center text-sm text-[#524245]">
                    Ya no quedan espacios libres ese día. Elegí otra fecha o anotate en la lista de espera.
                  </p>
                } @else {
                  <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                    @for (slot of horasDisponibles(); track slot.inicio) {
                      <button
                        type="button"
                        (click)="selectHora(slot.inicio)"
                        class="h-10 rounded-xl border font-mono text-sm font-semibold transition-colors active:scale-[0.97]"
                        [class]="
                          selectedHora() === slot.inicio
                            ? 'border-[#1C242B] bg-[#1C242B] text-white'
                            : 'border-[var(--af-border-strong)] bg-[#F8FAFC] text-[#1C242B] hover:border-[#1C242B] hover:bg-[#EEF2F5]'
                        "
                      >
                        {{ formatHoraLocal(slot.inicio, neg.zona_horaria) }}
                      </button>
                    }
                  </div>
                }
              </div>
            }

            <!-- Lista de espera -->
            <div class="af-card rounded-2xl p-4">
              @if (waitlistSent()) {
                <div class="rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] p-4 text-sm text-[#0F6B4B]">
                  <p class="font-bold">¡Te anotamos en la lista de espera!</p>
                  <p class="mt-0.5 text-xs">
                    Si alguien cancela o se libera un espacio ese día, te avisaremos por WhatsApp.
                  </p>
                </div>
              } @else if (!showWaitlist() && diasDisponibles().length > 0 && (!selectedFecha() || horasDisponibles().length > 0)) {
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs text-[#524245]">¿No encontrás una hora que te sirva?</p>
                  <button
                    type="button"
                    (click)="abrirWaitlist()"
                    class="text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
                  >
                    Anotate en la lista de espera →
                  </button>
                </div>
              } @else {
                <form [formGroup]="waitlistForm" (ngSubmit)="enviarWaitlist()" class="space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <div>
                      <h3 class="text-sm font-bold text-[#1B1113]">Avisame si se libera un espacio</h3>
                      <p class="text-xs text-[#524245]">
                        Dejanos tus datos y te escribimos primero si se desocupa un lugar.
                      </p>
                    </div>
                    @if (diasDisponibles().length > 0 && horasDisponibles().length > 0) {
                      <button
                        type="button"
                        (click)="showWaitlist.set(false)"
                        class="text-xs font-semibold text-[#6E5B5F] hover:text-[#1B1113]"
                      >
                        Cerrar
                      </button>
                    }
                  </div>
                  <div class="grid gap-3 sm:grid-cols-2">
                    <div class="space-y-1">
                      <label for="wl-fecha" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Fecha deseada</label>
                      <input
                        id="wl-fecha"
                        type="date"
                        formControlName="fecha"
                        class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                      />
                    </div>
                    <div class="space-y-1">
                      <label for="wl-nombre" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Tu nombre</label>
                      <input
                        id="wl-nombre"
                        type="text"
                        formControlName="nombre"
                        placeholder="Ej. Sofía Vargas"
                        class="af-input h-10 w-full rounded-xl px-3 text-sm"
                      />
                    </div>
                    <div class="space-y-1">
                      <label for="wl-wa" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">WhatsApp</label>
                      <input
                        id="wl-wa"
                        type="tel"
                        formControlName="whatsapp"
                        placeholder="8888-7766"
                        class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                      />
                    </div>
                    <div class="space-y-1">
                      <label for="wl-email" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Correo (opcional)</label>
                      <input
                        id="wl-email"
                        type="email"
                        formControlName="email"
                        placeholder="vos@correo.com"
                        class="af-input h-10 w-full rounded-xl px-3 text-sm"
                      />
                    </div>
                  </div>
                  <div class="space-y-1">
                    <label for="wl-notas" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Preferencia horaria (opcional)</label>
                    <input
                      id="wl-notas"
                      type="text"
                      formControlName="notas"
                      placeholder="Ej. Prefiero en la mañana"
                      class="af-input h-10 w-full rounded-xl px-3 text-sm"
                    />
                  </div>
                  <div class="flex justify-end">
                    <button
                      type="submit"
                      [disabled]="waitlistForm.invalid || waitlistSubmitting()"
                      class="af-btn-primary h-10 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                    >
                      {{ waitlistSubmitting() ? 'Guardando...' : 'Unirme a la lista de espera' }}
                    </button>
                  </div>
                </form>
              }
            </div>
          </section>
        }

        <!-- PASO 4: Confirmar -->
        @if (step() === 4 && selectedServicio() && selectedHora()) {
          <section class="space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-lg font-bold text-[#1B1113]">4. Tus datos y confirmar</h2>
              <button
                type="button"
                (click)="step.set(3)"
                class="text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
              >
                Cambiar hora
              </button>
            </div>

            <!-- Resumen -->
            <div class="space-y-2 rounded-2xl border border-[#CBD5E1] bg-[#EEF2F5] p-4 text-sm">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-[#1C242B]">{{ selectedServicio()!.nombre }}</span>
                <span class="font-mono font-bold text-[#1C242B]">
                  {{ formatPrecio(selectedServicio()!.precio, neg.moneda) }}
                </span>
              </div>
              <p class="flex flex-wrap items-center gap-1.5 capitalize text-[#334155]">
                <app-icon name="calendar" sizeClass="h-4 w-4 text-[#475569]" />
                <span>{{ formatFechaLargaLocal(selectedHora()!, neg.zona_horaria) }} ·</span>
                <strong class="font-mono text-[#1C242B]">{{ formatHoraLocal(selectedHora()!, neg.zona_horaria) }}</strong>
              </p>
              <p class="flex flex-wrap items-center gap-1.5 text-xs text-[#475569]">
                <app-icon name="clock" sizeClass="h-3.5 w-3.5" />
                <span>{{ formatDuracion(selectedServicio()!.duracion_min) }} ·</span>
                <app-icon name="user" sizeClass="h-3.5 w-3.5" />
                <span>{{ selectedProfesional()?.nombre ?? 'Cualquier profesional disponible' }}</span>
              </p>
              @if (adelantoEstimado() > 0) {
                <p class="rounded-lg border border-[#F2D39C] bg-[#FEF6E7] px-3 py-2 text-xs font-medium text-[#92400E]">
                  Este servicio requiere una seña de
                  <strong class="font-mono text-[#78350F]">{{ formatPrecio(adelantoEstimado(), neg.moneda) }}</strong>.
                  Al confirmar tendrás 15 minutos para completar el pago.
                </p>
              }
            </div>

            <form
              [formGroup]="form"
              (ngSubmit)="confirmarCita()"
              class="af-card space-y-4 rounded-2xl p-5"
            >
              <div class="space-y-1.5">
                <label for="reserva-nombre" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Tu nombre</label>
                <input
                  id="reserva-nombre"
                  type="text"
                  autocomplete="name"
                  formControlName="nombre"
                  placeholder="Ej. María González"
                  class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
                />
                @if (form.controls.nombre.touched && form.controls.nombre.invalid) {
                  <p class="text-xs font-medium text-[#8F0417]">Ingresá tu nombre (mín. 2 caracteres).</p>
                }
              </div>

              <div class="space-y-1.5">
                <label for="reserva-whatsapp" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Número de WhatsApp</label>
                <input
                  id="reserva-whatsapp"
                  type="tel"
                  autocomplete="tel"
                  formControlName="whatsapp"
                  placeholder="8888-7766"
                  class="af-input h-11 w-full rounded-xl px-3.5 font-mono text-sm"
                />
                <p class="text-xs text-[#6E5B5F]">
                  8 dígitos de Costa Rica o formato internacional (+506...).
                </p>
              </div>

              <div class="space-y-1.5">
                <label for="reserva-notas" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Notas para el profesional (opcional)</label>
                <textarea
                  id="reserva-notas"
                  rows="2"
                  formControlName="notas"
                  placeholder="Ej. Primera visita, referencia o preferencia"
                  class="af-input w-full rounded-xl p-3 text-sm"
                ></textarea>
              </div>

              <button
                type="submit"
                [disabled]="form.invalid || submitting()"
                class="h-12 w-full rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-95 active:scale-[0.98] disabled:opacity-50"
                [style.backgroundColor]="neg.color_primario || '#E11D3A'"
              >
                {{ submitting() ? 'Confirmando reserva...' : 'Confirmar cita' }}
              </button>
              <p class="text-center text-xs text-[#6E5B5F]">
                No necesitás crear cuenta. Recibirás un enlace único para ver o cancelar tu cita.
              </p>
            </form>
          </section>
        }
      </div>
    }
  `,
})
export class ReservarPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PortalApiService);
  private readonly toast = inject(ToastService);
  private readonly branding = inject(PortalBrandingService);

  readonly steps = [
    { num: 1, label: 'Servicio' },
    { num: 2, label: 'Equipo' },
    { num: 3, label: 'Horario' },
    { num: 4, label: 'Confirmar' },
  ];

  readonly slug = signal('');
  readonly loadingPortal = signal(true);
  readonly portal = signal<PortalPayload | null>(null);
  readonly step = signal<1 | 2 | 3 | 4>(1);

  readonly selectedServicio = signal<ServicioPublico | null>(null);
  readonly selectedProfesional = signal<ProfesionalPublico | null>(null);
  readonly profesionalChosen = signal(false);

  readonly loadingDias = signal(false);
  readonly diasDisponibles = signal<string[]>([]);
  readonly selectedFecha = signal('');

  readonly loadingHoras = signal(false);
  readonly horasDisponibles = signal<Array<{ inicio: string }>>([]);
  readonly selectedHora = signal<string | null>(null);

  readonly submitting = signal(false);
  readonly showWaitlist = signal(false);
  readonly waitlistSubmitting = signal(false);
  readonly waitlistSent = signal(false);

  readonly formatPrecio = formatPrecio;
  readonly formatDuracion = formatDuracion;
  readonly formatHoraLocal = formatHoraLocal;
  readonly formatFechaLargaLocal = formatFechaLargaLocal;

  readonly profesionalesElegibles = computed(() => {
    const srv = this.selectedServicio();
    const all = this.portal()?.profesionales ?? [];
    if (!srv) return all;
    return all.filter((p) => p.servicio_ids.includes(srv.id));
  });

  readonly diasFormateados = computed(() =>
    this.diasDisponibles().map((fecha) => ({
      fecha,
      ...formatFechaDiaCalendario(fecha),
    })),
  );

  readonly adelantoEstimado = computed(() => {
    const srv = this.selectedServicio();
    if (!srv?.requiere_adelanto || !srv.adelanto_valor || srv.precio <= 0) return 0;
    return srv.adelanto_tipo === 'porcentaje'
      ? Math.round((srv.precio * srv.adelanto_valor) / 100)
      : Math.min(srv.precio, srv.adelanto_valor);
  });

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    whatsapp: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(20)]],
    notas: ['', [Validators.maxLength(300)]],
  });

  readonly waitlistForm = this.fb.nonNullable.group({
    fecha: ['', [Validators.required]],
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    whatsapp: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(20)]],
    email: ['', [Validators.email, Validators.maxLength(160)]],
    notas: ['', [Validators.maxLength(300)]],
  });

  async ngOnInit(): Promise<void> {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.slug.set(slug);

    try {
      const data = await this.api.obtenerPortal(slug);
      this.portal.set(data);
      this.branding.hideBranding.set(Boolean(data.negocio.ocultar_branding));

      const servicioParam = this.route.snapshot.queryParamMap.get('servicio');
      const profesionalParam = this.route.snapshot.queryParamMap.get('profesional');
      if (data.disponible && servicioParam) {
        const match = data.servicios.find((s) => s.id === servicioParam);
        if (match) {
          await this.selectServicio(match);
          if (profesionalParam) {
            const profMatch = data.profesionales.find(
              (p) => p.id === profesionalParam && p.servicio_ids.includes(match.id),
            );
            if (profMatch) {
              await this.selectProfesional(profMatch);
            }
          }
        }
      }
    } catch {
      this.portal.set(null);
    } finally {
      this.loadingPortal.set(false);
    }
  }

  canJumpTo(target: number): boolean {
    if (target === 1) return true;
    if (target === 2) return Boolean(this.selectedServicio());
    if (target === 3) return Boolean(this.selectedServicio() && this.profesionalChosen());
    if (target === 4) {
      return Boolean(this.selectedServicio() && this.profesionalChosen() && this.selectedHora());
    }
    return false;
  }

  goToStep(target: number): void {
    if (this.canJumpTo(target)) {
      this.step.set(target as 1 | 2 | 3 | 4);
    }
  }

  initials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }

  async selectServicio(srv: ServicioPublico): Promise<void> {
    this.selectedServicio.set(srv);
    this.selectedHora.set(null);
    this.selectedFecha.set('');
    this.diasDisponibles.set([]);
    this.horasDisponibles.set([]);

    const elegibles = (this.portal()?.profesionales ?? []).filter((p) =>
      p.servicio_ids.includes(srv.id),
    );

    if (elegibles.length === 1) {
      this.selectedProfesional.set(elegibles[0]);
      this.profesionalChosen.set(true);
      this.step.set(3);
      await this.loadDias();
    } else {
      this.selectedProfesional.set(null);
      this.profesionalChosen.set(false);
      this.step.set(2);
    }
  }

  async selectProfesional(prof: ProfesionalPublico | null): Promise<void> {
    this.selectedProfesional.set(prof);
    this.profesionalChosen.set(true);
    this.selectedHora.set(null);
    this.step.set(3);
    await this.loadDias();
  }

  private async loadDias(): Promise<void> {
    const p = this.portal();
    const srv = this.selectedServicio();
    if (!p || !srv) return;

    this.loadingDias.set(true);
    this.selectedFecha.set('');
    this.horasDisponibles.set([]);
    this.selectedHora.set(null);

    try {
      const desde = hoyEnZona(p.negocio.zona_horaria);
      const ventana = Math.min(Math.max(p.negocio.ventana_reserva_dias, 1), 60);
      const hasta = sumarDiasYyyyMmDd(desde, ventana);

      const rows = await this.api.obtenerDias(this.slug(), {
        servicioId: srv.id,
        desde,
        hasta,
        profesionalId: this.selectedProfesional()?.id,
      });

      const fechas = rows.map((r) => r.fecha);
      this.diasDisponibles.set(fechas);
      this.waitlistSent.set(false);
      this.waitlistForm.patchValue({
        fecha: fechas[0] ?? desde,
      });

      if (fechas.length > 0) {
        await this.selectFecha(fechas[0]);
      } else {
        this.showWaitlist.set(true);
      }
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loadingDias.set(false);
    }
  }

  async selectFecha(fecha: string): Promise<void> {
    this.selectedFecha.set(fecha);
    this.selectedHora.set(null);
    await this.loadHoras(fecha);
  }

  private async loadHoras(fecha: string): Promise<void> {
    const srv = this.selectedServicio();
    if (!srv) return;
    this.loadingHoras.set(true);
    try {
      const rows = await this.api.obtenerHoras(this.slug(), {
        servicioId: srv.id,
        fecha,
        profesionalId: this.selectedProfesional()?.id,
      });
      this.horasDisponibles.set(rows);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
      this.horasDisponibles.set([]);
    } finally {
      this.loadingHoras.set(false);
    }
  }

  selectHora(iso: string): void {
    this.selectedHora.set(iso);
    this.step.set(4);
  }

  async confirmarCita(): Promise<void> {
    const srv = this.selectedServicio();
    const hora = this.selectedHora();
    if (!srv || !hora || this.form.invalid) return;

    const raw = this.form.getRawValue();
    const whatsapp = normalizarWhatsappCR(raw.whatsapp);
    if (!whatsapp) {
      this.toast.error('Ingresá un número de WhatsApp válido.');
      return;
    }

    this.submitting.set(true);
    try {
      const creada = await this.api.crearCita(this.slug(), {
        servicioId: srv.id,
        inicio: hora,
        nombre: raw.nombre.trim(),
        whatsapp,
        profesionalId: this.selectedProfesional()?.id,
        notas: raw.notas.trim() || undefined,
      });

      this.toast.success('¡Cita reservada!');
      void this.router.navigate(['/b', this.slug(), 'confirmada', creada.token]);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      this.toast.error(msg);

      if (err instanceof HttpErrorResponse && err.status === 409) {
        this.selectedHora.set(null);
        this.step.set(3);
        if (this.selectedFecha()) {
          await this.loadHoras(this.selectedFecha());
        }
      }
    } finally {
      this.submitting.set(false);
    }
  }

  abrirWaitlist(): void {
    const p = this.portal();
    this.waitlistSent.set(false);
    this.waitlistForm.patchValue({
      fecha:
        this.selectedFecha() ||
        this.diasDisponibles()[0] ||
        hoyEnZona(p?.negocio.zona_horaria ?? 'America/Costa_Rica'),
    });
    this.showWaitlist.set(true);
  }

  async enviarWaitlist(): Promise<void> {
    const srv = this.selectedServicio();
    if (!srv || this.waitlistForm.invalid) return;
    const raw = this.waitlistForm.getRawValue();
    const whatsapp = normalizarWhatsappCR(raw.whatsapp);
    if (!whatsapp) {
      this.toast.error('Ingresá un número de WhatsApp válido.');
      return;
    }

    this.waitlistSubmitting.set(true);
    try {
      await this.api.unirseListaEspera(this.slug(), {
        servicioId: srv.id,
        fecha: raw.fecha,
        nombre: raw.nombre.trim(),
        whatsapp,
        profesionalId: this.selectedProfesional()?.id,
        email: raw.email.trim() || undefined,
        notas: raw.notas.trim() || undefined,
      });
      this.waitlistSent.set(true);
      this.showWaitlist.set(false);
      this.toast.success('¡Te anotamos en la lista de espera!');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.waitlistSubmitting.set(false);
    }
  }

  ngOnDestroy(): void {
    this.branding.hideBranding.set(false);
  }
}
