-- Un apartado de tienda puede irse en un domicilio: al agendar se liga aquí,
-- y al cobrar el domicilio se cobra y se entrega con lo demás.
alter table public.apartados_tienda add column if not exists domicilio_id uuid references public.domicilios(id) on delete set null;
create index if not exists apartados_tienda_domicilio on public.apartados_tienda (domicilio_id) where domicilio_id is not null;
