import { Routes } from '@angular/router';
import { authGuard, negocioGuard, superAdminGuard } from './core/guards/auth.guards';
import { LandingLayoutComponent } from './layouts/landing-layout.component';
import { PortalLayoutComponent } from './layouts/portal-layout.component';
import { PanelLayoutComponent } from './layouts/panel-layout.component';
import { SuperAdminLayoutComponent } from './layouts/superadmin-layout.component';

const loadPlaceholder = () =>
  import('./shared/components/placeholder.page').then((m) => m.PlaceholderPage);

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
        loadComponent: loadPlaceholder,
        data: {
          title: 'Reservar cita',
          description:
            'Wizard de 4 pasos conectado a /api/portal/:slug/dias, /horas y POST /citas.',
        },
      },
      {
        path: ':slug/confirmada/:token',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Cita confirmada',
          description: 'Resumen de la reserva con botón de calendario, WhatsApp y enlace de cancelación.',
        },
      },
    ],
  },
  {
    path: 'cita',
    component: PortalLayoutComponent,
    children: [
      {
        path: ':token',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Mi cita',
          description: 'Consulta y cancelación conectadas a /api/citas/token/:token.',
        },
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
        loadComponent: loadPlaceholder,
        data: {
          title: 'Agenda',
          description: 'Vista diaria/semanal por profesional con actualización en tiempo real.',
        },
      },
      {
        path: 'citas/nueva',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Nueva cita manual',
          description: 'Formulario conectado a POST /api/panel/citas.',
        },
      },
      {
        path: 'servicios',
        loadComponent: () =>
          import('./features/panel/servicios.page').then((m) => m.ServiciosPage),
      },
      {
        path: 'profesionales',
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
        path: 'negocio',
        loadComponent: () => import('./features/panel/negocio.page').then((m) => m.NegocioPage),
      },
      {
        path: 'suscripcion',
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
        loadComponent: loadPlaceholder,
        data: {
          title: 'Panel Super-Admin',
          description: 'Métricas globales y gestión de negocios conectados a /api/superadmin.',
        },
      },
      {
        path: 'negocios/:id',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Detalle de negocio',
          description: 'Registro de pagos SINPE y control de estado de suscripción.',
        },
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
