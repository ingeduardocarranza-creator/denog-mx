-- Avisos de WhatsApp del repartidor: "estamos cerca" (al salir), "llegué"
-- (a ~300 m) y "Ya salgo" (respuesta del cliente). Solo columnas nuevas.
alter table public.domicilios
  add column if not exists aviso_en_camino_at timestamptz,
  add column if not exists aviso_afuera_at timestamptz,
  add column if not exists cliente_sale_at timestamptz;

-- La bitácora whatsapp_envios solo aceptaba 3 tipos; se amplía (sin quitar
-- ninguno) para los avisos nuevos y los dos que ya se mandaban.
alter table public.whatsapp_envios drop constraint if exists whatsapp_envios_tipo_check;
alter table public.whatsapp_envios add constraint whatsapp_envios_tipo_check
  check (tipo = any (array['ticket','estado_cuenta','recordatorio','domicilio_agendado','envio_foraneo','aviso_en_camino','aviso_llegue']));
