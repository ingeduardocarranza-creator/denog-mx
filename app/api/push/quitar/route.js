import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirSesion } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// Al cerrar sesión en la app: ese teléfono deja de recibir avisos de esa cuenta.
export async function POST(req) {
  const sesion = requerirSesion(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { token } = await req.json().catch(() => ({}))
  if (typeof token !== 'string') return NextResponse.json({ ok: false, mensaje: 'Falta token' }, { status: 400 })
  await supabase.from('push_tokens')
    .update({ activo: false, actualizado_en: new Date().toISOString() })
    .eq('token', token).eq('usuario_id', sesion.id)
  return NextResponse.json({ ok: true })
}
