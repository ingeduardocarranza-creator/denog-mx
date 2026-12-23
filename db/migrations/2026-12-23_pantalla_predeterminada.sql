-- Pantalla de la tienda: programación predeterminada con Chapo animado.
-- Correr en Supabase ANTES de subir el código a GitHub.
alter table public.pantalla_anuncios
  add column if not exists animacion      text not null default 'quieto',
  add column if not exists predeterminado boolean not null default false;

-- Los anuncios que siempre están. Se pueden editar o apagar desde el panel,
-- pero no borrar. Salen por turnos, así que no usan cada_productos.
insert into public.pantalla_anuncios (nombre, tipo, arriba, mensaje, abajo, color, animacion, duracion_seg, predeterminado, creado_por)
select v.nombre, 'texto', v.arriba, v.mensaje, v.abajo, v.color, v.animacion, 10, true, 'Predeterminado'
from (values
  (1, 'Bienvenida',         'Bienvenido a Denog',      '¡Hola!',              'Productos de USA listos para llevar',        'terracota', 'saludar'),
  (2, 'Pedidos de USA',     '¿No lo encuentras?',      'Lo pedimos de USA',   'Pedidos cada 15 días',                       'marino',    'senalar'),
  (3, 'Servicio a domicilio', '¿Te queda lejos?',      'Te lo llevamos',      'Pregunta por el servicio a domicilio',       'vino',      'caminar'),
  (4, 'Últimas piezas',     'Hay productos con pocas piezas', '¡No lo sueltes!', 'Si te gustó, llévatelo hoy',               'cafe',      'jalar'),
  (5, 'Compra en línea',    '¿Se te antojó algo?',     'denog.mx',            'Compra en línea cuando quieras',             'marino',    'estampar')
) as v(orden, nombre, arriba, mensaje, abajo, color, animacion)
where not exists (select 1 from public.pantalla_anuncios where predeterminado)
order by v.orden;
