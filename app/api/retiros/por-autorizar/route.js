import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { pendientes } from '@/lib/caja/retiros'

// Los retiros que se hicieron de MI caja y no he autorizado. Es lo que enseña el
// punto de venta: antes salía cualquier pendiente, de cualquier día y a
// cualquiera, y un retiro viejo tapaba al nuevo.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const l = await pendientes(supabaseConSesion(sesion))
    return NextResponse.json({ ok: true, retiros: l.filter(r => r.autoriza && String(r.autoriza.id) === String(sesion.id)) })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e.message }, { status: 500 })
  }
}
