import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div
      role="status"
      aria-live="polite"
      class="pointer-events-none fixed right-4 top-4 z-50 flex w-[calc(100%-2rem)] max-w-xs flex-col gap-2"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <button
          type="button"
          (click)="toastService.dismiss(toast.id)"
          class="pointer-events-auto rounded-xl border px-4 py-3 text-left text-sm font-medium shadow-[0_8px_24px_-8px_rgba(27,17,19,0.2)] transition-transform duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D3A]"
          [class]="
            toast.tone === 'success'
              ? 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B]'
              : toast.tone === 'error'
                ? 'border-[#FFA3AE] bg-[#FFE8EB] text-[#8F0417]'
                : 'border-[#E6DBDA] bg-white text-[#1B1113]'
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
