import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type DsafLogoSize = 'sm' | 'md' | 'lg';
export type DsafLogoVariant = 'light' | 'dark';

@Component({
  selector: 'app-dsaf-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex items-center select-none shrink-0',
  },
  template: `
    <svg
      [attr.class]="sizeClass()"
      viewBox="0 0 220 68"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="DSAF"
    >
      <defs>
        <linearGradient
          [attr.id]="gradMainId"
          x1="10"
          y1="8"
          x2="212"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          @if (variant() === 'dark') {
            <stop offset="0%" stop-color="#FFFFFF" />
            <stop offset="52%" stop-color="#FFE8EB" />
            <stop offset="100%" stop-color="#FFA3AE" />
          } @else {
            <stop offset="0%" stop-color="#5B0A14" />
            <stop offset="50%" stop-color="#8F0417" />
            <stop offset="100%" stop-color="#E11D3A" />
          }
        </linearGradient>

        <linearGradient
          [attr.id]="gradSlashId"
          x1="14"
          y1="59"
          x2="208"
          y2="51"
          gradientUnits="userSpaceOnUse"
        >
          @if (variant() === 'dark') {
            <stop offset="0%" stop-color="#E11D3A" stop-opacity="0.65" />
            <stop offset="45%" stop-color="#FF4757" />
            <stop offset="100%" stop-color="#FFA3AE" />
          } @else {
            <stop offset="0%" stop-color="#5B0A14" />
            <stop offset="50%" stop-color="#8F0417" />
            <stop offset="100%" stop-color="#E11D3A" />
          }
        </linearGradient>

        <!-- Custom D S A F letterforms (evenodd counters) -->
        <path [attr.id]="glyphsId" [attr.d]="glyphPath" fill-rule="evenodd" clip-rule="evenodd" />
      </defs>

      <!-- Layer 1: Subtle Ruby Red offset layers -->
      <g
        transform="translate(-1.5, -1)"
        [attr.fill]="variant() === 'dark' ? '#FF4757' : '#FFA3AE'"
        [attr.opacity]="variant() === 'dark' ? '0.45' : '0.7'"
      >
        <use [attr.href]="'#' + glyphsId" fill-rule="evenodd" />
        <polygon [attr.points]="aCrossbarPoints" />
      </g>
      <g
        transform="translate(2.4, 2)"
        [attr.fill]="variant() === 'dark' ? '#E11D3A' : '#FF4757'"
        [attr.opacity]="variant() === 'dark' ? '0.6' : '0.32'"
      >
        <use [attr.href]="'#' + glyphsId" fill-rule="evenodd" />
        <polygon [attr.points]="aCrossbarPoints" />
      </g>

      <!-- Layer 2: Main Ruby Red glyphs with crisp cutout stencil lines -->
      <g>
        <use
          [attr.href]="'#' + glyphsId"
          [attr.fill]="'url(#' + gradMainId + ')'"
          fill-rule="evenodd"
        />

        <!-- Slashed crossbar cutting across A -->
        <polygon
          [attr.points]="aCrossbarPoints"
          [attr.fill]="'url(#' + gradMainId + ')'"
          [attr.stroke]="cutStroke()"
          stroke-width="1.6"
          stroke-linejoin="miter"
        />

        <!-- Stencil cut-lines matching active background -->
        <g [attr.stroke]="cutStroke()" stroke-linecap="square" stroke-linejoin="miter">
          <path d="M13 31.5L26 28.2" stroke-width="1.8" />
          <path d="M47.5 31L59.5 27.8" stroke-width="1.7" />
          <path d="M47 16L58 10.5" stroke-width="1.6" />
          <path d="M74 28.5L103 21.5" stroke-width="1.8" />
          <path d="M196 9.5L190.5 21" stroke-width="1.8" />
          <path d="M169 36L186 31.5" stroke-width="1.7" />
        </g>

        <!-- Crisp top-edge highlight -->
        <path
          d="M21 12.2L51.5 11.4M77.5 12L106.5 11.4M138 11.6L143.5 9.8M178.5 11.6L209.5 10.8"
          [attr.stroke]="variant() === 'dark' ? '#FFFFFF' : '#FFE8EB'"
          stroke-width="0.9"
          stroke-linecap="round"
          opacity="0.7"
        />
      </g>

      <!-- Layer 3: Tapered underline slash + accents -->
      <polygon
        points="16,59.5 118,52.8 206,50.8 197,55.2 110,56.6 26,61.6 11,62.4"
        [attr.fill]="'url(#' + gradSlashId + ')'"
      />
      <polygon
        points="146,58.6 184,56.9 180,59.2 142,60.3"
        [attr.fill]="variant() === 'dark' ? '#FFA3AE' : '#FF4757'"
        opacity="0.75"
      />

      <!-- Accents -->
      <polygon
        points="58,7.5 62.5,5.5 60.5,10 57,9.2"
        [attr.fill]="variant() === 'dark' ? '#FFA3AE' : '#E11D3A'"
        opacity="0.9"
      />
      <polygon
        points="149,6 154,3.8 151.6,9 147.8,7.8"
        [attr.fill]="variant() === 'dark' ? '#FFE8EB' : '#FF4757'"
        opacity="0.85"
      />
      <circle
        cx="211.5"
        cy="23.5"
        r="1.7"
        [attr.fill]="variant() === 'dark' ? '#FF4757' : '#E11D3A'"
        opacity="0.9"
      />
      <polygon
        points="207.5,56.5 213.5,54.8 210.5,59"
        [attr.fill]="variant() === 'dark' ? '#FFE8EB' : '#8F0417'"
        opacity="0.85"
      />
    </svg>
  `,
})
export class DsafLogoComponent {
  private static nextId = 0;

  readonly size = input<DsafLogoSize>('md');
  readonly variant = input<DsafLogoVariant>('light');

  readonly uid = `dsaf-logo-${++DsafLogoComponent.nextId}`;
  readonly gradMainId = `${this.uid}-grad`;
  readonly gradSlashId = `${this.uid}-slash`;
  readonly glyphsId = `${this.uid}-glyphs`;

  readonly cutStroke = computed(() => (this.variant() === 'dark' ? '#5B0A14' : '#FAF7F6'));

  /**
   * Combined compound SVG path for D S A F. Preserved verbatim; recolored to 06. Ruby Red.
   */
  readonly glyphPath = [
    'M16,13 L12,10 L51,10.5 L61,18.5 L55.5,38.5 L42.5,47.5 L9.5,48.5 L12.5,43.5 L15,41 L19.5,16 Z',
    'M29,19 L46,19.2 L49.2,23.5 L46.2,35.5 L39.5,39.5 L24.5,39.5 Z',
    'M73.5,11 L108.5,10.5 L105.5,19.5 L82.5,19.5 L80.5,24.8 L104.5,25.5 L107.5,31.5 L102,43.5 L94,48 L63,48.5 L66.5,39.5 L91,39.2 L93.2,33.8 L70,33 L66.8,26.8 Z',
    'M136.5,10 L144.5,8 L153.5,10.5 L162.5,48 L151,48.2 L147.8,37.8 L128.5,38.6 L124.2,48.2 L112.5,48.5 L130,13.5 Z',
    'M142.2,19.8 L134.8,30.2 L146.2,29.8 Z',
    'M176.5,11 L212.5,9.5 L210,19.2 L185.5,19.8 L183.5,26.5 L204.5,25.8 L201.5,34.5 L181.2,35.2 L177.2,48.2 L166.5,48.8 L170,43.5 L176.5,11 Z',
  ].join(' ');

  readonly aCrossbarPoints = '118.5,34.2 159.5,27.8 157.8,33.2 116.8,39.2';

  readonly sizeClass = computed(() => {
    switch (this.size()) {
      case 'sm':
        return 'h-7 w-auto block';
      case 'lg':
        return 'h-14 w-auto block';
      default:
        return 'h-9 w-auto block';
    }
  });
}
