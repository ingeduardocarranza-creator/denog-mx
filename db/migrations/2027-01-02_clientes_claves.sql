-- Clientes: copia cifrada de la contraseña, para que Lalo la pueda ver.
-- La contraseña con que se entra sigue en clientes.password_hash, que no se
-- puede leer al revés. Aquí va aparte, cifrada con una llave que vive en el
-- servidor y no en la base. Solo agrega una tabla.
create table if not exists public.clientes_claves (
  cliente_id uuid primary key references public.clientes(id) on delete cascade,
  cifrada text not null,
  guardada_en timestamptz not null default now()
);
alter table public.clientes_claves enable row level security;
revoke all on public.clientes_claves from anon, authenticated;
grant select, insert, update, delete on public.clientes_claves to service_role;
