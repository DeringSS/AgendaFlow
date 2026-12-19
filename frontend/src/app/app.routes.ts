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
    loadComponent: loadPlaceholder,
    data: {
      title: 'Configurá tu negocio',
      description: 'Wizard conectado a GET /api/onboarding/slug/:slug y POST /api/onboarding/negocio.',
    },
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
        loadComponent: loadPlaceholder,
        data: {
          title: 'Servicios',
          description: 'CRUD conectado a /api/panel/servicios.',
        },
      },
      {
        path: 'profesionales',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Profesionales',
          description: 'Gestión del equipo y servicios asignados (/api/panel/profesionales).',
        },
      },
      {
        path: 'horarios',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Horarios y bloqueos',
          description: 'Editor semanal conectado a /api/panel/horarios y /api/panel/bloqueos.',
        },
      },
      {
        path: 'clientes',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Clientes',
          description: 'Lista e historial conectado a GET /api/panel/clientes.',
        },
      },
      {
        path: 'negocio',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Perfil de mi negocio',
          description: 'Marca, contacto, reglas de reserva y QR descargable.',
        },
      },
      {
        path: 'suscripcion',
        loadComponent: loadPlaceholder,
        data: {
          title: 'Mi suscripción',
          description: 'Plan actual, vencimiento e instrucciones SINPE Móvil.',
        },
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
