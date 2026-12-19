import { Link, Outlet } from 'react-router-dom';
import { CalendarCheck2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';

export function LandingLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <CalendarCheck2 className="h-4 w-4" />
            </span>
            <span>AgendaFlow</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link to="/demo">
              <Button variant="ghost" size="sm">
                Demo
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" size="sm">
                Entrar
              </Button>
            </Link>
            <Link to="/registro" className="hidden sm:inline-flex">
              <Button size="sm">Probar gratis</Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} AgendaFlow. SaaS multi-tenant de citas.</p>
          <p>Hecho en Costa Rica · React + TypeScript + Supabase</p>
        </div>
      </footer>
    </div>
  );
}
