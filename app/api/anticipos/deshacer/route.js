import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { cancelar, reabrir } from '@/lib/anticipos/servidor'

// Regresa a la lista transferencias que se acaban de aplicar. Solo si siguen
// tal como quedaron: si alguien ya movió o canceló parte de ese dinero, no se
// toca. body: { transferencias: [{ pendiente_id, pagos: [id] }] }
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'Solo admin' }, { status: 403 })
  const supabase = supabaseConSesion(sesion)
  const { transferencias } = await req.json()
  if (!Array.isArray(transferencias) || !transferencias.length || transferencias.length > 200) return NextResponse.json({ ok: false, mensaje: 'Nada que deshacer' })

  const deshacer = async t => {
    const { data, error } = await supabase.from('pagos').select('*').eq('pendiente_id', t.pendiente_id)
    const ids = new Set(t.pagos || [])
    if (error || !data.length || data.length !== ids.size || data.some(p => !ids.has(p.id))) return false
    const mal = await cancelar(supabase, sesion, data, 'Se deshizo al momento de aplicarla')
    if (mal) { console.error('[anticipos deshacer]', t.pendiente_id, mal); return false }
    const r = await reabrir(supabase, t.pendiente_id)
    if (r.error) console.error('[anticipos deshacer] no volvió a la lista', t.pendiente_id, r.error.message)
    return true
  }
  let hechas = 0
  for (let i = 0; i < transferencias.length; i += 5) hechas += (await Promise.all(transferencias.slice(i, i + 5).map(deshacer))).filter(Boolean).length
  const faltan = transferencias.length - hechas
  return NextResponse.json({ ok: !faltan, hechas, mensaje: faltan ? `${faltan} no se ${faltan === 1 ? 'pudo' : 'pudieron'} deshacer porque ya cambiaron. Revísalas en Ya aplicadas.` : undefined })
}
