-- Empacado en equipo: quién está empacando, su tramo de la lista y en qué cliente va.
-- Se actualiza cada pocos segundos desde /api/empacado/vivo (solo el servidor la toca).
create table if not exists public.empacado_equipo (
  entrega_id uuid not null,
  nombre text not null,
  desde int,                -- primer cliente de su tramo (posición en la lista alfabética, desde 1)
  hasta int,                -- último cliente de su tramo
  de_fin boolean not null default false,   -- true: recorre su tramo de atrás hacia adelante
  cliente_actual_id uuid,
  cliente_actual_nombre text,
  visto_en timestamptz not null default now(),
  primary key (entrega_id, nombre)
);
alter table public.empacado_equipo enable row level security;
grant select, insert, update, delete on public.empacado_equipo to service_role;
