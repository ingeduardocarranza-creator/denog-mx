import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { TIPO_ANTICIPO_TIENDA, totalApartado, saldoApartado } from '@/lib/pos/apartadosUtils'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const pesos = (n) => `$${Number(n).toLocaleString('es-MX')}`
const no = (mensaje, status) => NextResponse.json({ ok: false, mensaje }, status ? { status } : undefined)

// Una sola transferencia que paga el pedido y uno o varios apartados.
// Nace un pago por cada parte, todos con el mismo pendiente_id. Se insertan en
// UNA instrucción: o entran todos o no entra ninguno, nunca a medias.
//
// body: { pendiente_id, cliente_id, entrega_id, a_favor, confirmar_duplicado,
//         partes: [{ tipo: 'pedido', monto } | { tipo: 'apartado', apartado_id, monto }] }
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return no('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  const { pendiente_id, cliente_id, entrega_id, partes, a_favor, confirmar_duplicado } = await req.json()

  if (!pendiente_id || !cliente_id || !Array.isArray(partes) || !partes.length) return no('Faltan datos para repartir la transferencia')
  if (partes.some(p => !['pedido', 'apartado'].includes(p.tipo) || !(Number(p.monto) > 0))) return no('Hay un monto que no es válido')
  const sobra = r2(a_favor)
  if (sobra < 0) return no('Hay un monto que no es válido')

  // El comprobante tiene que existir y seguir sin pago: dos toques seguidos no
  // deben aplicar el mismo dinero dos veces.
  const [comp, ya] = await Promise.all([
    supabase.from('pendientes').select('id, creado_en, tipo').eq('id', pendiente_id).maybeSingle(),
    supabase.from('pagos').select('id').eq('pendiente_id', pendiente_id).limit(1),
  ])
  if (comp.error || ya.error) return no((comp.error || ya.error).message)
  if (!comp.data || comp.data.tipo !== 'comprobante') return no('Ese comprobante no existe')
  if (ya.data.length) return no('Esta transferencia ya está aplicada')

  // Lo que va a la entrega: la parte del pedido más lo que quede a favor.
  const alPedido = r2(partes.filter(p => p.tipo === 'pedido').reduce((s, p) => s + Number(p.monto), 0) + sobra)
  if (alPedido > 0) {
    if (!entrega_id) return no('Falta la entrega')
    const { data, error } = await supabase.from('pedidos').select('id').eq('cliente_id', cliente_id).eq('entrega_id', entrega_id).limit(1)
    if (error) return no(error.message)
    if (!data.length) return no('Esta persona no tiene pedido en esta entrega, no hay dónde dejar ese dinero')
  }

  // Cada apartado: que sea suyo, que siga apartado y que no se pase del saldo.
  const deApartado = partes.filter(p => p.tipo === 'apartado')
  const ids = deApartado.map(p => p.apartado_id)
  if (new Set(ids).size !== ids.length) return no('Un apartado viene repetido')
  if (ids.length) {
    const [aps, pags] = await Promise.all([
      supabase.from('apartados_tienda').select('id, cliente_id, nombre_producto, cantidad, precio_unitario, estado').in('id', ids),
      supabase.from('pagos').select('apartado_id, monto').neq('tipo', 'Envío').in('apartado_id', ids),
    ])
    if (aps.error || pags.error) return no((aps.error || pags.error).message)
    for (const p of deApartado) {
      const a = aps.data.find(x => x.id === p.apartado_id)
      if (!a || a.cliente_id !== cliente_id) return no('Uno de los apartados no es de esta persona')
      if (a.estado !== 'apartado') return no(`"${a.nombre_producto}" ya está ${a.estado}`)
      const saldo = saldoApartado(a, pags.data)
      if (Number(p.monto) > saldo + 0.01) return no(`"${a.nombre_producto}" solo debe ${pesos(saldo)} de ${pesos(totalApartado(a))}`)
    }
  }

  const creado_en = comp.data.creado_en
  const base = { cliente_id, metodo: 'Transferencia', vendedor_id: sesion.id, pendiente_id, creado_en }
  const filas = [
    ...(alPedido > 0 ? [{ ...base, entrega_id, apartado_id: null, tipo: 'Anticipo', monto: alPedido }] : []),
    ...deApartado.map(p => ({ ...base, entrega_id: null, apartado_id: p.apartado_id, tipo: TIPO_ANTICIPO_TIENDA, monto: r2(p.monto) })),
  ]

  // Mismo aviso de Anticipos: un pago igual ese día puede ser el mismo dinero
  // capturado a mano. No bloquea, pide confirmar.
  if (!confirmar_duplicado) {
    const dia = String(creado_en).slice(0, 10)
    const total = r2(filas.reduce((s, f) => s + f.monto, 0))
    const { data: gemelos, error } = await supabase.from('pagos').select('id, monto')
      .eq('cliente_id', cliente_id).in('monto', [...new Set([total, ...filas.map(f => f.monto)])])
      .gte('creado_en', `${dia}T00:00:00`).lte('creado_en', `${dia}T23:59:59`)
    if (error) return no(error.message)
    if (gemelos.length) {
      return NextResponse.json({
        ok: false, requiere_confirmacion: true,
        mensaje: `Este cliente ya tiene un pago de ${pesos(gemelos[0].monto)} el mismo día. Confirma si de verdad es otro dinero.`,
      })
    }
  }

  const { error } = await supabase.from('pagos').insert(filas)
  if (error) return no(error.message)

  const { error: eCierre } = await supabase.from('pendientes')
    .update({ estado: 'resuelto', resuelto_por: sesion.id, resuelto_en: new Date().toISOString() })
    .eq('id', pendiente_id)
  // El dinero ya entró y el comprobante ya no sale en la bandeja (tiene pago).
  if (eCierre) console.error('repartir: no se cerró el comprobante', pendiente_id, eCierre.message)
  return NextResponse.json({ ok: true, pagos: filas.length })
}
