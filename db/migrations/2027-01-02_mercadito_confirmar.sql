-- Pedidos del Mercadito: confirmar pieza por pieza (Lalo, 2 ene 2027).
--
-- Al pedir en línea la pieza ya sale del stock. Falta que alguien la busque:
-- mientras nadie la confirma, gana quien la trae en la mano en la tienda.
-- Al confirmar, cada pieza se vuelve un apartado de tienda normal: sale en su
-- estado de cuenta, se cobra en la caja, puede irse en domicilio y cuenta en
-- los reportes, sin un camino aparte.

alter table public.pedidos_mercadito drop constraint if exists pedidos_mercadito_estado_check;
alter table public.pedidos_mercadito add constraint pedidos_mercadito_estado_check check (estado = any (array[
  'nuevo','confirmado','esperando_anticipo','aprobado','agregado','apartado','entregado','cancelado']));
-- Lo que pidió y ya no había. `items` se queda solo con lo que sí se le apartó.
alter table public.pedidos_mercadito add column if not exists faltantes jsonb not null default '[]'::jsonb;
alter table public.pedidos_mercadito add column if not exists confirmado_en timestamptz;
-- Ya vive en apartados_tienda: quien suma apartados no debe sumar también el pedido.
alter table public.pedidos_mercadito add column if not exists en_apartados boolean not null default false;

alter table public.apartados_tienda add column if not exists pedido_mercadito_id uuid references public.pedidos_mercadito(id) on delete set null;
create index if not exists apartados_tienda_pedido_mercadito on public.apartados_tienda (pedido_mercadito_id) where pedido_mercadito_id is not null;

-- p_cantidades: { "<producto_id>": piezas que sí están }. Hay que decir todas.
create or replace function public.mercadito_confirmar(p_id uuid, p_cantidades jsonb, p_por uuid, p_nombre text)
returns jsonb language plpgsql set search_path to 'public' as $$
declare
  ped pedidos_mercadito%rowtype;
  it jsonb; v_prod bigint; v_pedidas int; v_vendidas int; v_hay int;
  listos jsonb := '[]'; faltan jsonb := '[]'; v_label text;
begin
  select * into ped from pedidos_mercadito where id = p_id for update;
  if not found then raise exception 'El pedido no existe'; end if;
  if ped.estado not in ('nuevo','confirmado','esperando_anticipo') then
    raise exception 'Este pedido ya lo revisó alguien más';
  end if;
  if ped.cliente_id is null then raise exception 'Este pedido no tiene cliente. Agrégalo en Clientes primero'; end if;

  for it in select * from jsonb_array_elements(ped.items) loop
    v_prod := (it->>'producto_id')::bigint;
    v_pedidas := (it->>'cantidad')::int;
    v_vendidas := coalesce((it->>'vendidas')::int, 0);
    if not (p_cantidades ? v_prod::text) then raise exception 'Falta marcar si está "%"', it->>'nombre'; end if;
    v_hay := (p_cantidades->>v_prod::text)::int;
    if v_hay < 0 or v_hay > v_pedidas - v_vendidas then
      raise exception 'Se acaba de vender "%" en la caja. Revisa el pedido otra vez', it->>'nombre';
    end if;
    if v_hay > 0 then
      insert into apartados_tienda (cliente_id, producto_id, nombre_producto, categoria, cantidad,
          precio_catalogo, precio_unitario, costo_unitario, creado_por, domicilio_id, pedido_mercadito_id)
        select ped.cliente_id, p.id, p.nombre, p.categoria, v_hay,
          (it->>'precio_unitario')::numeric, (it->>'precio_unitario')::numeric, p.costo, p_por, ped.domicilio_id, ped.id
        from productos_tienda p where p.id = v_prod;
      if not found then raise exception 'El producto "%" ya no existe', it->>'nombre'; end if;
      listos := listos || (it - 'vendidas' || jsonb_build_object('cantidad', v_hay));
    end if;
    if v_hay < v_pedidas then
      faltan := faltan || (it - 'vendidas' || jsonb_build_object('cantidad', v_pedidas - v_hay));
    end if;
    -- Lo buscaron y no está: tampoco hay otra en el anaquel. Se quita de la venta.
    if v_hay < v_pedidas - v_vendidas then
      update productos_tienda set stock = 0 where id = v_prod and stock > 0;
    end if;
  end loop;

  v_label := case when listos = '[]' then 'Ya no había ninguna pieza'
    when faltan = '[]' then 'Confirmado y apartado' else 'Confirmado en parte y apartado' end;
  update pedidos_mercadito set
    estado = case when listos = '[]' then 'cancelado' else 'apartado' end,
    en_apartados = listos <> '[]',
    items = case when listos = '[]' then ped.items else listos end,
    faltantes = faltan,
    motivo_cancelacion = case when listos = '[]' then 'Ya no había' end,
    confirmado_en = now(), actualizado_en = now(),
    historial = historial || jsonb_build_object('ts', now(), 'label', v_label, 'actor_id', p_por, 'actor_nombre', p_nombre)
  where id = p_id;
  return jsonb_build_object('estado', case when listos = '[]' then 'cancelado' else 'apartado' end, 'items', listos, 'faltantes', faltan);
end $$;

-- El cliente ya no lo quiere (o se canceló su domicilio): las piezas que siguen
-- reservadas regresan a la venta. Las que vendió la caja, no.
create or replace function public.mercadito_cancelar(p_id uuid, p_motivo text, p_por uuid, p_nombre text)
returns void language plpgsql set search_path to 'public' as $$
declare ped pedidos_mercadito%rowtype; it jsonb;
begin
  select * into ped from pedidos_mercadito where id = p_id for update;
  if not found then raise exception 'El pedido no existe'; end if;
  if ped.estado not in ('nuevo','confirmado','esperando_anticipo') then raise exception 'Este pedido ya lo revisó alguien más'; end if;
  for it in select * from jsonb_array_elements(ped.items) loop
    update productos_tienda set stock = coalesce(stock, 0) + (it->>'cantidad')::int - coalesce((it->>'vendidas')::int, 0)
      where id = (it->>'producto_id')::bigint;
  end loop;
  update pedidos_mercadito set estado = 'cancelado', stock_devuelto = true, motivo_cancelacion = p_motivo, actualizado_en = now(),
    historial = historial || jsonb_build_object('ts', now(), 'label', 'Cancelado: ' || p_motivo, 'actor_id', p_por, 'actor_nombre', p_nombre)
  where id = p_id;
end $$;

-- La caja vende una pieza pedida en línea que nadie ha confirmado. Se le quita
-- al pedido más nuevo primero y vuelve al stock para que el cobro la descuente.
-- Regresa cuántas logró tomar.
create or replace function public.mercadito_ceder(p_producto bigint, p_cantidad integer, p_por uuid, p_nombre text)
returns integer language plpgsql set search_path to 'public' as $$
declare ped record; v_falta int := p_cantidad; v_libres int; v_usa int;
begin
  for ped in select id, items from pedidos_mercadito
      where estado in ('nuevo','confirmado','esperando_anticipo')
        and exists (select 1 from jsonb_array_elements(items) x where x->>'producto_id' = p_producto::text)
      order by creado_en desc for update loop
    exit when v_falta <= 0;
    select coalesce(sum((x->>'cantidad')::int - coalesce((x->>'vendidas')::int, 0)), 0) into v_libres
      from jsonb_array_elements(ped.items) x where (x->>'producto_id')::bigint = p_producto;
    v_usa := least(v_libres, v_falta);
    continue when v_usa <= 0;
    update pedidos_mercadito set actualizado_en = now(),
      items = (select jsonb_agg(case when (x->>'producto_id')::bigint = p_producto
          then x || jsonb_build_object('vendidas', coalesce((x->>'vendidas')::int, 0) + v_usa) else x end order by n)
        from jsonb_array_elements(ped.items) with ordinality t(x, n)),
      historial = historial || jsonb_build_object('ts', now(), 'label', 'Se vendió en la caja', 'actor_id', p_por, 'actor_nombre', p_nombre)
    where id = ped.id;
    v_falta := v_falta - v_usa;
  end loop;
  update productos_tienda set stock = coalesce(stock, 0) + (p_cantidad - v_falta) where id = p_producto and p_cantidad > v_falta;
  return p_cantidad - v_falta;
end $$;

-- Cuando se entrega (o se libera) lo último del pedido, el pedido se cierra
-- solo, sin importar por dónde: caja, domicilio o Apartados.
create or replace function public.mercadito_cerrar_pedido()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if NEW.pedido_mercadito_id is null or NEW.estado = OLD.estado then return NEW; end if;
  if exists (select 1 from apartados_tienda where pedido_mercadito_id = NEW.pedido_mercadito_id and estado = 'apartado') then return NEW; end if;
  update pedidos_mercadito p set actualizado_en = now(),
    estado = case when e.hay then 'entregado' else 'cancelado' end,
    motivo_cancelacion = case when e.hay then p.motivo_cancelacion else 'Regresó a la venta' end
  from (select exists (select 1 from apartados_tienda where pedido_mercadito_id = NEW.pedido_mercadito_id and estado = 'entregado') hay) e
  where p.id = NEW.pedido_mercadito_id and p.estado = 'apartado';
  return NEW;
end $$;
drop trigger if exists apartados_cerrar_mercadito on public.apartados_tienda;
create trigger apartados_cerrar_mercadito after update of estado on public.apartados_tienda
  for each row execute function public.mercadito_cerrar_pedido();

-- Solo el servidor: nadie las llama desde el navegador.
revoke execute on function public.mercadito_confirmar(uuid, jsonb, uuid, text) from public, anon, authenticated;
revoke execute on function public.mercadito_cancelar(uuid, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.mercadito_ceder(bigint, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.mercadito_confirmar(uuid, jsonb, uuid, text) to service_role;
grant execute on function public.mercadito_cancelar(uuid, text, uuid, text) to service_role;
grant execute on function public.mercadito_ceder(bigint, integer, uuid, text) to service_role;
