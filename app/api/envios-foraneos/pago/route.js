import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { METODOS, SALIO, r2 } from '@/lib/enviosForaneos/cuentas'
import { leerRegistrados } from '@/lib/enviosForaneos/leer'

// ¿Mandó un comprobante que nadie ha aplicado? Si es el de este envío, hay que
// aplicarlo en Anticipos; capturarlo también aquí lo contaría dos veces.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { data, error } = await supabase.from('pendientes').select('id').eq('tipo', 'comprobante').in('estado', ['nuevo', 'visto'])
    .eq('cliente_id', new URL(req.url).searchParams.get('cliente_id'))
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  const ids = (data || []).map(x => x.id)
  const { data: ya } = ids.length ? await supabase.from('pagos').select('pendiente_id').in('pendiente_id', ids) : { data: [] }
  const usados = new Set((ya || []).map(p => p.pendiente_id))
  return NextResponse.json({ ok: true, comprobantes: ids.filter(id => !usados.has(id)).length })
}

// Pago de un envío que ya salió. Entra a la caja como cualquier cobro, con tipo
// 'Envío Foráneo' para que no abone a la mercancía.
export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { id, monto, metodo } = await req.json()
  const m = r2(monto)
  if (!(m > 0)) return NextResponse.json({ ok: false, mensaje: 'Escribe cuánto pagó.' })
  if (!METODOS.includes(metodo)) return NextResponse.json({ ok: false, mensaje: 'Elige cómo pagó.' })
  try {
    const { data: fila } = await supabase.from('envios_foraneos').select('cliente_id, entrega_ids, estado').eq('id', id).single()
    if (!fila || !SALIO.includes(fila.estado)) return NextResponse.json({ ok: false, mensaje: 'Ese envío no está aprobado.' })
    const e = (await leerRegistrados(supabase)).find(x => x.id === id)
    if (m > e.falta + 0.005) return NextResponse.json({ ok: false, mensaje: e.falta ? `De este envío solo faltan $${e.falta.toLocaleString('es-MX')}.` : 'Este envío ya está pagado.' })
    const { error } = await supabase.from('pagos').insert({
      cliente_id: fila.cliente_id, entrega_id: (fila.entrega_ids || [])[0] || null, monto: m, metodo,
      tipo: 'Envío Foráneo', envio_foraneo_id: id, vendedor_id: sesion.id,
    })
    if (error) return NextResponse.json({ ok: false, mensaje: error.message })
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ ok: false, mensaje: e.message }) }
}
