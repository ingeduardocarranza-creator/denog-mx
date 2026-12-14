-- Seguimiento del repartidor en vivo ("Tu repartidor está en camino").
alter table public.domicilios
  add column if not exists seguimiento_token uuid not null default gen_random_uuid(),
  add column if not exists repartidor_lat double precision,
  add column if not exists repartidor_lng double precision,
  add column if not exists repartidor_ubicacion_at timestamptz,
  add column if not exists en_camino_at timestamptz;
create unique index if not exists domicilios_seguimiento_token_key on public.domicilios (seguimiento_token);
