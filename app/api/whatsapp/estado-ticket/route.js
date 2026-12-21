import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requerirStaff } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// GET /api/whatsapp/estado-ticket?transaccion_id=...
// GET /api/whatsapp/estado-ticket?cliente_id=...&desde=ISO
// Dice si el ticket de verdad salió, leyendo whatsapp_envios (lo que Meta
// aceptó). La pantalla solo pone la palomita cuando esto dice 'ok'.
//   estado: 'ok' | 'error' | 'pendiente'
export async function GET(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const transaccionId = searchParams.get('transaccion_id')
  const clienteId = searchParams.get('cliente_id')
  const desde = searchParams.get('desde')
  if (!transaccionId && !clienteId) return NextResponse.json({ ok: false, mensaje: 'Falta transaccion_id o cliente_id' }, { status: 400 })

  let q = supabase.from('whatsapp_envios')
    .select('exito, error, creado_en')
    .eq('tipo', 'ticket')
    .order('creado_en', { ascending: false })
    .limit(5)
  if (transaccionId) q = q.eq('transaccion_id', transaccionId)
  else {
    q = q.eq('cliente_id', clienteId).is('transaccion_id', null)
    if (desde) q = q.gte('creado_en', desde)
  }
  const { data, error } = await q
  if (error) return NextResponse.json({ ok: false, mensaje: error.message }, { status: 500 })

  const filas = data || []
  if (filas.some(f => f.exito)) return NextResponse.json({ ok: true, estado: 'ok' })
  if (filas.length) return NextResponse.json({ ok: true, estado: 'error', error: filas[0].error || null })
  return NextResponse.json({ ok: true, estado: 'pendiente' })
}
