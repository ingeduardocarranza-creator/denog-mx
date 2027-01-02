-- Paquetes Nogales: marcar a mano lo que el escáner no vio, ligar un paquete
-- escaneado a su pedido y quitar lo que ya no va a llegar.
-- Solo agrega columnas vacías: lo que ya existe no cambia.
alter table public.pedidos_en_linea
  add column if not exists recibido_en timestamptz,          -- marcado a mano
  add column if not exists recibido_por_nombre text,
  add column if not exists recibido_danado text,             -- qué le pasó; null = llegó bien
  add column if not exists descartado_en timestamptz,        -- "No va a llegar"
  add column if not exists paquete_id uuid references public.paquetes_recibidos(id) on delete set null;
create index if not exists pedidos_en_linea_paquete on public.pedidos_en_linea (paquete_id) where paquete_id is not null;
