import { Outlet } from 'react-router-dom';

export function PortalLayout() {
  // Layout aislado por negocio: nunca muestra enlaces a otros negocios ni a la landing.
  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <Outlet />
      </main>
      <footer className="pb-8 text-center text-xs text-slate-400">
        Reservas impulsadas por <span className="font-medium text-slate-500">AgendaFlow</span>
      </footer>
    </div>
  );
}
