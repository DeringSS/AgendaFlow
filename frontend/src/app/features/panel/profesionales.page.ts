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
          <h1 class="font-display text-2xl font-bold text-white">Profesionales</h1>
          <p class="text-sm text-slate-400">
            Administrá tu equipo y marcá qué servicios realiza cada persona.
          </p>
        </div>
        <button
          type="button"
          [disabled]="!auth.negocioOperativo()"
          (click)="openCreate()"
          class="af-btn-primary inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm"
        >
          + Nuevo profesional
        </button>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-400">Cargando equipo...</div>
      } @else if (profesionales().length === 0) {
        <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-12 text-center">
          <h2 class="font-display text-base font-semibold text-white">Sin profesionales registrados</h2>
          <p class="mt-1 text-sm text-slate-400">Agregá al menos un profesional para recibir reservas.</p>
        </div>
      } @else {
        <div class="grid gap-4 lg:grid-cols-2">
          @for (p of profesionales(); track p.id) {
            <div class="af-glass af-glass-hover flex flex-col justify-between gap-4 rounded-2xl p-5">
              <div class="space-y-4">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-3">
                    <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cyan-400/15 font-display text-sm font-bold text-cyan-300 ring-1 ring-cyan-400/35">
                      {{ initials(p.nombre) }}
                    </div>
                    <div>
                      <div class="flex flex-wrap items-center gap-2">
                        <h2 class="font-display font-semibold text-white">{{ p.nombre }}</h2>
                        <span
                          class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                          [class]="
                            p.activo
                              ? 'bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/30'
                              : 'bg-white/[0.06] text-slate-400 ring-1 ring-inset ring-white/10'
                          "
                        >
                          {{ p.activo ? 'Activo' : 'Inactivo' }}
                        </span>
                      </div>
                      @if (p.bio) {
                        <p class="mt-0.5 text-xs text-slate-400">{{ p.bio }}</p>
                      }
                    </div>
                  </div>

                  <div class="flex gap-1.5">
                    <button
                      type="button"
                      [disabled]="!auth.negocioOperativo()"
                      (click)="openEdit(p)"
                      class="af-btn-secondary rounded-lg px-2.5 py-1 text-xs font-medium disabled:opacity-50"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      [disabled]="!auth.negocioOperativo()"
                      (click)="remove(p)"
                      class="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>

                <!-- Servicios asignados -->
                <div class="border-t border-white/[0.07] pt-3">
                  <p class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Servicios que realiza
                  </p>
                  @if (servicios().length === 0) {
                    <p class="text-xs text-slate-500">Creá servicios primero para asignarlos.</p>
                  } @else {
                    <div class="space-y-1.5">
                      @for (s of servicios(); track s.id) {
                        <label class="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.08] bg-[#06080F]/60 px-3 py-2 text-sm transition hover:border-cyan-400/30">
                          <span class="flex items-center gap-2 text-slate-200">
                            <input
                              type="checkbox"
                              [disabled]="!auth.negocioOperativo()"
                              [checked]="isServicioAssigned(p.id, s.id)"
                              (change)="toggleServicio(p.id, s.id)"
                              class="h-4 w-4 rounded"
                            />
                            <span>{{ s.nombre }}</span>
                          </span>
                          <span class="font-mono text-xs text-slate-400">{{ formatDuracion(s.duracion_min) }}</span>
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
                  class="af-btn-secondary h-9 w-full rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {{ savingAssignId() === p.id ? 'Guardando...' : 'Guardar servicios asignados' }}
                </button>
              }
            </div>
          }
        </div>
      }

      @if (modalOpen()) {
        <div class="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-2xl border border-white/12 bg-[#0D1220] p-6 shadow-2xl">
            <h2 class="font-display text-lg font-bold text-white">
              {{ editingId() ? 'Editar profesional' : 'Nuevo profesional' }}
            </h2>

            <form [formGroup]="form" (ngSubmit)="save()" class="mt-4 space-y-4">
              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Nombre</label>
                <input
                  type="text"
                  formControlName="nombre"
                  placeholder="Ej. Andrés Rojas"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Bio / especialidad (opcional)</label>
                <textarea
                  rows="2"
                  formControlName="bio"
                  placeholder="Ej. Especialista en fades y barba"
                  class="af-input w-full rounded-xl p-3 text-sm"
                ></textarea>
              </div>

              <label class="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" formControlName="activo" class="h-4 w-4 rounded" />
                Disponible para recibir reservas
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="modalOpen.set(false)"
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
