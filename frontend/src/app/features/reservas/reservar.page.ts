import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PortalApiService } from '../../core/services/portal-api.service';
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

type ServicioPublico = PortalPayload['servicios'][number];
type ProfesionalPublico = PortalPayload['profesionales'][number];

@Component({
  selector: 'app-reservar-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    @if (loadingPortal()) {
      <div class="py-16 text-center text-sm font-medium text-slate-500">Cargando agenda...</div>
    } @else if (!portal()) {
      <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <h1 class="text-lg font-semibold text-slate-900">Negocio no encontrado</h1>
        <p class="mt-1 text-sm text-slate-500">Revisá que el enlace sea correcto.</p>
      </div>
    } @else if (!portal()!.disponible) {
      <div class="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 px-6 py-12 text-center">
        <h1 class="text-lg font-semibold text-amber-900">Reservas temporalmente no disponibles</h1>
        <p class="text-sm text-amber-800">
          {{ portal()!.negocio.nombre }} no está recibiendo reservas en línea en este momento.
        </p>
        <a
          [routerLink]="['/b', slug()]"
          class="inline-flex h-10 items-center rounded-lg bg-amber-700 px-4 text-sm font-medium text-white hover:bg-amber-800"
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
          [style.backgroundColor]="neg.color_primario || '#0f172a'"
        >
          <div class="min-w-0">
            <a
              [routerLink]="['/b', neg.slug]"
              class="inline-flex items-center gap-1 text-xs font-medium text-white/80 hover:text-white"
            >
              ← {{ neg.nombre }}
            </a>
            <h1 class="mt-0.5 truncate text-lg font-bold">Reservar cita</h1>
          </div>
          <span class="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            Paso {{ step() }} de 4
          </span>
        </div>

        <!-- Stepper -->
        <div class="grid grid-cols-4 gap-2">
          @for (s of steps; track s.num) {
            <button
              type="button"
              [disabled]="!canJumpTo(s.num)"
              (click)="goToStep(s.num)"
              class="rounded-xl border px-2 py-2 text-center text-xs font-medium transition"
              [class]="
                step() === s.num
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : s.num < step()
                    ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    : 'border-slate-200 bg-slate-100 text-slate-400'
              "
            >
              <span class="hidden sm:inline">{{ s.num }}. </span>{{ s.label }}
            </button>
          }
        </div>

        <!-- PASO 1: Servicio -->
        @if (step() === 1) {
          <section class="space-y-3">
            <h2 class="text-lg font-bold text-slate-900">1. Elegí tu servicio</h2>
            @if (portal()!.servicios.length === 0) {
              <div class="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                Este negocio aún no tiene servicios disponibles.
              </div>
            } @else {
              <div class="space-y-2.5">
                @for (srv of portal()!.servicios; track srv.id) {
                  <button
                    type="button"
                    (click)="selectServicio(srv)"
                    class="flex w-full items-center justify-between gap-4 rounded-2xl border bg-white p-4 text-left transition hover:border-slate-900"
                    [class]="
                      selectedServicio()?.id === srv.id
                        ? 'border-slate-900 ring-2 ring-slate-900/10'
                        : 'border-slate-200'
                    "
                  >
                    <div class="min-w-0">
                      <p class="font-semibold text-slate-900">{{ srv.nombre }}</p>
                      @if (srv.descripcion) {
                        <p class="mt-0.5 text-xs text-slate-600">{{ srv.descripcion }}</p>
                      }
                      <p class="mt-1.5 text-xs text-slate-500">⏱️ {{ formatDuracion(srv.duracion_min) }}</p>
                    </div>
                    <span class="shrink-0 text-base font-bold text-slate-900">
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
              <h2 class="text-lg font-bold text-slate-900">2. ¿Con quién querés atenderte?</h2>
              <button
                type="button"
                (click)="step.set(1)"
                class="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Cambiar servicio
              </button>
            </div>

            <div class="space-y-2.5">
              <button
                type="button"
                (click)="selectProfesional(null)"
                class="flex w-full items-center gap-3 rounded-2xl border bg-white p-4 text-left transition hover:border-slate-900"
                [class]="
                  selectedProfesional() === null && profesionalChosen()
                    ? 'border-slate-900 ring-2 ring-slate-900/10'
                    : 'border-slate-200'
                "
              >
                <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-lg text-sky-700">
                  ✨
                </div>
                <div>
                  <p class="font-semibold text-slate-900">Cualquier profesional disponible</p>
                  <p class="text-xs text-slate-500">Te mostramos más horarios libres y asignamos automáticamente.</p>
                </div>
              </button>

              @for (prof of profesionalesElegibles(); track prof.id) {
                <button
                  type="button"
                  (click)="selectProfesional(prof)"
                  class="flex w-full items-center gap-3 rounded-2xl border bg-white p-4 text-left transition hover:border-slate-900"
                  [class]="
                    selectedProfesional()?.id === prof.id
                      ? 'border-slate-900 ring-2 ring-slate-900/10'
                      : 'border-slate-200'
                  "
                >
                  <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
                    {{ initials(prof.nombre) }}
                  </div>
                  <div class="min-w-0">
                    <p class="font-semibold text-slate-900">{{ prof.nombre }}</p>
                    @if (prof.bio) {
                      <p class="mt-0.5 text-xs text-slate-600">{{ prof.bio }}</p>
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
              <h2 class="text-lg font-bold text-slate-900">3. Elegí día y hora</h2>
              <button
                type="button"
                (click)="step.set(profesionalesElegibles().length > 1 ? 2 : 1)"
                class="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                ← Atrás
              </button>
            </div>

            <!-- Días disponibles -->
            <div class="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
              <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Días disponibles</p>
              @if (loadingDias()) {
                <p class="py-6 text-center text-sm text-slate-500">Buscando fechas libres...</p>
              } @else if (diasDisponibles().length === 0) {
                <div class="py-6 text-center">
                  <p class="text-sm font-medium text-slate-800">No hay fechas libres próximas</p>
                  <p class="mt-1 text-xs text-slate-500">
                    Probá eligiendo otro profesional o servicio.
                  </p>
                </div>
              } @else {
                <div class="flex gap-2 overflow-x-auto pb-2">
                  @for (d of diasFormateados(); track d.fecha) {
                    <button
                      type="button"
                      (click)="selectFecha(d.fecha)"
                      class="flex min-w-16 shrink-0 flex-col items-center rounded-xl border px-3 py-2.5 text-center transition"
                      [class]="
                        selectedFecha() === d.fecha
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400'
                      "
                    >
                      <span class="text-[11px] uppercase opacity-75">{{ d.diaSemana }}</span>
                      <span class="text-lg font-bold leading-tight">{{ d.diaNum }}</span>
                      <span class="text-[11px] capitalize opacity-75">{{ d.mes }}</span>
                    </button>
                  }
                </div>
              }
            </div>

            <!-- Horas disponibles -->
            @if (selectedFecha()) {
              <div class="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div class="flex items-center justify-between">
                  <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Horas libres ({{ selectedServicio()?.duracion_min }} min)
                  </p>
                </div>

                @if (loadingHoras()) {
                  <p class="py-6 text-center text-sm text-slate-500">Calculando horarios...</p>
                } @else if (horasDisponibles().length === 0) {
                  <p class="py-6 text-center text-sm text-slate-500">
                    Ya no quedan espacios libres ese día. Elegí otra fecha.
                  </p>
                } @else {
                  <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                    @for (slot of horasDisponibles(); track slot.inicio) {
                      <button
                        type="button"
                        (click)="selectHora(slot.inicio)"
                        class="h-10 rounded-xl border text-sm font-semibold transition"
                        [class]="
                          selectedHora() === slot.inicio
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-900 hover:bg-slate-50'
                        "
                      >
                        {{ formatHoraLocal(slot.inicio, neg.zona_horaria) }}
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </section>
        }

        <!-- PASO 4: Confirmar -->
        @if (step() === 4 && selectedServicio() && selectedHora()) {
          <section class="space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-lg font-bold text-slate-900">4. Tus datos y confirmar</h2>
              <button
                type="button"
                (click)="step.set(3)"
                class="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Cambiar hora
              </button>
            </div>

            <!-- Resumen -->
            <div class="space-y-2 rounded-2xl border border-slate-200 bg-slate-100/70 p-4 text-sm">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-slate-900">{{ selectedServicio()!.nombre }}</span>
                <span class="font-bold text-slate-900">
                  {{ formatPrecio(selectedServicio()!.precio, neg.moneda) }}
                </span>
              </div>
              <p class="capitalize text-slate-700">
                📅 {{ formatFechaLargaLocal(selectedHora()!, neg.zona_horaria) }} ·
                <strong>{{ formatHoraLocal(selectedHora()!, neg.zona_horaria) }}</strong>
              </p>
              <p class="text-slate-600">
                ⏱️ {{ formatDuracion(selectedServicio()!.duracion_min) }} · 👤
                {{ selectedProfesional()?.nombre ?? 'Cualquier profesional disponible' }}
              </p>
            </div>

            <form
              [formGroup]="form"
              (ngSubmit)="confirmarCita()"
              class="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Tu nombre</label>
                <input
                  type="text"
                  formControlName="nombre"
                  placeholder="Ej. María González"
                  class="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
                @if (form.controls.nombre.touched && form.controls.nombre.invalid) {
                  <p class="text-xs font-medium text-rose-600">Ingresá tu nombre (mín. 2 caracteres).</p>
                }
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Número de WhatsApp</label>
                <input
                  type="tel"
                  formControlName="whatsapp"
                  placeholder="8888-7766"
                  class="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
                <p class="text-xs text-slate-500">
                  8 dígitos de Costa Rica o formato internacional (+506...).
                </p>
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Notas para el profesional (opcional)</label>
                <textarea
                  rows="2"
                  formControlName="notas"
                  placeholder="Ej. Primera visita, referencia o preferencia"
                  class="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                ></textarea>
              </div>

              <button
                type="submit"
                [disabled]="form.invalid || submitting()"
                class="h-12 w-full rounded-xl text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
                [style.backgroundColor]="neg.color_primario || '#0f172a'"
              >
                {{ submitting() ? 'Confirmando reserva...' : 'Confirmar cita' }}
              </button>
              <p class="text-center text-xs text-slate-500">
                No necesitás crear cuenta. Recibirás un enlace único para ver o cancelar tu cita.
              </p>
            </form>
          </section>
        }
      </div>
    }
  `,
})
export class ReservarPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PortalApiService);
  private readonly toast = inject(ToastService);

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

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    whatsapp: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(20)]],
    notas: ['', [Validators.maxLength(300)]],
  });

  async ngOnInit(): Promise<void> {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.slug.set(slug);

    try {
      const data = await this.api.obtenerPortal(slug);
      this.portal.set(data);

      const servicioParam = this.route.snapshot.queryParamMap.get('servicio');
      if (data.disponible && servicioParam) {
        const match = data.servicios.find((s) => s.id === servicioParam);
        if (match) {
          await this.selectServicio(match);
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
      // Límite del RPC obtener_dias_disponibles: máx 62 días.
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

      if (fechas.length > 0) {
        await this.selectFecha(fechas[0]);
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
}
