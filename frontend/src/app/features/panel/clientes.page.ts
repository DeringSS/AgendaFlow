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
          <h1 class="text-2xl font-bold text-[#1B1113]">Clientes</h1>
          <p class="text-sm text-[#524245]">
            Directorio automático de clientes que reservan en tu negocio.
          </p>
        </div>
        <label for="cli-search" class="sr-only">Buscar cliente</label>
        <input
          id="cli-search"
          type="search"
          [value]="search()"
          (input)="onSearch($event)"
          placeholder="Buscar por nombre o WhatsApp..."
          class="af-input h-10 w-full rounded-xl px-3.5 text-sm sm:w-72"
        />
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando clientes...</div>
      } @else if (filteredClientes().length === 0) {
        <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center text-sm text-[#524245]">
          {{ search() ? 'Sin resultados para tu búsqueda.' : 'Aún no hay clientes registrados.' }}
        </div>
      } @else {
        <div class="space-y-2.5">
          @for (c of filteredClientes(); track c.id) {
            <div class="af-card af-card-interactive flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
              <div class="min-w-0 space-y-0.5">
                <p class="font-bold text-[#1B1113]">{{ c.nombre }}</p>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E5B5F]">
                  <span class="font-mono font-medium text-[#8F0417]">{{ c.whatsapp }}</span>
                  @if (c.email) {
                    <span>• {{ c.email }}</span>
                  }
                  <span>
                    • Desde {{ formatFechaCorta(c.created_at, auth.negocio()?.zona_horaria) }}
                  </span>
                </div>
                @if (c.notas) {
                  <p class="flex items-center gap-1.5 pt-1 text-xs text-[#524245]">
                    <app-icon name="note" sizeClass="h-3.5 w-3.5 shrink-0 text-[#8F0417]" />
                    <span>{{ c.notas }}</span>
                  </p>
                }
              </div>

              <div class="flex items-center gap-2">
                <a
                  [href]="waLink(c.whatsapp)"
                  target="_blank"
                  rel="noreferrer"
                  class="inline-flex h-9 items-center rounded-lg border border-[#B6DFD0] bg-[#EAF6F1] px-3 text-xs font-semibold text-[#0F6B4B] transition-colors hover:bg-[#d7efe5]"
                >
                  WhatsApp
                </a>
                <button
                  type="button"
                  [disabled]="!auth.negocioOperativo()"
                  (click)="openEdit(c)"
                  class="af-btn-secondary h-9 rounded-lg px-3 text-xs font-semibold disabled:opacity-50"
                >
                  Editar
                </button>
              </div>
            </div>
          }
        </div>
      }

      @if (editing()) {
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-40 flex items-center justify-center bg-[#1B1113]/50 p-4"
        >
          <div class="w-full max-w-md rounded-2xl border border-[var(--af-border)] bg-white p-6 shadow-xl">
            <h2 class="text-lg font-bold text-[#1B1113]">Editar cliente</h2>
            <p class="font-mono text-xs text-[#8F0417]">{{ editing()!.whatsapp }}</p>

            <form [formGroup]="form" (ngSubmit)="save()" class="mt-4 space-y-4">
              <div class="space-y-1.5">
                <label for="cli-nombre" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Nombre</label>
                <input
                  id="cli-nombre"
                  type="text"
                  formControlName="nombre"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label for="cli-email" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Correo (opcional)</label>
                <input
                  id="cli-email"
                  type="email"
                  formControlName="email"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label for="cli-notas" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Notas internas</label>
                <textarea
                  id="cli-notas"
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
