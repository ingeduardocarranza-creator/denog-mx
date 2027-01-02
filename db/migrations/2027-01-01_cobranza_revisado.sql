-- Cobranza: lo que Lalo ya revisó de cada cliente (pestaña "Revisar").
-- Cada texto es 'vieja:<entrega>', 'favor:<entrega>' o 'llevado:<entrega>'.
-- Solo agrega una columna; lo que ya existe no cambia.
alter table public.cobranza_seguimiento
  add column if not exists revisado text[] not null default '{}';
