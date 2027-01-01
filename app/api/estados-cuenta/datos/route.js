import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { cargarPantalla } from '@/lib/estadosCuenta/pantalla'

export const maxDuration = 60

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// GET ?entrega_id=...                 -> todos los clientes de esa entrega
// GET ?entrega_id=...&cliente_id=...  -> solo ese (después de corregirle algo)
// GET ?cliente_id=...                 -> ese cliente en su última entrega
export async function GET(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const entregaId = searchParams.get('entrega_id')
  const clienteId = searchParams.get('cliente_id')
  if (!entregaId && !clienteId) return NextResponse.json({ ok: false, mensaje: 'Falta la entrega o el cliente' }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, ...await cargarPantalla(supabase, { entregaId, clienteId }) })
  } catch (e) {
    console.error('[estados-cuenta/datos] error:', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudieron leer las cuentas. Intenta otra vez.' }, { status: 500 })
  }
}
