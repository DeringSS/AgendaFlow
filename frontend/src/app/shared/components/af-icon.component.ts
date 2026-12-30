import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type AfIconName =
  | 'home'
  | 'calendar'
  | 'scissors'
  | 'user'
  | 'clock'
  | 'users'
  | 'settings'
  | 'card'
  | 'phone'
  | 'bank'
  | 'lock'
  | 'note'
  | 'map-pin'
  | 'download'
  | 'chat'
  | 'sparkles'
  | 'check'
  | 'chart'
  | 'star'
  | 'bell'
  | 'mail';

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 items-center justify-center',
  },
  template: `
    <svg
      [attr.class]="sizeClass()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      @switch (name()) {
        @case ('home') {
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 001 1h4.5v-6h3v6H18a1 1 0 001-1V9.5" />
        }
        @case ('calendar') {
          <rect x="3" y="5" width="18" height="16" rx="2.5" />
          <path d="M16 3v4M8 3v4M3 10h18" />
          <path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" />
        }
        @case ('scissors') {
          <circle cx="6" cy="6" r="2.75" />
          <circle cx="6" cy="18" r="2.75" />
          <path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12" />
        }
        @case ('user') {
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20a7.5 7.5 0 0115 0" />
        }
        @case ('clock') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        }
        @case ('users') {
          <circle cx="9" cy="8.5" r="3.5" />
          <path d="M2.5 19.5a6.5 6.5 0 0113 0" />
          <path d="M16 5.5a3 3 0 010 5.8M18 14a5.5 5.5 0 013.5 5.5" />
        }
        @case ('settings') {
          <circle cx="12" cy="12" r="3" />
          <path
            d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.01a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.01a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"
          />
        }
        @case ('card') {
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M2.5 10h19M6.5 15h4" />
        }
        @case ('phone') {
          <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
          <path d="M11 18h2" />
        }
        @case ('bank') {
          <path d="M3 9.5L12 4l9 5.5" />
          <path d="M5 10v7.5M9.5 10v7.5M14.5 10v7.5M19 10v7.5M3 20.5h18" />
        }
        @case ('lock') {
          <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
          <path d="M8 10.5V7.5a4 4 0 018 0v3" />
          <path d="M12 14.5v2" />
        }
        @case ('note') {
          <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
          <path d="M14 3v5h5M9 13h6M9 16.5h4" />
        }
        @case ('map-pin') {
          <path d="M12 21s7-5.7 7-11a7 7 0 10-14 0c0 5.3 7 11 7 11z" />
          <circle cx="12" cy="10" r="2.5" />
        }
        @case ('download') {
          <path d="M12 3.5v12m0 0l-4.5-4.5M12 15.5l4.5-4.5" />
          <path d="M4 19.5h16" />
        }
        @case ('chat') {
          <path d="M20 11.5a7.5 7.5 0 01-10.9 6.7L4 20l1.4-4.7A7.5 7.5 0 1120 11.5z" />
          <path d="M9 11.5h.01M12 11.5h.01M15 11.5h.01" />
        }
        @case ('sparkles') {
          <path d="M12 3l1.6 4.8L18.5 9.5l-4.9 1.7L12 16l-1.6-4.8L5.5 9.5l4.9-1.7L12 3z" />
          <path d="M19 16.5l.7 2 .7-2 2-.7-2-.7-.7-2-.7 2-2 .7 2 .7z" />
        }
        @case ('check') {
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        }
        @case ('chart') {
          <path d="M4 20h16" />
          <path d="M7 16v-5M12 16V6M17 16v-8" />
        }
        @case ('star') {
          <path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6-5.4-2.8-5.4 2.8 1-6-4.4-4.3 6.1-.9L12 3.2z" />
        }
        @case ('bell') {
          <path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 01-3.46 0" />
        }
        @case ('mail') {
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        }
      }
    </svg>
  `,
})
export class AfIconComponent {
  readonly name = input.required<AfIconName>();
  readonly sizeClass = input<string>('h-4 w-4');
}
