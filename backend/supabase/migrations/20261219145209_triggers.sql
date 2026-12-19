-- =====================================================================
-- AgendaFlow · 08 · Triggers
-- =====================================================================

-- updated_at automático
create trigger set_updated_at before update on public.perfiles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.negocios
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.suscripciones
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.servicios
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profesionales
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.clientes
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.citas
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- Perfil automático al registrarse
-- (raw_user_meta_data solo se usa como dato de presentación, nunca para autorizar)
-- ---------------------------------------------------------------------
create or replace function private.crear_perfil_usuario()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre_completo)
  values (new.id, left(new.raw_user_meta_data ->> 'nombre_completo', 120))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.crear_perfil_usuario();

-- ---------------------------------------------------------------------
-- Validar zona horaria del negocio
-- ---------------------------------------------------------------------
create or replace function private.validar_zona_horaria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.zona_horaria) then
    raise exception 'ZONA_HORARIA_INVALIDA' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger validar_zona_horaria
  before insert or update of zona_horaria on public.negocios
  for each row execute function private.validar_zona_horaria();

-- ---------------------------------------------------------------------
-- Auditoría de estados de cita
-- ---------------------------------------------------------------------
create or replace function private.auditar_estado_cita()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.historial_citas (cita_id, negocio_id, estado_anterior, estado_nuevo, cambiado_por)
    values (new.id, new.negocio_id, null, new.estado, auth.uid());
  elsif new.estado is distinct from old.estado then
    insert into public.historial_citas (cita_id, negocio_id, estado_anterior, estado_nuevo, cambiado_por)
    values (new.id, new.negocio_id, old.estado, new.estado, auth.uid());
  end if;
  return new;
end;
$$;

create trigger auditar_estado_cita
  after insert or update of estado on public.citas
  for each row execute function private.auditar_estado_cita();

revoke all on function private.crear_perfil_usuario(), private.validar_zona_horaria(),
  private.auditar_estado_cita(), private.set_updated_at() from public;
