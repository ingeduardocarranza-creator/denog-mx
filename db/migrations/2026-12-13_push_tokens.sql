-- Avisos al teléfono (app de iOS/Android, Expo Push).
-- Cada teléfono con la app guarda aquí su token al iniciar sesión.
-- Solo se usa desde el servidor (llave de servicio); sin políticas RLS.
create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  usuario_id uuid not null references public.clientes(id) on delete cascade,
  rol text,
  plataforma text,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  ultimo_error text
);
create index if not exists push_tokens_usuario_idx on public.push_tokens (usuario_id) where activo;
create index if not exists push_tokens_rol_idx on public.push_tokens (rol) where activo;
alter table public.push_tokens enable row level security;
