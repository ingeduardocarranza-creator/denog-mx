-- El costo de los productos se podía leer desde internet: productos_tienda es
-- de lectura pública y eso incluía costo, costo_usd y comision_pct. Aquí la
-- lectura pública se limita a las columnas que usa el Mercadito
-- (lib/mercadito/columnas.js). El panel usa la llave de servicio y no cambia.
--
-- Aplicar DESPUÉS de publicar el código: la versión anterior pide select('*')
-- y dejaría de ver el catálogo.
revoke all on productos_tienda from anon, authenticated;
grant select (id, nombre, descripcion, precio_venta, stock, categoria, activo,
  mostrar_en_mercadito, imagen_url, galeria, video_url, grupo_id, variante)
  on productos_tienda to anon, authenticated;
