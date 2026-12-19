import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { Servicio } from '../../core/models/api.models';
import { formatDuracion, formatPrecio, getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-servicios-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Servicios</h1>
          <p class="text-sm text-slate-600">
            Definí duración exacta, descanso y precio. Tus clientes solo ven estos valores fijos.
          </p>
        </div>
        <button
          type="button"
          [disabled]="!auth.negocioOperativo()"
          (click)="openCreate()"
          class="inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          + Nuevo servicio
        </button>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-500">Cargando servicios...</div>
      } @else if (servicios().length === 0) {
        <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <h2 class="text-base font-semibold text-slate-900">Todavía no tenés servicios</h2>
          <p class="mt-1 text-sm text-slate-500">
            Agregá tu primer servicio (ej. Corte clásico, 30 min, ₡5.000) para habilitar tu agenda.
          </p>
          <button
            type="button"
            [disabled]="!auth.negocioOperativo()"
            (click)="openCreate()"
            class="mt-4 inline-flex h-9 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Crear primer servicio
          </button>
        </div>
      } @else {
        <div class="space-y-3">
          @for (s of servicios(); track s.id) {
            <div class="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="font-semibold text-slate-900">{{ s.nombre }}</h2>
                  <span
                    class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                    [class]="
                      s.activo
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    "
                  >
                    {{ s.activo ? 'Activo' : 'Inactivo' }}
                  </span>
                </div>
                @if (s.descripcion) {
                  <p class="text-sm text-slate-600">{{ s.descripcion }}</p>
                }
                <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>⏱️ {{ formatDuracion(s.duracion_min) }}</span>
                  @if (s.buffer_min > 0) {
                    <span>• +{{ s.buffer_min }} min descanso</span>
                  }
                  <span class="font-semibold text-slate-900">
                    {{ formatPrecio(s.precio, auth.negocio()?.moneda) }}
                  </span>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="toggleActivo(s)"
                  class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {{ s.activo ? 'Desactivar' : 'Activar' }}
                </button>
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="openEdit(s)"
                  class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Editar
                </button>
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="remove(s)"
                  class="h-9 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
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
        <div class="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 class="text-lg font-bold text-slate-900">
              {{ editingId() ? 'Editar servicio' : 'Nuevo servicio' }}
            </h2>
            <p class="mt-0.5 text-xs text-slate-500">La duración debe ser múltiplo de 5 minutos.</p>

            <form [formGroup]="form" (ngSubmit)="save()" class="mt-4 space-y-4">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Nombre</label>
                <input
                  type="text"
                  formControlName="nombre"
                  placeholder="Ej. Corte + Barba"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Descripción (opcional)</label>
                <textarea
                  rows="2"
                  formControlName="descripcion"
                  placeholder="Detalle corto que verá el cliente"
                  class="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                ></textarea>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div class="space-y-1.5">
                  <label class="block text-sm font-medium text-slate-700">Duración (min)</label>
                  <input
                    type="number"
                    min="5"
                    max="480"
                    step="5"
                    formControlName="duracionMin"
                    class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                </div>
                <div class="space-y-1.5">
                  <label class="block text-sm font-medium text-slate-700">Descanso (min)</label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    step="5"
                    formControlName="bufferMin"
                    class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                </div>
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">
                  Precio ({{ auth.negocio()?.moneda ?? 'CRC' }})
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  formControlName="precio"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
              </div>

              <label class="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" formControlName="activo" class="h-4 w-4 rounded border-slate-300" />
                Servicio visible para reservas
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="closeModal()"
                  class="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  [disabled]="form.invalid || saving()"
                  class="h-10 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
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
