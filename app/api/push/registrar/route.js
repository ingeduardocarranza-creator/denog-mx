import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirSesion } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// La app guarda aquí el token de avisos del teléfono al iniciar sesión.
// Un mismo teléfono pasa al último usuario que inició sesión en él.
export async function POST(req) {
  const sesion = requerirSesion(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { token, plataforma } = await req.json().catch(() => ({}))
  if (typeof token !== 'string' || !/^Expo(nent)?PushToken\[.+\]$/.test(token)) {
    return NextResponse.json({ ok: false, mensaje: 'Token inválido' }, { status: 400 })
  }
  const { error } = await supabase.from('push_tokens').upsert({
    token, usuario_id: sesion.id, rol: sesion.rol, plataforma: plataforma || null,
    activo: true, ultimo_error: null, actualizado_en: new Date().toISOString(),
  }, { onConflict: 'token' })
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true })
}
