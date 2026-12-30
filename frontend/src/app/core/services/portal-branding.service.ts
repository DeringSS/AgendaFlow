import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PortalBrandingService {
  readonly hideBranding = signal(false);
}
