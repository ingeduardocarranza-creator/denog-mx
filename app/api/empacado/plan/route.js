import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { obtenerSesion } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export const dynamic = 'force-dynamic'

// Cuántos equipos empacan esta entrega. Con ese número cada pantalla reparte
// la lista de clientes en partes iguales: el equipo 1 se queda la primera, el
// 2 la siguiente, etc. Lo decide quien entra primero; cualquiera lo puede
// cambiar.
// POST { entrega_id, equipos: 1..6 }
export async function POST(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || !['admin', 'vendedor'].includes(sesion.rol)) {
    return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  }
  const { entrega_id, equipos } = await req.json().catch(() => ({}))
  const n = Number(equipos)
  if (!entrega_id || !Number.isInteger(n) || n < 1 || n > 6) {
    return NextResponse.json({ ok: false, mensaje: 'Datos inválidos' })
  }
  const { error } = await supabase.from('empacado_plan')
    .upsert({ entrega_id, equipos: n, actualizado_en: new Date().toISOString() }, { onConflict: 'entrega_id' })
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true })
}
