import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-placeholder-page',
  standalone: true,
  template: `
    <div class="space-y-4">
      <h1 class="text-2xl font-bold text-slate-900">{{ title }}</h1>
      <div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <span class="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-xl">
          🛠️
        </span>
        <h2 class="text-base font-semibold text-slate-900">Próxima iteración</h2>
        <p class="mt-1 max-w-md text-sm text-slate-500">{{ description }}</p>
      </div>
    </div>
  `,
})
export class PlaceholderPage {
  private readonly route = inject(ActivatedRoute);
  readonly title = (this.route.snapshot.data['title'] as string) ?? 'Módulo en construcción';
  readonly description =
    (this.route.snapshot.data['description'] as string) ??
    'Esta vista ya está conectada a su ruta y lista para implementar.';
}
