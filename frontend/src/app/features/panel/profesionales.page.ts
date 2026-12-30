import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { InvitacionMiembro, Profesional, Servicio } from '../../core/models/api.models';
import { formatDuracion, formatFechaHoraLocal, getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-profesionales-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-[#1B1113]">Profesionales</h1>
          <p class="text-sm text-[#524245]">
            Administrá tu equipo y marcá qué servicios realiza cada persona.
          </p>
        </div>
        <button
          type="button"
          [disabled]="!auth.negocioOperativo() || limiteAlcanzado()"
          (click)="openCreate()"
          class="af-btn-primary inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm disabled:opacity-50"
        >
          + Nuevo profesional
        </button>
      </div>

      @if (maxProfesionales(); as limite) {
        <div
          class="af-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
          [class]="limiteAlcanzado() ? 'border-[#FFA3AE] bg-[#FFE8EB]' : ''"
        >
          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-semibold text-[#1C242B]">
                Cupo de profesionales activos
              </span>
              <span
                class="font-mono font-semibold"
                [class]="limiteAlcanzado() ? 'text-[#8F0417]' : 'text-[#475569]'"
              >
                {{ activosCount() }} / {{ limite }}
              </span>
            </div>
            <div class="h-2 w-full overflow-hidden rounded-full bg-[#EEF2F5]">
              <div
                class="h-full rounded-full transition-all duration-200"
                [class]="limiteAlcanzado() ? 'bg-[#E11D3A]' : 'bg-[#0F6B4B]'"
                [style.width.%]="porcentajeCupo()"
              ></div>
            </div>
            @if (limiteAlcanzado()) {
              <p class="text-xs text-[#5B0A14]">
                Alcanzaste el límite de profesionales activos de tu plan. Desactivá uno existente o mejorá tu plan para agregar más.
              </p>
            }
          </div>
          @if (limiteAlcanzado()) {
            <a
              routerLink="/panel/suscripcion"
              class="af-btn-primary inline-flex h-9 shrink-0 items-center justify-center rounded-lg px-3.5 text-xs font-semibold"
            >
              Mejorar plan
            </a>
          }
        </div>
      }

      @if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando equipo...</div>
      } @else if (profesionales().length === 0) {
        <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
          <h2 class="text-base font-bold text-[#1B1113]">Sin profesionales registrados</h2>
          <p class="mt-1 text-sm text-[#524245]">Agregá al menos un profesional para recibir reservas.</p>
        </div>
      } @else {
        <div class="grid gap-4 lg:grid-cols-2">
          @for (p of profesionales(); track p.id) {
            <div class="af-card flex flex-col justify-between gap-4 rounded-2xl p-5">
              <div class="space-y-4">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-3">
                    <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#CBD5E1] bg-[#EEF2F5] text-sm font-bold text-[#1C242B]">
                      {{ initials(p.nombre) }}
                    </div>
                    <div>
                      <div class="flex flex-wrap items-center gap-2">
                        <h2 class="font-bold text-[#1B1113]">{{ p.nombre }}</h2>
                        <span
                          class="rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                          [class]="
                            p.activo
                              ? 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B]'
                              : 'border-[var(--af-border)] bg-[#F4EEED] text-[#524245]'
                          "
                        >
                          {{ p.activo ? 'Activo' : 'Inactivo' }}
                        </span>
                        @if (p.user_id) {
                          <span class="rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-2 py-0.5 text-[11px] font-semibold text-[#0F6B4B]">
                            Acceso activo
                          </span>
                        }
                      </div>
                      @if (p.bio) {
                        <p class="mt-0.5 text-xs text-[#524245]">{{ p.bio }}</p>
                      }
                      @if (!p.user_id) {
                        @if (auth.tieneFeature('login_profesional')) {
                          <button
                            type="button"
                            [disabled]="!auth.negocioOperativo()"
                            (click)="openInvite(p)"
                            class="mt-1.5 inline-flex items-center text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline disabled:opacity-50"
                          >
                            Invitar acceso a su agenda →
                          </button>
                        } @else {
                          <a
                            routerLink="/panel/suscripcion"
                            class="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
                          >
                            <span class="rounded-full bg-[#EEF2F5] px-2 py-0.5 text-[10px] text-[#1C242B]">Profesional</span>
                            Invitar acceso individual
                          </a>
                        }
                      }
                    </div>
                  </div>

                  <div class="flex gap-1.5">
                    <button
                      type="button"
                      [disabled]="!auth.negocioOperativo()"
                      (click)="openEdit(p)"
                      class="af-btn-secondary rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      [disabled]="!auth.negocioOperativo()"
                      (click)="remove(p)"
                      class="af-btn-danger rounded-lg px-2.5 py-1 text-xs disabled:opacity-50"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>

                <!-- Servicios asignados -->
                <div class="border-t border-[var(--af-border)] pt-3">
                  <p class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E5B5F]">
                    Servicios que realiza
                  </p>
                  @if (servicios().length === 0) {
                    <p class="text-xs text-[#6E5B5F]">Creá servicios primero para asignarlos.</p>
                  } @else {
                    <div class="space-y-1.5">
                      @for (s of servicios(); track s.id) {
                        <label class="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--af-border)] bg-[#F8FAFC] px-3 py-2 text-sm transition-colors hover:border-[#94A3B8]">
                          <span class="flex items-center gap-2 text-[#1B1113]">
                            <input
                              type="checkbox"
                              [disabled]="!auth.negocioOperativo()"
                              [checked]="isServicioAssigned(p.id, s.id)"
                              (change)="toggleServicio(p.id, s.id)"
                              class="h-4 w-4 rounded"
                            />
                            <span>{{ s.nombre }}</span>
                          </span>
                          <span class="font-mono text-xs text-[#6E5B5F]">{{ formatDuracion(s.duracion_min) }}</span>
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

      @if (invitacionesPendientes().length > 0) {
        <section class="space-y-3">
          <h2 class="text-base font-bold text-[#1B1113]">Invitaciones pendientes</h2>
          <div class="space-y-2">
            @for (inv of invitacionesPendientes(); track inv.id) {
              <div class="af-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
                <div class="space-y-0.5">
                  <p class="text-sm font-bold text-[#1B1113]">
                    {{ inv.profesionales?.nombre ?? 'Profesional' }}
                  </p>
                  <p class="font-mono text-xs text-[#524245]">{{ inv.email }}</p>
                  <p class="font-mono text-[11px] text-[#6E5B5F]">
                    Expira: {{ formatFechaHoraLocal(inv.expira_en) }}
                  </p>
                </div>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    (click)="copyInviteLink(inv.token)"
                    class="af-btn-secondary h-8 rounded-lg px-3 text-xs font-semibold"
                  >
                    Copiar enlace
                  </button>
                  <button
                    type="button"
                    [disabled]="!auth.negocioOperativo()"
                    (click)="revocarInvitacion(inv.id)"
                    class="af-btn-danger h-8 rounded-lg px-3 text-xs disabled:opacity-50"
                  >
                    Revocar
                  </button>
                </div>
              </div>
            }
          </div>
        </section>
      }

      @if (inviteModalProf()) {
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-40 flex items-center justify-center bg-[#1B1113]/50 p-4"
        >
          <div class="w-full max-w-md rounded-2xl border border-[var(--af-border)] bg-white p-6 shadow-xl">
            <h2 class="text-lg font-bold text-[#1B1113]">
              Invitar a {{ inviteModalProf()!.nombre }}
            </h2>
            <p class="mt-1 text-xs text-[#524245]">
              Generaremos un enlace privado válido por 7 días para que entre con su propia cuenta y vea únicamente su agenda.
            </p>

            @if (createdInviteUrl()) {
              <div class="mt-4 space-y-3">
                <div class="rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] p-3">
                  <p class="text-xs font-semibold text-[#0F6B4B]">Enlace listo para compartir</p>
                  <p class="mt-1 break-all font-mono text-xs text-[#1B1113]">{{ createdInviteUrl() }}</p>
                </div>
                <div class="flex justify-end gap-2">
                  <button
                    type="button"
                    (click)="closeInvite()"
                    class="af-btn-secondary h-9 rounded-lg px-4 text-xs font-semibold"
                  >
                    Cerrar
                  </button>
                  <button
                    type="button"
                    (click)="copyRawUrl(createdInviteUrl())"
                    class="af-btn-primary h-9 rounded-lg px-4 text-xs"
                  >
                    Copiar enlace de invitación
                  </button>
                </div>
              </div>
            } @else {
              <form [formGroup]="inviteForm" (ngSubmit)="enviarInvitacion()" class="mt-4 space-y-4">
                <div class="space-y-1.5">
                  <label for="inv-email" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                    Correo del profesional
                  </label>
                  <input
                    id="inv-email"
                    type="email"
                    formControlName="email"
                    placeholder="barbero@correo.com"
                    class="af-input h-10 w-full rounded-xl px-3 text-sm"
                  />
                </div>
                <div class="flex justify-end gap-2">
                  <button
                    type="button"
                    (click)="closeInvite()"
                    class="af-btn-secondary h-9 rounded-lg px-4 text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    [disabled]="inviteForm.invalid || inviting()"
                    class="af-btn-primary h-9 rounded-lg px-4 text-xs disabled:opacity-50"
                  >
                    {{ inviting() ? 'Generando...' : 'Generar enlace' }}
                  </button>
                </div>
              </form>
            }
          </div>
        </div>
      }

      @if (modalOpen()) {
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-40 flex items-center justify-center bg-[#1B1113]/50 p-4"
        >
          <div class="w-full max-w-md rounded-2xl border border-[var(--af-border)] bg-white p-6 shadow-xl">
            <h2 class="text-lg font-bold text-[#1B1113]">
              {{ editingId() ? 'Editar profesional' : 'Nuevo profesional' }}
            </h2>

            <form [formGroup]="form" (ngSubmit)="save()" class="mt-4 space-y-4">
              <div class="space-y-1.5">
                <label for="prof-nombre" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Nombre</label>
                <input
                  id="prof-nombre"
                  type="text"
                  formControlName="nombre"
                  placeholder="Ej. Andrés Rojas"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label for="prof-bio" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Bio / especialidad (opcional)</label>
                <textarea
                  id="prof-bio"
                  rows="2"
                  formControlName="bio"
                  placeholder="Ej. Especialista en fades y barba"
                  class="af-input w-full rounded-xl p-3 text-sm"
                ></textarea>
              </div>

              <label class="flex cursor-pointer items-center gap-2 text-sm text-[#1B1113]">
                <input type="checkbox" formControlName="activo" class="h-4 w-4 rounded" />
                Disponible para recibir reservas
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="modalOpen.set(false)"
                  class="af-btn-secondary h-10 rounded-xl px-4 text-sm font-semibold"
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
  readonly invitaciones = signal<InvitacionMiembro[]>([]);
  private readonly asignaciones = signal<Record<string, string[]>>({});

  readonly inviteModalProf = signal<Profesional | null>(null);
  readonly inviting = signal(false);
  readonly createdInviteUrl = signal('');

  readonly invitacionesPendientes = computed(() =>
    this.invitaciones().filter((i) => i.estado === 'pendiente'),
  );

  readonly activosCount = computed(() =>
    this.loading()
      ? this.auth.uso().profesionalesActivos
      : this.profesionales().filter((p) => p.activo).length,
  );
  readonly maxProfesionales = computed(() => this.auth.uso().maxProfesionales);
  readonly limiteAlcanzado = computed(() => {
    const limite = this.maxProfesionales();
    return limite !== null && this.activosCount() >= limite;
  });
  readonly porcentajeCupo = computed(() => {
    const limite = this.maxProfesionales();
    if (!limite || limite <= 0) return 0;
    return Math.min(100, Math.round((this.activosCount() / limite) * 100));
  });

  readonly formatDuracion = formatDuracion;
  readonly formatFechaHoraLocal = formatFechaHoraLocal;

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    bio: ['', [Validators.maxLength(300)]],
    activo: [true],
  });

  readonly inviteForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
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
      const [profs, servs, invs] = await Promise.all([
        this.api.listarProfesionales(neg.id),
        this.api.listarServicios(neg.id),
        this.api.listarInvitaciones(neg.id).catch(() => [] as InvitacionMiembro[]),
      ]);
      this.profesionales.set(profs);
      this.servicios.set(servs);
      this.invitaciones.set(invs);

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
      await Promise.all([this.load(), this.auth.loadMe()]);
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
      await Promise.all([this.load(), this.auth.loadMe()]);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err, 'No se pudo eliminar (puede tener citas asociadas).'));
    }
  }

  openInvite(p: Profesional): void {
    this.inviteModalProf.set(p);
    this.createdInviteUrl.set('');
    this.inviteForm.reset({ email: '' });
  }

  closeInvite(): void {
    this.inviteModalProf.set(null);
    this.createdInviteUrl.set('');
  }

  async enviarInvitacion(): Promise<void> {
    const neg = this.auth.negocio();
    const prof = this.inviteModalProf();
    if (!neg || !prof || this.inviteForm.invalid) return;
    this.inviting.set(true);
    try {
      const res = await this.api.crearInvitacion({
        negocioId: neg.id,
        profesionalId: prof.id,
        email: this.inviteForm.getRawValue().email.trim(),
      });
      this.createdInviteUrl.set(`${window.location.origin}/invitacion/${res.token}`);
      this.toast.success('Invitación creada');
      this.invitaciones.set(await this.api.listarInvitaciones(neg.id));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.inviting.set(false);
    }
  }

  async copyInviteLink(token: string): Promise<void> {
    await this.copyRawUrl(`${window.location.origin}/invitacion/${token}`);
  }

  async copyRawUrl(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Enlace copiado al portapapeles');
    } catch {
      this.toast.show(url, 'info');
    }
  }

  async revocarInvitacion(id: string): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg || !confirm('¿Revocar esta invitación?')) return;
    try {
      await this.api.revocarInvitacion(id);
      this.toast.success('Invitación revocada');
      this.invitaciones.set(await this.api.listarInvitaciones(neg.id));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    }
  }
}
