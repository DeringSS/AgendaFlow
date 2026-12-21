import { DestroyRef, Directive, ElementRef, NgZone, OnInit, inject, input } from '@angular/core';

export type ScrollRevealVariant = 'up' | 'down' | 'left' | 'right' | 'scale' | 'fade' | '';

@Directive({
  selector: '[appScrollReveal]',
  standalone: true,
})
export class ScrollRevealDirective implements OnInit {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  readonly appScrollReveal = input<ScrollRevealVariant>('up');
  readonly revealDelay = input<number>(0);
  readonly revealThreshold = input<number>(0.12);

  ngOnInit(): void {
    const node = this.el.nativeElement;
    const rawVariant = this.appScrollReveal();
    const variant = rawVariant || 'up';

    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    node.classList.add('af-reveal', `af-reveal--${variant}`);

    const delay = this.revealDelay();
    if (delay > 0 && !reduceMotion) {
      node.style.transitionDelay = `${delay}ms`;
    }

    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      node.classList.add('af-reveal--visible');
      return;
    }

    this.ngZone.runOutsideAngular(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              node.classList.add('af-reveal--visible');
              observer.disconnect();
              break;
            }
          }
        },
        {
          threshold: this.revealThreshold(),
          rootMargin: '0px 0px -8% 0px',
        },
      );

      observer.observe(node);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
