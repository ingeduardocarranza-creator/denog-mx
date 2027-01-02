import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { leerPorEnviar, leerRegistrados } from '@/lib/enviosForaneos/leer'

// Todo lo que pinta /admin/envios-foraneos. Solo lee.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  try {
    const [clientes, envios] = await Promise.all([leerPorEnviar(supabase), leerRegistrados(supabase)])
    return NextResponse.json({ ok: true, admin: sesion.rol === 'admin', clientes, envios })
  } catch (e) { return NextResponse.json({ ok: false, mensaje: e.message }) }
}
