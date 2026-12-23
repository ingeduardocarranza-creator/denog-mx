-- Pantalla de la tienda: anuncios programados (Admin → Tienda → Pantalla).
-- Correr en Supabase (SQL Editor) ANTES de subir el código a GitHub.
create table if not exists public.pantalla_anuncios (
  id             bigint generated always as identity primary key,
  nombre         text not null,                 -- cómo lo ve el equipo en la lista
  tipo           text not null check (tipo in ('texto', 'foto', 'video')),
  arriba         text,                          -- renglón chico de arriba (solo texto)
  mensaje        text,                          -- renglón grande (solo texto)
  abajo          text,                          -- renglón de abajo (solo texto)
  color          text not null default 'terracota',
  media_url      text,                          -- foto o video vertical
  dias           smallint[] not null default '{0,1,2,3,4,5,6}',  -- 0 = domingo
  hora_inicio    time,                          -- vacías = todo el día
  hora_fin       time,
  fecha_inicio   date,                          -- vacías = sin límite
  fecha_fin      date,
  duracion_seg   int not null default 10 check (duracion_seg between 5 and 60),
  cada_productos int not null default 5 check (cada_productos between 1 and 50),
  activo         boolean not null default true,
  creado_por     text,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

-- Solo se lee y escribe desde el servidor.
alter table public.pantalla_anuncios enable row level security;
grant select, insert, update, delete on public.pantalla_anuncios to service_role;
