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
          class="pointer-events-auto rounded-xl border px-4 py-3 text-left text-sm font-medium shadow-2xl backdrop-blur-xl transition hover:brightness-110"
          [class]="
            toast.tone === 'success'
              ? 'border-emerald-400/35 bg-[#081C19]/90 text-emerald-200 shadow-emerald-950/50'
              : toast.tone === 'error'
                ? 'border-rose-400/35 bg-[#1F0A14]/90 text-rose-200 shadow-rose-950/50'
                : 'border-cyan-400/30 bg-[#0D1220]/90 text-slate-100 shadow-cyan-950/40'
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
