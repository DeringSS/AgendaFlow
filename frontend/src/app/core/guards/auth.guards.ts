import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureInitialized();
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};

export const negocioGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureInitialized();
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  if (!auth.negocio()) {
    return router.createUrlTree([auth.isSuperAdmin() ? '/superadmin' : '/onboarding']);
  }
  return true;
};

export const adminOnlyGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureInitialized();
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  return auth.esAdmin() ? true : router.createUrlTree(['/panel']);
};

export const superAdminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureInitialized();
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  return auth.isSuperAdmin() ? true : router.createUrlTree(['/panel']);
};
