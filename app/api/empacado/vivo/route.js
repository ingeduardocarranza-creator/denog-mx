import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { obtenerSesion } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export const dynamic = 'force-dynamic'

// Empacado en tiempo real. La pantalla pregunta aquí cada pocos segundos y de
// paso avisa "sigo aquí, voy en este cliente". Devuelve:
//  - pedidos: solo lo que cambia al empacar (estado, bolsa, frágil, cantidad)
//  - equipo:  quién está conectado, su tramo y en qué cliente va
// POST { entrega_id, cliente_actual_id?, cliente_actual_nombre?, tramo?: { desde, hasta, de_fin } }
const VIVO_SEGUNDOS = 25

export async function POST(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || !['admin', 'vendedor'].includes(sesion.rol)) {
    return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  }
  const body = await req.json().catch(() => ({}))
  const { entrega_id, cliente_actual_id, cliente_actual_nombre, tramo } = body
  if (!entrega_id) return NextResponse.json({ ok: false, mensaje: 'Falta la entrega' })

  const fila = {
    entrega_id,
    nombre: sesion.nombre || 'Alguien',
    cliente_actual_id: cliente_actual_id || null,
    cliente_actual_nombre: cliente_actual_nombre || null,
    visto_en: new Date().toISOString(),
  }
  if (tramo) {
    fila.desde = tramo.desde ?? null
    fila.hasta = tramo.hasta ?? null
    fila.de_fin = !!tramo.de_fin
  }
  await supabase.from('empacado_equipo').upsert(fila, { onConflict: 'entrega_id,nombre' })

  const corte = new Date(Date.now() - VIVO_SEGUNDOS * 1000).toISOString()
  const [{ data: pedidos, error }, { data: equipo }] = await Promise.all([
    supabase.from('pedidos')
      .select('id, estado, tipo_empaque, apartado_fragil, cantidad, descripcion, precio_venta, precio_usd, costo_mxn, utilidad')
      .eq('entrega_id', entrega_id)
      .eq('pendiente_aprobacion', false),
    supabase.from('empacado_equipo')
      .select('nombre, desde, hasta, de_fin, cliente_actual_id, cliente_actual_nombre, visto_en')
      .eq('entrega_id', entrega_id)
      .gte('visto_en', corte),
  ])
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, yo: fila.nombre, pedidos: pedidos || [], equipo: equipo || [] })
}

// DELETE ?entrega_id=...  -> salir del equipo (quita mi tramo)
export async function DELETE(req) {
  const sesion = obtenerSesion(req)
  if (!sesion) return NextResponse.json({ ok: false }, { status: 401 })
  const entrega_id = new URL(req.url).searchParams.get('entrega_id')
  if (!entrega_id) return NextResponse.json({ ok: false })
  await supabase.from('empacado_equipo').delete().eq('entrega_id', entrega_id).eq('nombre', sesion.nombre || 'Alguien')
  return NextResponse.json({ ok: true })
}
