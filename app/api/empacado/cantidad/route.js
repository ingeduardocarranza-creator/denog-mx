import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'

// Cambiar las piezas de un pedido sin descuadrar el dinero.
//
// CONVENCIÓN de la tabla `pedidos` (ver claude/pedidos-cantidad-precio-unitario.md):
// precio_venta, precio_usd, costo_mxn y utilidad son SIEMPRE el TOTAL del renglón,
// ya multiplicado por `cantidad`. Por eso al cambiar de N a M piezas el precio por
// pieza se saca dividiendo entre N y se vuelve a multiplicar por M. Esa conversión
// vive SOLO aquí, y se hace con el dato que hay en la base en este momento (no con
// lo que la pantalla tenía), para que dos personas no se pisen.
//
// POST { id, cantidad }  ->  { ok, pedido, antes: { cantidad, precio_venta, ... } }
const redondea = (n) => Math.round(n * 100) / 100

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)

  const { id, cantidad } = await req.json().catch(() => ({}))
  const nueva = Number(cantidad)
  if (!id) return NextResponse.json({ ok: false, mensaje: 'Falta el pedido' })
  if (!Number.isInteger(nueva) || nueva < 1 || nueva > 99) {
    return NextResponse.json({ ok: false, mensaje: 'La cantidad debe ser un número entero de 1 a 99' })
  }

  const { data: p, error } = await supabase
    .from('pedidos')
    .select('id, estado, cantidad, precio_venta, precio_usd, costo_mxn, utilidad')
    .eq('id', id)
    .single()
  if (error || !p) return NextResponse.json({ ok: false, mensaje: error?.message || 'No se encontró el pedido' })
  if (p.estado === 'Entregado') {
    return NextResponse.json({ ok: false, mensaje: 'Este artículo ya se entregó: no se puede cambiar su cantidad' })
  }

  const antes = Math.max(1, p.cantidad || 1)
  if (nueva === antes) return NextResponse.json({ ok: true, pedido: p, antes: { ...p } })

  // total nuevo = (total / piezas de antes) * piezas nuevas; lo que está vacío se queda vacío
  const reescala = (total) => (total == null ? null : redondea((Number(total) / antes) * nueva))
  const cambios = {
    cantidad: nueva,
    precio_venta: reescala(p.precio_venta),
    precio_usd: reescala(p.precio_usd),
    costo_mxn: reescala(p.costo_mxn),
    utilidad: reescala(p.utilidad),
    // ya empacado con otra cantidad: hay que volver a contar las piezas
    ...(p.estado === 'empacado' ? { estado: 'comprado' } : {}),
  }

  const { data, error: errUp } = await supabase
    .from('pedidos')
    .update(cambios)
    .eq('id', id)
    .select('id, estado, cantidad, precio_venta, precio_usd, costo_mxn, utilidad')
    .single()
  if (errUp) return NextResponse.json({ ok: false, mensaje: errUp.message })
  return NextResponse.json({ ok: true, pedido: data, antes: { ...p } })
}
