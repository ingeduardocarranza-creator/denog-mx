import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { traerPeriodo } from '@/lib/caja/lectura'
import { armarGeneral } from '@/lib/reportes/general'
import { traerTodo } from '@/lib/traerTodo'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

const DIA = /^\d{4}-\d{2}-\d{2}$/
const DIA_U_HORA = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?$/
const hastaFin = f => (f.length > 10 ? f : `${f}T23:59:59.999`)

// Reporte de un periodo. Solo admin y solo lectura: trae faltantes de caja y
// ventas por persona, que es material de control. Las cuentas están en
// lib/reportes/general.js.
//   desde, hasta            lo que se reporta
//   verDesde, verHasta      días que pinta "Día por día" (puede abarcar más)
//   antesDesde, antesHasta  contra qué se compara el total (opcional)
//
// Si una consulta falla se cae entero y dice cuál: media verdad en una pantalla
// de control es peor que ninguna.
export async function GET(req) {
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const q = new URL(req.url).searchParams
  const desde = q.get('desde') || '', hasta = q.get('hasta') || ''
  const verDesde = q.get('verDesde') || desde, verHasta = q.get('verHasta') || hasta
  const antesDesde = q.get('antesDesde'), antesHasta = q.get('antesHasta')
  if (![desde, hasta, verDesde, verHasta].every(f => DIA.test(f)) || (antesDesde && !(DIA.test(antesDesde) && DIA_U_HORA.test(antesHasta || '')))) {
    return NextResponse.json({ ok: false, mensaje: 'Faltan fechas' }, { status: 400 })
  }
  const ini = `${desde}T00:00:00`, fin = hastaFin(hasta)

  // El orden fijo evita renglones repetidos o perdidos entre páginas de mil.
  const leer = (tabla, columnas, campo, a, b, zona = '') => traerTodo((i, j) => supabase.from(tabla).select(columnas)
    .gte(campo, a + zona).lte(campo, b + zona).order(campo).order('id').range(i, j))
    .catch(e => { throw new Error(`${tabla}: ${e.message}`) })

  try {
    const [pagos, pagosAntes, ventas, cortes, retiros, cancelados, recogidas, clientes, caja] = await Promise.all([
      leer('pagos', 'id, monto, metodo, tipo, entrega_id, creado_en, cliente_id', 'creado_en', `${desde < verDesde ? desde : verDesde}T00:00:00`, hastaFin(hasta > verHasta ? hasta : verHasta)),
      antesDesde ? leer('pagos', 'id, monto', 'creado_en', `${antesDesde}T00:00:00`, hastaFin(antesHasta)) : null,
      // ventas_tienda es la única que guarda la hora con zona.
      leer('ventas_tienda', 'id, pago_id, pago_id_2, nombre_producto, categoria, cantidad, precio_unitario, costo_unitario, vendedor_id, origen, descuento_tipo, descuento_valor, creado_en, productos_tienda(stock)', 'creado_en', ini, fin, '-07:00'),
      leer('cortes_caja', 'id, colaborador_id, tipo, creado_en, desde, hasta, total_efectivo, totales_verificados', 'creado_en', ini, fin),
      leer('retiros_caja', 'id, admin_id, monto, motivo, creado_en', 'creado_en', ini, fin),
      leer('pagos_cancelados', 'id, monto, cancelado_por, cancelado_en, cancelado_motivo, cliente_id', 'cancelado_en', ini, fin),
      leer('pedidos', 'id, cliente_id, entrega_id, descripcion, cantidad, precio_venta, entregado_en', 'entregado_en', ini, fin),
      traerTodo((i, j) => supabase.from('clientes').select('id, nombre').order('id').range(i, j)),
      traerPeriodo(supabase, ini, fin),
    ])
    return NextResponse.json({ ok: true, ...armarGeneral({ desde, hasta, pagos, pagosAntes, ventas, cortes, retiros, cancelados, recogidas, clientes, caja }) })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: `No se pudo armar el reporte. ${e.message}` }, { status: 500 })
  }
}
