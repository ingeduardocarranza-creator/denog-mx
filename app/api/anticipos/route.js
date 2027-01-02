import { NextResponse } from 'next/server'
import { requerirAdmin, requerirDuenoOStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { cancelar, pesos, reabrir, registrar } from '@/lib/anticipos/servidor'

export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const cliente_id = searchParams.get('cliente_id')
  const sesionGet = requerirDuenoOStaff(req, cliente_id)
  if (!sesionGet) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesionGet)

  let query = supabase
    .from('pagos')
    .select('id, cliente_id, entrega_id, monto, metodo, tipo, creado_en, clientes!pagos_cliente_id_fkey(nombre)')
    .eq('tipo', 'Anticipo')
    .order('creado_en', { ascending: false })

  if (cliente_id) query = query.eq('cliente_id', cliente_id)

  const { data, error } = await query
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, anticipos: data })
}

// Registra dinero: un abono a mano o una transferencia de WhatsApp, en una o
// varias cuentas de la misma persona. Las reglas están en lib/anticipos/servidor.js.
// body: { cliente_id, partes: [{ cuenta, monto }], a_favor?: { cuenta, monto }, confirmar?,
//         pendiente_id }  o bien  { ..., metodo, fecha, mostrador }
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'Solo admin' }, { status: 403 })
  try {
    const r = await registrar(supabaseConSesion(sesion), sesion, await req.json())
    if (r.confirmar) return NextResponse.json({ ok: false, requiere_confirmacion: true, mensaje: r.confirmar })
    return NextResponse.json(r.mal ? { ok: false, mensaje: r.mal } : { ok: true, pagos: r.pagos })
  } catch (e) {
    console.error('[anticipos]', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudo registrar. Actualiza y revisa antes de intentar otra vez.' })
  }
}

// Cancela un pago con su motivo. Queda en pagos_cancelados.
export async function DELETE(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'Solo admin' }, { status: 403 })
  const supabase = supabaseConSesion(sesion)
  const { id, motivo } = await req.json()
  if (!id) return NextResponse.json({ ok: false, mensaje: 'ID requerido' })
  if (!String(motivo || '').trim()) return NextResponse.json({ ok: false, mensaje: 'Escribe por qué lo cancelas' })

  const { data: pago } = await supabase.from('pagos').select('*').eq('id', id).maybeSingle()
  if (!pago) return NextResponse.json({ ok: false, mensaje: 'Ese pago ya no está. Actualiza la pantalla.' })
  const mal = await cancelar(supabase, sesion, [pago], String(motivo).trim())
  if (mal) return NextResponse.json({ ok: false, mensaje: mal })

  // El comprobante que lo originó vuelve a la lista. Si la transferencia se
  // repartió y otra parte sigue aplicada no vuelve: se aplicaría completa otra
  // vez. Se avisa para acomodar esa parte a mano.
  if (pago.pendiente_id) {
    const { data: otras } = await supabase.from('pagos').select('id').eq('pendiente_id', pago.pendiente_id).limit(1)
    if (otras?.length) return NextResponse.json({ ok: true, aviso: `Era una parte de una transferencia repartida. Quedan ${pesos(pago.monto)} por acomodar: abónalos a mano donde vayan.` })
    await reabrir(supabase, pago.pendiente_id)
  }
  return NextResponse.json({ ok: true })
}
