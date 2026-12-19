import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  CalendarCheck2,
  CalendarDays,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Home,
  LogOut,
  Scissors,
  Settings,
  Users,
  UserRound,
} from 'lucide-react';
import { useSession } from '@/features/auth/useSession';
import { SuscripcionGate } from '@/app/guards/SuscripcionGate';
import { Button } from '@/shared/components/ui/Button';

const desktopNav = [
  { to: '/panel', label: 'Hoy', icon: Home, end: true },
  { to: '/panel/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/panel/servicios', label: 'Servicios', icon: Scissors },
  { to: '/panel/profesionales', label: 'Profesionales', icon: UserRound },
  { to: '/panel/horarios', label: 'Horarios', icon: Clock },
  { to: '/panel/clientes', label: 'Clientes', icon: Users },
  { to: '/panel/negocio', label: 'Mi negocio', icon: Settings },
  { to: '/panel/suscripcion', label: 'Suscripción', icon: CreditCard },
];

const mobileNav = [
  { to: '/panel', label: 'Hoy', icon: Home, end: true },
  { to: '/panel/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/panel/servicios', label: 'Servicios', icon: Scissors },
  { to: '/panel/horarios', label: 'Horarios', icon: Clock },
  { to: '/panel/negocio', label: 'Negocio', icon: Settings },
];

export function PanelLayout() {
  const { negocio, signOut } = useSession();
  const navigate = useNavigate();

  const handleCopyLink = async () => {
    if (!negocio) return;
    const url = `${window.location.origin}/b/${negocio.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Enlace copiado al portapapeles');
    } catch {
      toast.info(url);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <CalendarCheck2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">{negocio?.nombre ?? 'AgendaFlow'}</p>
            <p className="truncate text-xs text-slate-500">/{negocio?.slug}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {desktopNav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-2 border-t border-slate-200 p-3">
          {negocio && (
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" className="flex-1" onClick={handleCopyLink}>
                <Copy className="h-3.5 w-3.5" />
                Copiar link
              </Button>
              <a
                href={`/b/${negocio.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                title="Abrir portal público"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
          <Button variant="ghost" size="sm" className="w-full justify-start text-slate-600" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar Mobile */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
          <p className="truncate text-sm font-bold text-slate-900">{negocio?.nombre ?? 'AgendaFlow'}</p>
          <div className="flex items-center gap-1">
            {negocio && (
              <Button variant="ghost" size="sm" onClick={handleCopyLink} aria-label="Copiar enlace">
                <Copy className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Cerrar sesión">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 md:px-8 md:pb-8">
          <SuscripcionGate>
            <Outlet />
          </SuscripcionGate>
        </main>
      </div>

      {/* Bottom Nav Mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white md:hidden">
        {mobileNav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              [
                'flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium',
                isActive ? 'text-slate-900' : 'text-slate-500',
              ].join(' ')
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
