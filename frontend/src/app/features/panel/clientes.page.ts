import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { Cliente } from '../../core/models/api.models';
import { formatFechaCorta, getApiErrorMessage } from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

@Component({
  selector: 'app-clientes-page',
  standalone: true,
  imports: [ReactiveFormsModule, AfIconComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold text-white">Clientes</h1>
          <p class="text-sm text-slate-400">
            Directorio automático de clientes que reservan en tu negocio.
          </p>
        </div>
        <input
          type="search"
          [value]="search()"
          (input)="onSearch($event)"
          placeholder="Buscar por nombre o WhatsApp..."
          class="af-input h-10 w-full rounded-xl px-3.5 text-sm sm:w-72"
        />
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-400">Cargando clientes...</div>
      } @else if (filteredClientes().length === 0) {
        <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-12 text-center text-sm text-slate-400">
          {{ search() ? 'Sin resultados para tu búsqueda.' : 'Aún no hay clientes registrados.' }}
        </div>
      } @else {
        <div class="space-y-2.5">
          @for (c of filteredClientes(); track c.id) {
            <div class="af-glass af-glass-hover flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
              <div class="min-w-0 space-y-0.5">
                <p class="font-display font-semibold text-white">{{ c.nombre }}</p>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                  <span class="font-mono text-cyan-300/90">{{ c.whatsapp }}</span>
                  @if (c.email) {
                    <span>• {{ c.email }}</span>
                  }
                  <span class="text-slate-500">
                    • Desde {{ formatFechaCorta(c.created_at, auth.negocio()?.zona_horaria) }}
                  </span>
                </div>
                @if (c.notas) {
                  <p class="flex items-center gap-1.5 pt-1 text-xs text-slate-400">
                    <app-icon name="note" sizeClass="h-3.5 w-3.5 shrink-0 text-cyan-400/80" />
                    <span>{{ c.notas }}</span>
                  </p>
                }
              </div>

              <div class="flex items-center gap-2">
                <a
                  [href]="waLink(c.whatsapp)"
                  target="_blank"
                  rel="noreferrer"
                  class="inline-flex h-9 items-center rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-400/20"
                >
                  WhatsApp
                </a>
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="openEdit(c)"
                  class="af-btn-secondary h-9 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
                >
                  Editar
                </button>
              </div>
            </div>
          }
        </div>
      }

      @if (editing()) {
        <div class="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-2xl border border-white/12 bg-[#0D1220] p-6 shadow-2xl">
            <h2 class="font-display text-lg font-bold text-white">Editar cliente</h2>
            <p class="font-mono text-xs text-cyan-300/90">{{ editing()!.whatsapp }}</p>

            <form [formGroup]="form" (ngSubmit)="save()" class="mt-4 space-y-4">
              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Nombre</label>
                <input
                  type="text"
                  formControlName="nombre"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Correo (opcional)</label>
                <input
                  type="email"
                  formControlName="email"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">Notas internas</label>
                <textarea
                  rows="3"
                  formControlName="notas"
                  placeholder="Ej. Prefiere fade bajo con tijera arriba"
                  class="af-input w-full rounded-xl p-3 text-sm"
                ></textarea>
              </div>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="editing.set(null)"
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
export class ClientesPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly search = signal('');
  readonly clientes = signal<Cliente[]>([]);
  readonly editing = signal<Cliente | null>(null);

  readonly formatFechaCorta = formatFechaCorta;

  readonly filteredClientes = computed(() => {
    const q = this.search().trim().toLowerCase();
    if (!q) return this.clientes();
    return this.clientes().filter(
      (c) => c.nombre.toLowerCase().includes(q) || c.whatsapp.toLowerCase().includes(q),
    );
  });

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    email: ['', [Validators.maxLength(120)]],
    notas: ['', [Validators.maxLength(500)]],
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
      this.clientes.set(await this.api.listarClientes(neg.id));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  onSearch(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.search.set(target.value);
  }

  waLink(whatsapp: string): string {
    return `https://wa.me/${whatsapp.replace(/[^0-9]/g, '')}`;
  }

  openEdit(c: Cliente): void {
    this.editing.set(c);
    this.form.reset({
      nombre: c.nombre,
      email: c.email ?? '',
      notas: c.notas ?? '',
    });
  }

  async save(): Promise<void> {
    const current = this.editing();
    if (!current || this.form.invalid) return;
    const raw = this.form.getRawValue();
    this.saving.set(true);
    try {
      await this.api.actualizarCliente(current.id, {
        nombre: raw.nombre.trim(),
        email: raw.email.trim() || null,
        notas: raw.notas.trim() || null,
      });
      this.toast.success('Cliente actualizado');
      this.editing.set(null);
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
