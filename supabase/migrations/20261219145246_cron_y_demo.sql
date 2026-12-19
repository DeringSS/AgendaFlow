-- =====================================================================
-- AgendaFlow · 13 · Realtime y tareas programadas (pg_cron)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Realtime: el panel recibe citas y bloqueos en vivo (respeta RLS)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'citas'
    ) then
      alter publication supabase_realtime add table public.citas;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'bloqueos'
    ) then
      alter publication supabase_realtime add table public.bloqueos;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 2) Marcar suscripciones vencidas (diario 00:05 UTC)
-- ---------------------------------------------------------------------
create or replace function private.marcar_suscripciones_vencidas()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.suscripciones
  set estado = 'vencida'
  where estado in ('trial', 'activa')
    and fecha_fin <= now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.marcar_suscripciones_vencidas() from public;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'marcar-suscripciones-vencidas') then
      perform cron.unschedule('marcar-suscripciones-vencidas');
    end if;

    perform cron.schedule(
      'marcar-suscripciones-vencidas',
      '5 0 * * *',
      $job$select private.marcar_suscripciones_vencidas();$job$
    );
  end if;
end;
$$;
