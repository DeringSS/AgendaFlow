-- =====================================================================
-- AgendaFlow · 01 · Extensiones, schemas, tipos y utilidades base
-- =====================================================================

-- btree_gist: permite combinar "=" (uuid, smallint) con "&&" (rangos)
-- en restricciones EXCLUDE -> anti-doble-reserva a nivel de BD.
create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto   with schema extensions;
create extension if not exists pg_cron    with schema pg_catalog;

-- Schema privado: helpers de seguridad y lógica interna.
-- NO está expuesto en la Data API (solo "public" y "graphql_public").
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.rol_miembro as enum ('owner', 'admin', 'profesional');

create type public.estado_suscripcion as enum (
  'trial', 'activa', 'vencida', 'suspendida', 'cancelada'
);

create type public.estado_cita as enum (
  'pendiente', 'confirmada', 'completada',
  'cancelada_cliente', 'cancelada_negocio', 'no_asistio'
);

create type public.origen_cita as enum ('portal_publico', 'panel');

-- Rango de horas del día (ej. 09:00-12:00) para evitar intervalos
-- laborales solapados con una restricción EXCLUDE.
create type public.rango_horas as range (subtype = time);

-- ---------------------------------------------------------------------
-- Trigger genérico updated_at
-- ---------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
