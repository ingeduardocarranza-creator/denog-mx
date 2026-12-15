import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { enviarAvisoLlegue } from '@/lib/whatsapp/enviarAvisosDomicilio'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// POST { id } — botón manual "Ya llegué": manda el aviso 2 sin esperar al GPS.
export async function POST(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { id } = await req.json()
    if (!id) return NextResponse.json({ ok: false, mensaje: 'Falta el domicilio' })
    const r = await enviarAvisoLlegue(supabase, { domicilioId: id })
    return NextResponse.json(r)
  } catch {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}
