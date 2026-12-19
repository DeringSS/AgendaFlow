import { createBrowserRouter, Navigate } from 'react-router-dom';
import { LandingLayout } from '@/layouts/LandingLayout';
import { PortalLayout } from '@/layouts/PortalLayout';
import { PanelLayout } from '@/layouts/PanelLayout';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { RequireAuth } from '@/app/guards/RequireAuth';
import { RequireNegocio } from '@/app/guards/RequireNegocio';
import { RequireSuperAdmin } from '@/app/guards/RequireSuperAdmin';
import { LandingPage } from '@/features/landing/pages/LandingPage';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegistroPage } from '@/features/auth/pages/RegistroPage';
import { DemoPage } from '@/features/auth/pages/DemoPage';
import { PortalNegocioPage } from '@/features/portal/pages/PortalNegocioPage';
import { PanelHoyPage } from '@/features/agenda/pages/PanelHoyPage';
import { PlaceholderPage } from '@/shared/components/PlaceholderPage';

export const router = createBrowserRouter([
  {
    element: <LandingLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/registro', element: <RegistroPage /> },
      { path: '/demo', element: <DemoPage /> },
    ],
  },
  {
    element: <PortalLayout />,
    children: [
      { path: '/b/:slug', element: <PortalNegocioPage /> },
      {
        path: '/b/:slug/reservar',
        element: (
          <PlaceholderPage
            title="Reservar cita"
            description="Wizard de 4 pasos conectado a obtener_dias_disponibles, obtener_horas_disponibles y crear_cita_publica."
          />
        ),
      },
      {
        path: '/b/:slug/confirmada/:token',
        element: (
          <PlaceholderPage
            title="Cita confirmada"
            description="Resumen de la reserva con enlace para calendario y cancelación por token."
          />
        ),
      },
      {
        path: '/cita/:token',
        element: (
          <PlaceholderPage
            title="Mi cita"
            description="Consulta y cancelación de cita usando obtener_cita_por_token y cancelar_cita_por_token."
          />
        ),
      },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/onboarding',
        element: (
          <div className="mx-auto max-w-xl px-4 py-12">
            <PlaceholderPage
              title="Configurá tu negocio"
              description="Wizard inicial conectado a verificar_slug y registrar_negocio."
            />
          </div>
        ),
      },
      {
        element: <RequireNegocio />,
        children: [
          {
            path: '/panel',
            element: <PanelLayout />,
            children: [
              { index: true, element: <PanelHoyPage /> },
              {
                path: 'agenda',
                element: (
                  <PlaceholderPage
                    title="Agenda"
                    description="Vista diaria/semanal por profesional con Supabase Realtime."
                  />
                ),
              },
              {
                path: 'citas/nueva',
                element: (
                  <PlaceholderPage
                    title="Nueva cita manual"
                    description="Formulario conectado a crear_cita_manual."
                  />
                ),
              },
              {
                path: 'servicios',
                element: (
                  <PlaceholderPage
                    title="Servicios"
                    description="CRUD de servicios con duración fija, buffer y precio."
                  />
                ),
              },
              {
                path: 'profesionales',
                element: (
                  <PlaceholderPage
                    title="Profesionales"
                    description="Gestión de equipo y asignación de servicios (profesional_servicios)."
                  />
                ),
              },
              {
                path: 'horarios',
                element: (
                  <PlaceholderPage
                    title="Horarios y bloqueos"
                    description="Editor semanal conectado a guardar_horario_semanal y gestión de bloqueos."
                  />
                ),
              },
              {
                path: 'clientes',
                element: (
                  <PlaceholderPage
                    title="Clientes"
                    description="Lista de clientes del negocio con historial de citas."
                  />
                ),
              },
              {
                path: 'negocio',
                element: (
                  <PlaceholderPage
                    title="Perfil de mi negocio"
                    description="Marca, logo (Supabase Storage), contacto y reglas de reserva."
                  />
                ),
              },
              {
                path: 'suscripcion',
                element: (
                  <PlaceholderPage
                    title="Mi suscripción"
                    description="Estado del plan actual, vencimiento e instrucciones de pago SINPE."
                  />
                ),
              },
            ],
          },
        ],
      },
    ],
  },
  {
    element: <RequireSuperAdmin />,
    children: [
      {
        path: '/superadmin',
        element: <SuperAdminLayout />,
        children: [
          {
            index: true,
            element: (
              <PlaceholderPage
                title="Panel Super-Admin"
                description="Métricas globales y lista de negocios conectados a sa_metricas y sa_listar_negocios."
              />
            ),
          },
          {
            path: 'negocios/:id',
            element: (
              <PlaceholderPage
                title="Detalle de negocio"
                description="Registro de pagos SINPE y control de estado de suscripción."
              />
            ),
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
