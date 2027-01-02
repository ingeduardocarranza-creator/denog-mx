import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirDueno } from '@/lib/auth/session'
import { verClave } from '@/lib/clientes/claves'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// La contraseña de un cliente. Solo el dueño (Lalo): ni colaboradores ni los
// otros administradores.
export async function GET(req) {
  if (!requerirDueno(req)) return NextResponse.json({ ok: false, mensaje: 'Solo el dueño puede ver contraseñas' }, { status: 403 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ ok: false, mensaje: 'Falta el cliente' }, { status: 400 })
  const { data: c, error } = await supabase.from('clientes').select('id, usuario, telefono, password_hash').eq('id', id).eq('rol', 'cliente').maybeSingle()
  if (error || !c) return NextResponse.json({ ok: false, mensaje: 'No se encontró al cliente' }, { status: 404 })
  return NextResponse.json({ ok: true, clave: await verClave(supabase, c) }, { headers: { 'Cache-Control': 'no-store' } })
}
