import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { TIPO_ANTICIPO_TIENDA } from '@/lib/pos/apartadosUtils'
import { leerCuentas, pesos } from '@/lib/anticipos/servidor'
import { r2, suma } from '@/lib/anticipos/reparto'

const no = (mensaje, status) => NextResponse.json({ ok: false, mensaje }, status ? { status } : undefined)

// Pasa a otra entrega o a un apartado el dinero que a un cliente le quedó a
// favor en una entrega. No crea dinero: mueve el anticipo, o lo parte en dos
// con su misma fecha, método, comprobante y quien lo recibió.
//
// body: { cliente_id, entrega_id, partes: [{ cuenta, monto }] }
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return no('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  const { cliente_id, entrega_id, partes } = await req.json()
  if (!cliente_id || !entrega_id || !Array.isArray(partes) || !partes.length || partes.some(p => !p.cuenta || !(Number(p.monto) > 0))) {
    return no('Faltan datos para pasar el dinero')
  }
  if (new Set(partes.map(p => p.cuenta)).size !== partes.length) return no('Una cuenta viene repetida')

  const [{ cuentas }, pags] = await Promise.all([
    leerCuentas(supabase, { clientes: [cliente_id] }),
    supabase.from('pagos').select('*').eq('cliente_id', cliente_id).eq('entrega_id', entrega_id).order('creado_en', { ascending: false }),
  ])
  if (pags.error) return no(pags.error.message)
  const suyas = cuentas[cliente_id] || []
  const tiene = Math.max(0, -(suyas.find(c => c.id === entrega_id)?.saldo || 0)), pedido = suma(partes, p => p.monto)
  if (pedido > tiene + 0.01) return no(`Solo tiene ${pesos(tiene)} a favor en esta entrega`)
  const destinos = {}
  for (const p of partes) {
    const c = suyas.find(x => x.id === p.cuenta && x.id !== entrega_id)
    if (!c) return no('Una de las cuentas ya no está o no es de esta persona')
    if (Number(p.monto) > c.saldo + 0.01) return no(`Ahí solo debe ${pesos(Math.max(0, c.saldo))}`)
    destinos[c.id] = c.tipo === 'entrega' ? { entrega_id: c.id, apartado_id: null, tipo: 'Anticipo' } : { entrega_id: null, apartado_id: c.id, tipo: TIPO_ANTICIPO_TIENDA }
  }

  // Sólo se mueven anticipos; un cobro de mostrador o un envío no se tocan.
  const movibles = pags.data.filter(p => p.tipo === 'Anticipo').map(p => ({ ...p, monto: r2(p.monto) }))
  if (suma(movibles, p => p.monto) + 0.01 < pedido) return no('Ese dinero a favor no viene de un anticipo, revísalo a mano')

  for (const parte of partes) {
    let falta = r2(parte.monto)
    for (const p of movibles) {
      if (falta <= 0) break
      if (p.monto <= 0) continue
      const usar = r2(Math.min(p.monto, falta))
      const queda = r2(p.monto - usar)
      const destino = destinos[parte.cuenta]
      if (queda <= 0) {
        const { error } = await supabase.from('pagos').update(destino).eq('id', p.id)
        if (error) return no(error.message)
      } else {
        const { error: e1 } = await supabase.from('pagos').update({ monto: queda }).eq('id', p.id)
        if (e1) return no(e1.message)
        const { error: e2 } = await supabase.from('pagos').insert({
          ...destino, cliente_id, monto: usar, metodo: p.metodo, creado_en: p.creado_en, vendedor_id: p.vendedor_id,
          pendiente_id: p.pendiente_id || null, transaccion_id: p.transaccion_id || null,
        })
        if (e2) {
          // Que no se pierda dinero a medias: el anticipo regresa a como estaba.
          await supabase.from('pagos').update({ monto: p.monto }).eq('id', p.id)
          return no(e2.message)
        }
      }
      p.monto = queda
      falta = r2(falta - usar)
    }
  }
  return NextResponse.json({ ok: true })
}
