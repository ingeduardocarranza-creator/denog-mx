import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { obtenerSesion } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export const dynamic = 'force-dynamic'

// Conteo compartido de Empacado: cuántas piezas de cada artículo ya entraron a
// la bolsa y si el recolector ya lo trajo. Antes el conteo vivía sólo en el
// navegador de cada quien; en equipos (uno recoge con el celular, otro empaca
// en la computadora) los dos tienen que ver lo mismo.
// POST { entrega_id, pedido_ids: [uuid], contadas?: number, recogido?: boolean }
export async function POST(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || !['admin', 'vendedor'].includes(sesion.rol)) {
    return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  }
  const body = await req.json().catch(() => ({}))
  const { entrega_id, contadas, recogido } = body
  const ids = Array.isArray(body.pedido_ids) ? body.pedido_ids.filter(Boolean) : []
  if (!entrega_id || ids.length === 0 || ids.length > 200) {
    return NextResponse.json({ ok: false, mensaje: 'Faltan datos' })
  }
  const cambios = { actualizado_en: new Date().toISOString() }
  if (contadas !== undefined) {
    const n = Number(contadas)
    if (!Number.isInteger(n) || n < 0 || n > 99) return NextResponse.json({ ok: false, mensaje: 'Cantidad inválida' })
    cambios.contadas = n
  }
  if (recogido !== undefined) cambios.recogido = !!recogido
  if (cambios.contadas === undefined && cambios.recogido === undefined) {
    return NextResponse.json({ ok: false, mensaje: 'Nada que guardar' })
  }
  const filas = ids.map(pedido_id => ({ pedido_id, entrega_id, ...cambios }))
  const { error } = await supabase.from('empacado_conteo').upsert(filas, { onConflict: 'pedido_id' })
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true })
}
