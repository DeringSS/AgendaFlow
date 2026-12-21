import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { Servicio } from '../../core/models/api.models';
import { formatDuracion, formatPrecio, getApiErrorMessage } from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

@Component({
  selector: 'app-servicios-page',
  standalone: true,
  imports: [ReactiveFormsModule, AfIconComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold text-white">Servicios</h1>
          <p class="text-sm text-slate-400">
            Definí duración exacta, descanso y precio. Tus clientes solo ven estos valores fijos.
          </p>
        </div>
        <button
          type="button"
          [disabled]="!auth.negocioOperativo()"
          (click)="openCreate()"
          class="af-btn-primary inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm"
        >
          + Nuevo servicio
        </button>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-400">Cargando servicios...</div>
      } @else if (servicios().length === 0) {
        <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-12 text-center">
          <h2 class="font-display text-base font-semibold text-white">Todavía no tenés servicios</h2>
          <p class="mt-1 text-sm text-slate-400">
            Agregá tu primer servicio (ej. Corte clásico, 30 min, ₡5.000) para habilitar tu agenda.
          </p>
          <button
            type="button"
            [disabled]="!auth.negocioOperativo()"
            (click)="openCreate()"
            class="af-btn-primary mt-4 inline-flex h-9 items-center rounded-lg px-4 text-sm"
          >
            Crear primer servicio
          </button>
        </div>
      } @else {
        <div class="space-y-3">
          @for (s of servicios(); track s.id) {
            <div class="af-glass af-glass-hover flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="font-display font-semibold text-white">{{ s.nombre }}</h2>
                  <span
                    class="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    [class]="
                      s.activo
                        ? 'bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/30'
                        : 'bg-white/[0.06] text-slate-400 ring-1 ring-inset ring-white/10'
                    "
                  >
                    {{ s.activo ? 'Activo' : 'Inactivo' }}
                  </span>
                </div>
                @if (s.descripcion) {
                  <p class="text-sm text-slate-400">{{ s.descripcion }}</p>
                }
                <div class="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-400">
                  <span class="inline-flex items-center gap-1">
                    <app-icon name="clock" sizeClass="h-3.5 w-3.5 text-cyan-400/80" />
                    {{ formatDuracion(s.duracion_min) }}
                  </span>
                  @if (s.buffer_min > 0) {
                    <span>• +{{ s.buffer_min }} min descanso</span>
                  }
                  <span class="font-semibold text-cyan-300">
                    {{ formatPrecio(s.precio, auth.negocio()?.moneda) }}
                  </span>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="toggleActivo(s)"
                  class="af-btn-secondary h-9 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
                >
                  {{ s.activo ? 'Desactivar' : 'Activar' }}
                </button>
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="openEdit(s)"
                  class="af-btn-secondary h-9 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
                >
                  Editar
                </button>
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="remove(s)"
                  class="h-9 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  Eliminar
                </button>
              </div>
            </div>
          }
        </div>
      }

      <!-- Modal -->
      @if (modalOpen()) {
        <div class="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-2xl border border-white/12 bg-[#0D1220] p-6 shadow-2xl">
            <h2 class="font-display text-lg font-bold text-white">
              {{ editingId() ? 'Editar servicio' : 'Nuevo servicio' }}
            </h2>
            <p class="mt-0.5 text-xs text-slate-400">La duración debe ser múltiplo de 5 minutos.</p>

            <form [formGroup]="form" (ngSubmit)="save()" class="mt-4 space-y-4">
              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Nombre</label>
                <input
                  type="text"
                  formControlName="nombre"
                  placeholder="Ej. Corte + Barba"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Descripción (opcional)</label>
                <textarea
                  rows="2"
                  formControlName="descripcion"
                  placeholder="Detalle corto que verá el cliente"
                  class="af-input w-full rounded-xl p-3 text-sm"
                ></textarea>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div class="space-y-1.5">
                  <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Duración (min)</label>
                  <input
                    type="number"
                    min="5"
                    max="480"
                    step="5"
                    formControlName="duracionMin"
                    class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                  />
                </div>
                <div class="space-y-1.5">
                  <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Descanso (min)</label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    step="5"
                    formControlName="bufferMin"
                    class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                  />
                </div>
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  Precio ({{ auth.negocio()?.moneda ?? 'CRC' }})
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  formControlName="precio"
                  class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                />
              </div>

              <label class="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" formControlName="activo" class="h-4 w-4 rounded" />
                Servicio visible para reservas
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="closeModal()"
                  class="af-btn-secondary h-10 rounded-xl px-4 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  [disabled]="form.invalid || saving()"
                  class="af-btn-primary h-10 rounded-xl px-4 text-sm"
                >
                  {{ saving() ? 'Guardando...' : 'Guardar' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class ServiciosPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly servicios = signal<Servicio[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatDuracion = formatDuracion;

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    descripcion: ['', [Validators.maxLength(300)]],
    duracionMin: [30, [Validators.required, Validators.min(5), Validators.max(480)]],
    bufferMin: [5, [Validators.required, Validators.min(0), Validators.max(60)]],
    precio: [5000, [Validators.required, Validators.min(0)]],
    activo: [true],
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      this.servicios.set(await this.api.listarServicios(neg.id));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset({
      nombre: '',
      descripcion: '',
      duracionMin: 30,
      bufferMin: 5,
      precio: 5000,
      activo: true,
    });
    this.modalOpen.set(true);
  }

  openEdit(s: Servicio): void {
    this.editingId.set(s.id);
    this.form.reset({
      nombre: s.nombre,
      descripcion: s.descripcion ?? '',
      duracionMin: s.duracion_min,
      bufferMin: s.buffer_min,
      precio: s.precio,
      activo: s.activo,
    });
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  async save(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg || this.form.invalid) return;

    const raw = this.form.getRawValue();
    if (Number(raw.duracionMin) % 5 !== 0) {
      this.toast.error('La duración debe ser múltiplo de 5 minutos.');
      return;
    }

    this.saving.set(true);
    try {
      if (this.editingId()) {
        await this.api.actualizarServicio(this.editingId()!, {
          nombre: raw.nombre.trim(),
          descripcion: raw.descripcion.trim() || null,
          duracionMin: Number(raw.duracionMin),
          bufferMin: Number(raw.bufferMin),
          precio: Number(raw.precio),
          activo: raw.activo,
        });
        this.toast.success('Servicio actualizado');
      } else {
        await this.api.crearServicio({
          negocioId: neg.id,
          nombre: raw.nombre.trim(),
          descripcion: raw.descripcion.trim() || undefined,
          duracionMin: Number(raw.duracionMin),
          bufferMin: Number(raw.bufferMin),
          precio: Number(raw.precio),
          activo: raw.activo,
        });
        this.toast.success('Servicio creado');
      }
      this.modalOpen.set(false);
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  async toggleActivo(s: Servicio): Promise<void> {
    try {
      await this.api.actualizarServicio(s.id, { activo: !s.activo });
      this.toast.success(s.activo ? 'Servicio desactivado' : 'Servicio activado');
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    }
  }

  async remove(s: Servicio): Promise<void> {
    if (!confirm(`¿Eliminar el servicio "${s.nombre}"? Si ya tiene citas, mejor desactivalo.`)) {
      return;
    }
    try {
      await this.api.eliminarServicio(s.id);
      this.toast.success('Servicio eliminado');
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err, 'No se pudo eliminar (puede tener citas asociadas).'));
    }
  }
}
