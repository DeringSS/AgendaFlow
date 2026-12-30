import { Routes } from '@angular/router';
import { adminOnlyGuard, authGuard, negocioGuard, superAdminGuard } from './core/guards/auth.guards';
import { LandingLayoutComponent } from './layouts/landing-layout.component';
import { PortalLayoutComponent } from './layouts/portal-layout.component';
import { PanelLayoutComponent } from './layouts/panel-layout.component';
import { SuperAdminLayoutComponent } from './layouts/superadmin-layout.component';

export const routes: Routes = [
  {
    path: '',
    component: LandingLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () => import('./features/landing/landing.page').then((m) => m.LandingPage),
      },
      {
        path: 'login',
        loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
      },
      {
        path: 'registro',
        loadComponent: () => import('./features/auth/registro.page').then((m) => m.RegistroPage),
      },
      {
        path: 'demo',
        loadComponent: () => import('./features/auth/demo.page').then((m) => m.DemoPage),
      },
      {
        path: 'invitacion/:token',
        loadComponent: () =>
          import('./features/auth/invitacion.page').then((m) => m.InvitacionPage),
      },
    ],
  },
  {
    path: 'b',
    component: PortalLayoutComponent,
    children: [
      {
        path: ':slug',
        loadComponent: () =>
          import('./features/portal/portal-negocio.page').then((m) => m.PortalNegocioPage),
      },
      {
        path: ':slug/reservar',
        loadComponent: () =>
          import('./features/reservas/reservar.page').then((m) => m.ReservarPage),
      },
      {
        path: ':slug/confirmada/:token',
        loadComponent: () =>
          import('./features/reservas/confirmada.page').then((m) => m.ConfirmadaPage),
      },
    ],
  },
  {
    path: 'cita',
    component: PortalLayoutComponent,
    children: [
      {
        path: ':token',
        loadComponent: () =>
          import('./features/cita-token/cita-token.page').then((m) => m.CitaTokenPage),
      },
    ],
  },
  {
    path: 'onboarding',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/onboarding/onboarding.page').then((m) => m.OnboardingPage),
  },
  {
    path: 'panel',
    canActivate: [negocioGuard],
    component: PanelLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () => import('./features/panel/panel-hoy.page').then((m) => m.PanelHoyPage),
      },
      {
        path: 'agenda',
        loadComponent: () =>
          import('./features/panel/panel-agenda.page').then((m) => m.PanelAgendaPage),
      },
      {
        path: 'citas/nueva',
        loadComponent: () =>
          import('./features/panel/nueva-cita.page').then((m) => m.NuevaCitaPage),
      },
      {
        path: 'servicios',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./features/panel/servicios.page').then((m) => m.ServiciosPage),
      },
      {
        path: 'profesionales',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./features/panel/profesionales.page').then((m) => m.ProfesionalesPage),
      },
      {
        path: 'horarios',
        loadComponent: () =>
          import('./features/panel/horarios.page').then((m) => m.HorariosPage),
      },
      {
        path: 'clientes',
        loadComponent: () =>
          import('./features/panel/clientes.page').then((m) => m.ClientesPage),
      },
      {
        path: 'automatizaciones',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./features/panel/automatizaciones.page').then((m) => m.AutomatizacionesPage),
      },
      {
        path: 'reportes',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./features/panel/reportes.page').then((m) => m.ReportesPage),
      },
      {
        path: 'negocio',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./features/panel/negocio.page').then((m) => m.NegocioPage),
      },
      {
        path: 'suscripcion',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./features/panel/suscripcion.page').then((m) => m.SuscripcionPage),
      },
    ],
  },
  {
    path: 'superadmin',
    canActivate: [superAdminGuard],
    component: SuperAdminLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/superadmin/superadmin-dashboard.page').then(
            (m) => m.SuperAdminDashboardPage,
          ),
      },
      {
        path: 'negocios/:id',
        loadComponent: () =>
          import('./features/superadmin/superadmin-negocio-detalle.page').then(
            (m) => m.SuperAdminNegocioDetallePage,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
