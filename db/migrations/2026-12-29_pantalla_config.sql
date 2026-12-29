-- Pantalla de la tienda: ajustes generales (un solo renglón).
-- youtube_url: playlist o video de YouTube que corre abajo, sin sonido, con la
-- publicidad arriba. Vacío = la publicidad ocupa toda la pantalla.
create table if not exists public.pantalla_config (
  id             smallint primary key default 1 check (id = 1),
  youtube_url    text,
  youtube_activo boolean not null default true,
  actualizado_por text,
  actualizado_en timestamptz not null default now()
);
insert into public.pantalla_config (id) values (1) on conflict (id) do nothing;

-- Solo se lee y escribe desde el servidor.
alter table public.pantalla_config enable row level security;
grant select, insert, update on public.pantalla_config to service_role;
