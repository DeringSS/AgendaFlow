import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { Bloqueo, IntervaloHorarioInput, Profesional } from '../../core/models/api.models';
import { formatFechaHoraLocal, getApiErrorMessage } from '../../shared/utils/format.util';

interface TurnoDraft {
  inicio: string;
  fin: string;
}

interface DiaDraft {
  dia: number;
  label: string;
  activo: boolean;
  turnos: TurnoDraft[];
}

const DIAS_ORDEN: Array<{ dia: number; label: string }> = [
  { dia: 1, label: 'Lunes' },
  { dia: 2, label: 'Martes' },
  { dia: 3, label: 'Miércoles' },
  { dia: 4, label: 'Jueves' },
  { dia: 5, label: 'Viernes' },
  { dia: 6, label: 'Sábado' },
  { dia: 0, label: 'Domingo' },
];

@Component({
  selector: 'app-horarios-page',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="font-display text-2xl font-bold text-white">Horarios y bloqueos</h1>
        <p class="text-sm text-slate-400">
          Configurá los turnos de trabajo (varios turnos por día modelan almuerzos o descansos) y cierres puntuales.
        </p>
      </div>

      <!-- Tabs -->
      <div class="inline-flex rounded-xl border border-white/10 bg-[#0D1220]/80 p-1 backdrop-blur">
        <button
          type="button"
          (click)="tab.set('semanal')"
          class="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          [class]="tab() === 'semanal' ? 'bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-400/30' : 'text-slate-400 hover:text-white'"
        >
          Horario semanal
        </button>
        <button
          type="button"
          (click)="tab.set('bloqueos')"
          class="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          [class]="tab() === 'bloqueos' ? 'bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-400/30' : 'text-slate-400 hover:text-white'"
        >
          Bloqueos puntuales
        </button>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-400">Cargando horarios...</div>
      } @else if (tab() === 'semanal') {
        @if (profesionales().length === 0) {
          <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-12 text-center">
            <p class="font-display font-semibold text-white">No hay profesionales registrados</p>
            <p class="mt-1 text-sm text-slate-400">Agregá un profesional antes de configurar su horario.</p>
          </div>
        } @else {
          <div class="space-y-4">
            <div class="af-glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
              <div class="flex items-center gap-3">
                <label class="text-sm font-medium text-slate-300">Profesional:</label>
                <select
                  [ngModel]="selectedProfesionalId()"
                  (ngModelChange)="onSelectProfesional($event)"
                  class="af-input h-10 rounded-xl px-3 text-sm"
                >
                  @for (p of profesionales(); track p.id) {
                    <option [value]="p.id">{{ p.nombre }}</option>
                  }
                </select>
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="copiarLunesALunSab()"
                  class="af-btn-secondary h-9 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
                >
                  Copiar lunes a lun–sáb
                </button>
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo() || savingHorarios()"
                  (click)="guardarHorarios()"
                  class="af-btn-primary h-9 rounded-lg px-4 text-xs"
                >
                  {{ savingHorarios() ? 'Guardando...' : 'Guardar horario' }}
                </button>
              </div>
            </div>

            <div class="space-y-2.5">
              @for (d of dias(); track d.dia) {
                <div class="af-glass rounded-2xl p-4">
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <label class="flex min-w-32 cursor-pointer items-center gap-2.5 pt-1 text-sm font-semibold text-white">
                      <input
                        type="checkbox"
                        [disabled]="!auth.negocioOperativo()"
                        [(ngModel)]="d.activo"
                        (ngModelChange)="onToggleDia(d, $event)"
                        class="h-4 w-4 rounded"
                      />
                      <span>{{ d.label }}</span>
                    </label>

                    @if (!d.activo) {
                      <p class="pt-1 text-sm text-slate-500">Cerrado</p>
                    } @else {
                      <div class="flex-1 space-y-2">
                        @for (t of d.turnos; track $index) {
                          <div class="flex flex-wrap items-center gap-2">
                            <input
                              type="time"
                              [disabled]="!auth.negocioOperativo()"
                              [(ngModel)]="t.inicio"
                              class="af-input h-9 rounded-lg px-2.5 font-mono text-sm"
                            />
                            <span class="text-xs text-slate-500">a</span>
                            <input
                              type="time"
                              [disabled]="!auth.negocioOperativo()"
                              [(ngModel)]="t.fin"
                              class="af-input h-9 rounded-lg px-2.5 font-mono text-sm"
                            />
                            <button
                              type="button"
                              [disabled]="!auth.negocioOperativo()"
                              (click)="removeTurno(d, $index)"
                              class="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              Quitar
                            </button>
                          </div>
                        }
                        <button
                          type="button"
                          [disabled]="!auth.negocioOperativo()"
                          (click)="addTurno(d)"
                          class="text-xs font-semibold text-cyan-300 hover:text-cyan-200 hover:underline disabled:opacity-50"
                        >
                          + Agregar turno (ej. después del almuerzo)
                        </button>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }
      } @else {
        <!-- Bloqueos -->
        <div class="space-y-5">
          <form (ngSubmit)="crearBloqueo()" class="af-glass space-y-4 rounded-2xl p-5">
            <h2 class="font-display text-base font-semibold text-white">Nuevo bloqueo</h2>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Alcance</label>
                <select
                  name="bloqueoProf"
                  [(ngModel)]="bloqueoProfesionalId"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                >
                  <option value="">Todo el negocio</option>
                  @for (p of profesionales(); track p.id) {
                    <option [value]="p.id">{{ p.nombre }}</option>
                  }
                </select>
              </div>
              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Motivo (opcional)</label>
                <input
                  type="text"
                  name="bloqueoMotivo"
                  [(ngModel)]="bloqueoMotivo"
                  placeholder="Ej. Feriado, cita médica, vacaciones"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>
              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Desde</label>
                <input
                  type="datetime-local"
                  name="bloqueoInicio"
                  required
                  [(ngModel)]="bloqueoInicio"
                  class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                />
              </div>
              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Hasta</label>
                <input
                  type="datetime-local"
                  name="bloqueoFin"
                  required
                  [(ngModel)]="bloqueoFin"
                  class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                />
              </div>
            </div>
            <div class="flex justify-end">
              <button
                type="submit"
                [disabled]="!auth.negocioOperativo() || creatingBloqueo()"
                class="af-btn-primary h-10 rounded-xl px-4 text-sm"
              >
                {{ creatingBloqueo() ? 'Guardando...' : 'Agregar bloqueo' }}
              </button>
            </div>
          </form>

          @if (bloqueos().length === 0) {
            <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-10 text-center text-sm text-slate-400">
              No hay bloqueos programados.
            </div>
          } @else {
            <div class="space-y-2.5">
              @for (b of bloqueos(); track b.id) {
                <div class="af-glass flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
                  <div class="space-y-0.5">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="rounded-full bg-amber-400/10 px-2.5 py-0.5 text-xs font-medium text-amber-300 ring-1 ring-inset ring-amber-400/30">
                        {{ nombreProfesional(b.profesional_id) }}
                      </span>
                      @if (b.motivo) {
                        <span class="text-sm font-semibold text-white">{{ b.motivo }}</span>
                      }
                    </div>
                    <p class="font-mono text-xs text-slate-400">
                      {{ formatFechaHoraLocal(b.inicio_ts, auth.negocio()?.zona_horaria) }} →
                      {{ formatFechaHoraLocal(b.fin_ts, auth.negocio()?.zona_horaria) }}
                    </p>
                  </div>
                  <button
                    type="button"
                    [disabled]="!auth.negocioOperativo()"
                    (click)="eliminarBloqueo(b.id)"
                    class="h-8 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    Eliminar
                  </button>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class HorariosPage implements OnInit {
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly tab = signal<'semanal' | 'bloqueos'>('semanal');
  readonly loading = signal(true);
  readonly savingHorarios = signal(false);
  readonly creatingBloqueo = signal(false);

  readonly profesionales = signal<Profesional[]>([]);
  readonly selectedProfesionalId = signal('');
  readonly dias = signal<DiaDraft[]>(this.emptyDias());
  readonly bloqueos = signal<Bloqueo[]>([]);

  bloqueoProfesionalId = '';
  bloqueoInicio = '';
  bloqueoFin = '';
  bloqueoMotivo = '';

  readonly formatFechaHoraLocal = formatFechaHoraLocal;

  private emptyDias(): DiaDraft[] {
    return DIAS_ORDEN.map((d) => ({ dia: d.dia, label: d.label, activo: false, turnos: [] }));
  }

  async ngOnInit(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) {
      this.loading.set(false);
      return;
    }
    try {
      const [profs, bloqs] = await Promise.all([
        this.api.listarProfesionales(neg.id),
        this.api.listarBloqueos(neg.id),
      ]);
      this.profesionales.set(profs);
      this.bloqueos.set(bloqs);

      const first = profs.find((p) => p.activo) ?? profs[0];
      if (first) {
        this.selectedProfesionalId.set(first.id);
        await this.loadHorariosFor(first.id);
      }
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  async onSelectProfesional(profesionalId: string): Promise<void> {
    this.selectedProfesionalId.set(profesionalId);
    await this.loadHorariosFor(profesionalId);
  }

  private async loadHorariosFor(profesionalId: string): Promise<void> {
    try {
      const rows = await this.api.listarHorarios(profesionalId);
      const draft = this.emptyDias();
      for (const row of rows) {
        const day = draft.find((d) => d.dia === row.dia_semana);
        if (day) {
          day.activo = true;
          day.turnos.push({
            inicio: row.hora_inicio.slice(0, 5),
            fin: row.hora_fin.slice(0, 5),
          });
        }
      }
      this.dias.set(draft);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    }
  }

  onToggleDia(day: DiaDraft, checked: boolean): void {
    day.activo = checked;
    if (checked && day.turnos.length === 0) {
      day.turnos.push({ inicio: '09:00', fin: '12:00' }, { inicio: '13:00', fin: '18:00' });
    }
  }

  addTurno(day: DiaDraft): void {
    day.turnos.push({ inicio: '13:00', fin: '18:00' });
  }

  removeTurno(day: DiaDraft, idx: number): void {
    day.turnos.splice(idx, 1);
    if (day.turnos.length === 0) day.activo = false;
  }

  copiarLunesALunSab(): void {
    const lunes = this.dias().find((d) => d.dia === 1);
    if (!lunes) return;
    this.dias.update((list) =>
      list.map((d) =>
        d.dia >= 2 && d.dia <= 6
          ? {
              ...d,
              activo: lunes.activo,
              turnos: lunes.turnos.map((t) => ({ ...t })),
            }
          : d,
      ),
    );
    this.toast.show('Horario del lunes copiado de martes a sábado', 'info');
  }

  async guardarHorarios(): Promise<void> {
    const profId = this.selectedProfesionalId();
    if (!profId) return;

    const intervalos: IntervaloHorarioInput[] = [];
    for (const d of this.dias()) {
      if (!d.activo) continue;
      for (const t of d.turnos) {
        if (!t.inicio || !t.fin) {
          this.toast.error(`Completá las horas de ${d.label}.`);
          return;
        }
        if (t.fin <= t.inicio) {
          this.toast.error(`En ${d.label}, la hora de fin debe ser mayor a la de inicio.`);
          return;
        }
        intervalos.push({
          dia_semana: d.dia,
          hora_inicio: t.inicio,
          hora_fin: t.fin,
        });
      }
    }

    this.savingHorarios.set(true);
    try {
      await this.api.guardarHorarios(profId, intervalos);
      this.toast.success('Horario semanal guardado');
      await this.loadHorariosFor(profId);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.savingHorarios.set(false);
    }
  }

  nombreProfesional(profesionalId: string | null): string {
    if (!profesionalId) return 'Todo el negocio';
    return this.profesionales().find((p) => p.id === profesionalId)?.nombre ?? 'Profesional';
  }

  async crearBloqueo(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) return;
    if (!this.bloqueoInicio || !this.bloqueoFin) {
      this.toast.error('Indicá fecha y hora de inicio y fin.');
      return;
    }
    const inicioDate = new Date(this.bloqueoInicio);
    const finDate = new Date(this.bloqueoFin);
    if (finDate <= inicioDate) {
      this.toast.error('La fecha de fin debe ser posterior a la de inicio.');
      return;
    }

    this.creatingBloqueo.set(true);
    try {
      await this.api.crearBloqueo({
        negocioId: neg.id,
        profesionalId: this.bloqueoProfesionalId || undefined,
        inicioTs: inicioDate.toISOString(),
        finTs: finDate.toISOString(),
        motivo: this.bloqueoMotivo.trim() || undefined,
      });
      this.toast.success('Bloqueo agregado');
      this.bloqueoInicio = '';
      this.bloqueoFin = '';
      this.bloqueoMotivo = '';
      this.bloqueos.set(await this.api.listarBloqueos(neg.id));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.creatingBloqueo.set(false);
    }
  }

  async eliminarBloqueo(id: string): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg || !confirm('¿Eliminar este bloqueo de horario?')) return;
    try {
      await this.api.eliminarBloqueo(id);
      this.toast.success('Bloqueo eliminado');
      this.bloqueos.set(await this.api.listarBloqueos(neg.id));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    }
  }
}
