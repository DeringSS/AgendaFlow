import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { Profesional, Servicio } from '../../core/models/api.models';
import { formatDuracion, getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-profesionales-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Profesionales</h1>
          <p class="text-sm text-slate-600">
            Administrá tu equipo y marcá qué servicios realiza cada persona.
          </p>
        </div>
        <button
          type="button"
          [disabled]="!auth.negocioOperativo()"
          (click)="openCreate()"
          class="inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          + Nuevo profesional
        </button>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-500">Cargando equipo...</div>
      } @else if (profesionales().length === 0) {
        <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <h2 class="text-base font-semibold text-slate-900">Sin profesionales registrados</h2>
          <p class="mt-1 text-sm text-slate-500">Agregá al menos un profesional para recibir reservas.</p>
        </div>
      } @else {
        <div class="grid gap-4 lg:grid-cols-2">
          @for (p of profesionales(); track p.id) {
            <div class="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div class="space-y-4">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-3">
                    <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
                      {{ initials(p.nombre) }}
                    </div>
                    <div>
                      <div class="flex flex-wrap items-center gap-2">
                        <h2 class="font-semibold text-slate-900">{{ p.nombre }}</h2>
                        <span
                          class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                          [class]="
                            p.activo
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          "
                        >
                          {{ p.activo ? 'Activo' : 'Inactivo' }}
                        </span>
                      </div>
                      @if (p.bio) {
                        <p class="mt-0.5 text-xs text-slate-600">{{ p.bio }}</p>
                      }
                    </div>
                  </div>

                  <div class="flex gap-1.5">
                    <button
                      type="button"
                      [disabled]="!auth.negocioOperativo()"
                      (click)="openEdit(p)"
                      class="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      [disabled]="!auth.negocioOperativo()"
                      (click)="remove(p)"
                      class="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>

                <!-- Servicios asignados -->
                <div class="border-t border-slate-100 pt-3">
                  <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Servicios que realiza
                  </p>
                  @if (servicios().length === 0) {
                    <p class="text-xs text-slate-400">Creá servicios primero para asignarlos.</p>
                  } @else {
                    <div class="space-y-1.5">
                      @for (s of servicios(); track s.id) {
                        <label class="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
                          <span class="flex items-center gap-2 text-slate-800">
                            <input
                              type="checkbox"
                              [disabled]="!auth.negocioOperativo()"
                              [checked]="isServicioAssigned(p.id, s.id)"
                              (change)="toggleServicio(p.id, s.id)"
                              class="h-4 w-4 rounded border-slate-300"
                            />
                            <span>{{ s.nombre }}</span>
                          </span>
                          <span class="text-xs text-slate-500">{{ formatDuracion(s.duracion_min) }}</span>
                        </label>
                      }
                    </div>
                  }
                </div>
              </div>

              @if (servicios().length > 0) {
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo() || savingAssignId() === p.id"
                  (click)="saveAsignaciones(p.id)"
                  class="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {{ savingAssignId() === p.id ? 'Guardando...' : 'Guardar servicios asignados' }}
                </button>
              }
            </div>
          }
        </div>
      }

      @if (modalOpen()) {
        <div class="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 class="text-lg font-bold text-slate-900">
              {{ editingId() ? 'Editar profesional' : 'Nuevo profesional' }}
            </h2>

            <form [formGroup]="form" (ngSubmit)="save()" class="mt-4 space-y-4">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Nombre</label>
                <input
                  type="text"
                  formControlName="nombre"
                  placeholder="Ej. Andrés Rojas"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Bio / especialidad (opcional)</label>
                <textarea
                  rows="2"
                  formControlName="bio"
                  placeholder="Ej. Especialista en fades y barba"
                  class="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                ></textarea>
              </div>

              <label class="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" formControlName="activo" class="h-4 w-4 rounded border-slate-300" />
                Disponible para recibir reservas
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="modalOpen.set(false)"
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
export class ProfesionalesPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly savingAssignId = signal<string | null>(null);
  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);

  readonly profesionales = signal<Profesional[]>([]);
  readonly servicios = signal<Servicio[]>([]);
  private readonly asignaciones = signal<Record<string, string[]>>({});

  readonly formatDuracion = formatDuracion;

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    bio: ['', [Validators.maxLength(300)]],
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
      const [profs, servs] = await Promise.all([
        this.api.listarProfesionales(neg.id),
        this.api.listarServicios(neg.id),
      ]);
      this.profesionales.set(profs);
      this.servicios.set(servs);

      const map: Record<string, string[]> = {};
      for (const p of profs) {
        map[p.id] = (p.profesional_servicios ?? []).map((x) => x.servicio_id);
      }
      this.asignaciones.set(map);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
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

  isServicioAssigned(profesionalId: string, servicioId: string): boolean {
    return (this.asignaciones()[profesionalId] ?? []).includes(servicioId);
  }

  toggleServicio(profesionalId: string, servicioId: string): void {
    this.asignaciones.update((current) => {
      const list = current[profesionalId] ?? [];
      const next = list.includes(servicioId)
        ? list.filter((id) => id !== servicioId)
        : [...list, servicioId];
      return { ...current, [profesionalId]: next };
    });
  }

  async saveAsignaciones(profesionalId: string): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) return;
    this.savingAssignId.set(profesionalId);
    try {
      await this.api.asignarServicios(
        profesionalId,
        neg.id,
        this.asignaciones()[profesionalId] ?? [],
      );
      this.toast.success('Servicios actualizados');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.savingAssignId.set(null);
    }
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset({ nombre: '', bio: '', activo: true });
    this.modalOpen.set(true);
  }

  openEdit(p: Profesional): void {
    this.editingId.set(p.id);
    this.form.reset({ nombre: p.nombre, bio: p.bio ?? '', activo: p.activo });
    this.modalOpen.set(true);
  }

  async save(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg || this.form.invalid) return;
    const raw = this.form.getRawValue();
    this.saving.set(true);
    try {
      if (this.editingId()) {
        await this.api.actualizarProfesional(this.editingId()!, {
          nombre: raw.nombre.trim(),
          bio: raw.bio.trim() || null,
          activo: raw.activo,
        });
        this.toast.success('Profesional actualizado');
      } else {
        await this.api.crearProfesional({
          negocioId: neg.id,
          nombre: raw.nombre.trim(),
          bio: raw.bio.trim() || undefined,
          activo: raw.activo,
        });
        this.toast.success('Profesional agregado');
      }
      this.modalOpen.set(false);
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(p: Profesional): Promise<void> {
    if (!confirm(`¿Eliminar a "${p.nombre}"? Si ya tiene citas, mejor desactivalo.`)) return;
    try {
      await this.api.eliminarProfesional(p.id);
      this.toast.success('Profesional eliminado');
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err, 'No se pudo eliminar (puede tener citas asociadas).'));
    }
  }
}
