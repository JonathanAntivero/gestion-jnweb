-- Ejecutar una vez en Supabase > SQL Editor
create table public.autorizados (user_id uuid primary key references auth.users on delete cascade);
alter table public.autorizados enable row level security;

create function public.es_autorizado() returns boolean
language sql security definer set search_path = '' stable
as $$ select exists (select 1 from public.autorizados where user_id = auth.uid()) $$;

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null, documento text, direccion text, telefono text, notas text);
create table public.trabajos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes on delete cascade,
  servicio text not null, detalle text, monto numeric(14,2) not null check (monto > 0),
  estado text not null default 'pendiente' check (estado in ('pendiente','enviado','confirmado','rechazado')),
  fecha date not null);
create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  trabajo_id uuid not null references public.trabajos on delete cascade,
  tipo text not null, monto numeric(14,2) not null check (monto > 0), fecha date not null, nota text);
create table public.gastos (
  id uuid primary key default gen_random_uuid(),
  trabajo_id uuid not null references public.trabajos on delete cascade,
  categoria text not null, descripcion text, monto numeric(14,2) not null check (monto > 0), fecha date not null);
create table public.visitas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes on delete cascade,
  fecha date not null, hora time, nota text, hecha boolean not null default false);

create table public.cuentas (
  id uuid primary key default gen_random_uuid(),
  numero integer not null unique check (numero > 0),
  cliente_id uuid not null references public.clientes on delete cascade,
  trabajo_id uuid references public.trabajos on delete set null,
  concepto text not null, monto numeric(14,2) not null check (monto > 0), fecha date not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','pagada','anulada')));
create table public.emisor (   -- tus datos de cobro (una sola fila)
  id uuid primary key, nombre text not null, tipo_doc text not null, documento text not null, ciudad text not null,
  telefono text, correo text, pago text, nota text, firma text);

do $$ declare t text; begin
  foreach t in array array['clientes','trabajos','pagos','gastos','visitas','cuentas','emisor'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy equipo on public.%I for all to authenticated using (public.es_autorizado()) with check (public.es_autorizado())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Después de crear cada usuario en Authentication > Users, autorizarlo (cambiar el correo):
-- insert into public.autorizados select id from auth.users where email = 'persona@ejemplo.com';
