import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { TIPO_ANTICIPO_TIENDA, saldoApartado } from '@/lib/pos/apartadosUtils'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const pesos = (n) => `$${Number(n).toLocaleString('es-MX')}`
const no = (mensaje, status) => NextResponse.json({ ok: false, mensaje }, status ? { status } : undefined)
const suma = (filas, campo) => (filas || []).reduce((s, x) => s + (Number(x[campo]) || 0), 0)

// Los mismos que no se cobran en /api/anticipos/entrega: "a favor" tiene que
// salir igual aquí que en la pantalla (mercancía + envíos contra todo lo pagado).
const NO_COBRABLES = ['cancelado', 'no_llego', 'pendiente', 'descartado']

// Pasa a un apartado el dinero que a un cliente le quedó a favor en una
// entrega. No crea dinero: mueve el anticipo, o lo parte en dos con su misma
// fecha, método, comprobante y quien lo recibió.
//
// body: { cliente_id, entrega_id, partes: [{ apartado_id, monto }] }
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return no('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  const { cliente_id, entrega_id, partes } = await req.json()
  if (!cliente_id || !entrega_id || !Array.isArray(partes) || !partes.length || partes.some(p => !p.apartado_id || !(Number(p.monto) > 0))) {
    return no('Faltan datos para pasar el dinero')
  }
  const ids = partes.map(p => p.apartado_id)
  if (new Set(ids).size !== ids.length) return no('Un apartado viene repetido')

  const [peds, pags, doms, fors, aps, pagsAp] = await Promise.all([
    supabase.from('pedidos').select('precio_venta, estado').eq('cliente_id', cliente_id).eq('entrega_id', entrega_id).eq('pendiente_aprobacion', false),
    supabase.from('pagos').select('*').eq('cliente_id', cliente_id).eq('entrega_id', entrega_id).order('creado_en', { ascending: false }),
    supabase.from('domicilios').select('costo_envio, entrega_ids').eq('cliente_id', cliente_id).neq('estado', 'cancelado'),
    supabase.from('envios_foraneos').select('costo_envio, entrega_ids').eq('cliente_id', cliente_id).in('estado', ['aprobado', 'notificado']),
    supabase.from('apartados_tienda').select('id, cliente_id, nombre_producto, cantidad, precio_unitario, estado').in('id', ids),
    supabase.from('pagos').select('apartado_id, monto').neq('tipo', 'Envío').in('apartado_id', ids),
  ])
  const falla = [peds, pags, doms, fors, aps, pagsAp].find(x => x.error)
  if (falla) return no(falla.error.message)

  const deEsta = (filas) => filas.filter(x => (x.entrega_ids || [])[0] === entrega_id)
  const debe = suma(peds.data.filter(p => !NO_COBRABLES.includes((p.estado || '').toLowerCase())), 'precio_venta')
    + suma(deEsta(doms.data), 'costo_envio') + suma(deEsta(fors.data), 'costo_envio')
  const aFavor = r2(suma(pags.data, 'monto') - debe)
  const pedido = r2(suma(partes, 'monto'))
  if (pedido > aFavor + 0.01) return no(`Solo tiene ${pesos(Math.max(0, aFavor))} a favor en esta entrega`)

  for (const p of partes) {
    const a = aps.data.find(x => x.id === p.apartado_id)
    if (!a || a.cliente_id !== cliente_id) return no('Uno de los apartados no es de esta persona')
    if (a.estado !== 'apartado') return no(`"${a.nombre_producto}" ya está ${a.estado}`)
    const saldo = saldoApartado(a, pagsAp.data)
    if (Number(p.monto) > saldo + 0.01) return no(`"${a.nombre_producto}" solo debe ${pesos(saldo)}`)
  }

  // Sólo se mueven anticipos; un cobro de mostrador o un envío no se tocan.
  const movibles = pags.data.filter(p => p.tipo === 'Anticipo').map(p => ({ ...p, monto: r2(p.monto) }))
  if (r2(suma(movibles, 'monto')) + 0.01 < pedido) return no('Ese dinero a favor no viene de un anticipo, revísalo a mano')

  for (const parte of partes) {
    let falta = r2(parte.monto)
    for (const p of movibles) {
      if (falta <= 0) break
      if (p.monto <= 0) continue
      const usar = r2(Math.min(p.monto, falta))
      const queda = r2(p.monto - usar)
      const destino = { entrega_id: null, apartado_id: parte.apartado_id, tipo: TIPO_ANTICIPO_TIENDA }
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
