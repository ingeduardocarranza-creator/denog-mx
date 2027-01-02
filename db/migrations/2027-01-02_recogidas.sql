-- Recoger en tienda: el cliente avisa que va por su pedido, el equipo lo deja
-- en un lugar del mostrador y la caja lo entrega al leer el código.
-- Aditiva: no cambia ni borra nada de lo que ya existe.
--   marcas: { "<bulto>": { "e": "ok" | "no", "n": piezas } }
create table if not exists public.recogidas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  fecha date not null,               -- día de la visita, hora de Hermosillo
  llega_en timestamptz not null,
  estado text not null default 'avisado' check (estado in ('avisado','preparando','listo','entregado','cancelado')),
  lugar smallint check (lugar between 1 and 6),
  marcas jsonb not null default '{}'::jsonb,
  -- Permiso para que recoja otra persona. Nunca es el codigo_recoleccion del
  -- cliente: ese es permanente y abre toda su cuenta.
  recoge_otro boolean not null default false,
  pase_token text unique,            -- va en el link
  pase_codigo text unique,           -- va en el QR
  visto_en timestamptz,
  llego_en timestamptz,              -- tocó "Ya llegué"
  listo_en timestamptz,
  preparo_id uuid,
  agrego_id uuid,                    -- si lo anotó alguien del equipo
  entregado_en timestamptz,
  version integer not null default 1,
  creado_en timestamptz not null default now()
);
-- Un aviso vivo por cliente, y un solo pedido por lugar del mostrador.
create unique index if not exists recogidas_viva_idx on public.recogidas (cliente_id) where estado in ('avisado','preparando','listo');
create unique index if not exists recogidas_lugar_idx on public.recogidas (lugar) where lugar is not null and estado in ('avisado','preparando','listo');
alter table public.recogidas enable row level security;
revoke all on public.recogidas from anon, authenticated;
grant all on public.recogidas to service_role;
