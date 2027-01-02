-- Chapo: las tareas de cada turno y cómo quedaron al cerrar.
-- Un renglón por persona y día (si abre la caja dos veces el mismo día, sigue
-- con la misma lista). Aditiva: no cambia ni borra nada de lo que ya existe.
--   tareas: [{ id, titulo, emoji, verif, meta, enlace, pasada, elegida, actual, hecha, foto_url, motivo }]
create table if not exists public.jarvis_turnos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null,
  fecha date not null,
  tareas jsonb not null default '[]'::jsonb,
  pidieron text,
  resumen_en timestamptz,            -- cuándo revisó su resumen antes del corte
  creado_en timestamptz not null default now(),
  unique (usuario_id, fecha)
);
create index if not exists jarvis_turnos_fecha_idx on public.jarvis_turnos (fecha desc);
alter table public.jarvis_turnos enable row level security;
grant all on public.jarvis_turnos to service_role;
