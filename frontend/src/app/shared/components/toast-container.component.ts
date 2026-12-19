import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div class="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-xs flex-col gap-2">
      @for (toast of toastService.toasts(); track toast.id) {
        <button
          type="button"
          (click)="toastService.dismiss(toast.id)"
          class="pointer-events-auto rounded-xl border px-4 py-3 text-left text-sm font-medium shadow-lg transition"
          [class]="
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : toast.tone === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : 'border-slate-200 bg-white text-slate-900'
          "
        >
          {{ toast.text }}
        </button>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
