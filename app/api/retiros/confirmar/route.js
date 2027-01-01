import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { cajaEn, quienAutoriza } from '@/lib/caja/retiros'

export async function POST(req) {
  // Autoriza quien tenía la caja cuando se sacó el dinero, para que esté
  // consciente de que se lo retiraron. Un admin solo puede hacerlo cuando no
  // había nadie en caja o cuando ese turno ya se cerró. Sacar dinero (crear el
  // retiro) sigue siendo exclusivo de admin.
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { id } = await req.json()
  const { data: retiro, error: errBusca } = await supabase
    .from('retiros_caja')
    .select('admin_id, estado, creado_en')
    .eq('id', id)
    .single()
  if (errBusca) return NextResponse.json({ ok: false, mensaje: errBusca.message })
  if (!retiro) return NextResponse.json({ ok: false, mensaje: 'Retiro no encontrado' })
  if (retiro.estado === 'confirmado') return NextResponse.json({ ok: false, mensaje: 'Ese retiro ya estaba confirmado.' })

  let toca
  try { toca = await quienAutoriza(supabase, retiro, await cajaEn(supabase)) } catch (e) { return NextResponse.json({ ok: false, mensaje: e.message }) }
  const esMio = toca && String(toca.id) === String(sesion.id)
  if (!esMio && !(sesion.rol === 'admin' && !toca?.sigue)) {
    return NextResponse.json({ ok: false, mensaje: toca ? `Lo tiene que autorizar ${toca.nombre}, que tiene la caja.` : 'Este retiro lo confirma un admin.' }, { status: 403 })
  }

  const { error } = await supabase
    .from('retiros_caja')
    .update({ estado: 'confirmado', confirmado_en: new Date().toISOString(), confirmado_por: sesion.id })
    .eq('id', id)
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true })
}
