import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type DsafLogoSize = 'sm' | 'md' | 'lg';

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
          <stop offset="0%" stop-color="#67E8F9" />
          <stop offset="38%" stop-color="#22D3EE" />
          <stop offset="72%" stop-color="#38BDF8" />
          <stop offset="100%" stop-color="#818CF8" />
        </linearGradient>

        <linearGradient
          [attr.id]="gradSlashId"
          x1="14"
          y1="59"
          x2="208"
          y2="51"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stop-color="#6366F1" stop-opacity="0.2" />
          <stop offset="30%" stop-color="#22D3EE" />
          <stop offset="82%" stop-color="#67E8F9" />
          <stop offset="100%" stop-color="#F43F5E" stop-opacity="0.85" />
        </linearGradient>

        <filter
          [attr.id]="glowId"
          x="-12%"
          y="-24%"
          width="124%"
          height="148%"
          color-interpolation-filters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <!-- Custom cyberpunk + street-graffiti D S A F letterforms (evenodd counters) -->
        <path [attr.id]="glyphsId" [attr.d]="glyphPath" fill-rule="evenodd" clip-rule="evenodd" />
      </defs>

      <!-- Layer 1: Chromatic glitch offsets (magenta-rose + electric indigo) -->
      <g transform="translate(-1.6, -1)" fill="#F43F5E" opacity="0.38">
        <use [attr.href]="'#' + glyphsId" fill-rule="evenodd" />
        <polygon [attr.points]="aCrossbarPoints" />
      </g>
      <g transform="translate(2.6, 2.2)" fill="#6366F1" opacity="0.65">
        <use [attr.href]="'#' + glyphsId" fill-rule="evenodd" />
        <polygon [attr.points]="aCrossbarPoints" />
      </g>

      <!-- Layer 2: Main gradient neon glyphs with obsidian stencil cut-lines -->
      <g [attr.filter]="'url(#' + glowId + ')'">
        <use
          [attr.href]="'#' + glyphsId"
          [attr.fill]="'url(#' + gradMainId + ')'"
          fill-rule="evenodd"
        />

        <!-- Slashed graffiti crossbar cutting boldly across A (with obsidian bevel) -->
        <polygon
          [attr.points]="aCrossbarPoints"
          [attr.fill]="'url(#' + gradMainId + ')'"
          stroke="#06080F"
          stroke-width="1.6"
          stroke-linejoin="miter"
        />

        <!-- Stencil / razor cut-lines in obsidian #06080F -->
        <g stroke="#06080F" stroke-linecap="square" stroke-linejoin="miter">
          <!-- D diagonal chisel slice -->
          <path d="M13 31.5L26 28.2" stroke-width="1.8" />
          <path d="M47.5 31L59.5 27.8" stroke-width="1.7" />
          <path d="M47 16L58 10.5" stroke-width="1.6" />
          <!-- S razor slash -->
          <path d="M74 28.5L103 21.5" stroke-width="1.8" />
          <!-- F top wing notch & spine bevel -->
          <path d="M196 9.5L190.5 21" stroke-width="1.8" />
          <path d="M169 36L186 31.5" stroke-width="1.7" />
        </g>

        <!-- Crisp top-edge highlight glint -->
        <path
          d="M21 12.2L51.5 11.4M77.5 12L106.5 11.4M138 11.6L143.5 9.8M178.5 11.6L209.5 10.8"
          stroke="#ECFEFF"
          stroke-width="0.9"
          stroke-linecap="round"
          opacity="0.65"
        />
      </g>

      <!-- Layer 3: Tapered neon graffiti underline slash + cyber-spray sparks -->
      <polygon
        points="16,59.5 118,52.8 206,50.8 197,55.2 110,56.6 26,61.6 11,62.4"
        [attr.fill]="'url(#' + gradSlashId + ')'"
        [attr.filter]="'url(#' + glowId + ')'"
      />
      <polygon points="146,58.6 184,56.9 180,59.2 142,60.3" fill="#6366F1" opacity="0.7" />

      <!-- Floating cyber-spray sparks -->
      <polygon points="58,7.5 62.5,5.5 60.5,10 57,9.2" fill="#67E8F9" opacity="0.92" />
      <polygon points="149,6 154,3.8 151.6,9 147.8,7.8" fill="#F43F5E" opacity="0.85" />
      <circle cx="211.5" cy="23.5" r="1.7" fill="#22D3EE" opacity="0.9" />
      <polygon points="207.5,56.5 213.5,54.8 210.5,59" fill="#818CF8" opacity="0.85" />
    </svg>
  `,
})
export class DsafLogoComponent {
  private static nextId = 0;

  readonly size = input<DsafLogoSize>('md');

  readonly uid = `dsaf-logo-${++DsafLogoComponent.nextId}`;
  readonly gradMainId = `${this.uid}-grad`;
  readonly gradSlashId = `${this.uid}-slash`;
  readonly glowId = `${this.uid}-glow`;
  readonly glyphsId = `${this.uid}-glyphs`;

  /**
   * Combined compound SVG path for D S A F in a kinetic forward-slanted
   * cyberpunk + street-graffiti style. Even-odd fill rule carves out the
   * angular inner counters of D and A.
   */
  readonly glyphPath = [
    // D: razor top-left crown spike, chamfered right shield, sharp bottom spur, beveled counter
    'M16,13 L12,10 L51,10.5 L61,18.5 L55.5,38.5 L42.5,47.5 L9.5,48.5 L12.5,43.5 L15,41 L19.5,16 Z',
    'M29,19 L46,19.2 L49.2,23.5 L46.2,35.5 L39.5,39.5 L24.5,39.5 Z',

    // S: jagged cyberpunk lightning-tag S with aggressive top blade and sweeping lower hook
    'M73.5,11 L108.5,10.5 L105.5,19.5 L82.5,19.5 L80.5,24.8 L104.5,25.5 L107.5,31.5 L102,43.5 L94,48 L63,48.5 L66.5,39.5 L91,39.2 L93.2,33.8 L70,33 L66.8,26.8 Z',

    // A: slanted twin-peak apex, sharp splayed legs, angular counter
    'M136.5,10 L144.5,8 L153.5,10.5 L162.5,48 L151,48.2 L147.8,37.8 L128.5,38.6 L124.2,48.2 L112.5,48.5 L130,13.5 Z',
    'M142.2,19.8 L134.8,30.2 L146.2,29.8 Z',

    // F: tall slanted blade spine, wide sweeping cyber wing bar, sharp notched mid-bar
    'M176.5,11 L212.5,9.5 L210,19.2 L185.5,19.8 L183.5,26.5 L204.5,25.8 L201.5,34.5 L181.2,35.2 L177.2,48.2 L166.5,48.8 L170,43.5 L176.5,11 Z',
  ].join(' ');

  /** Separate slanted razor crossbar slashing cleanly across A without evenodd cancellation. */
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
