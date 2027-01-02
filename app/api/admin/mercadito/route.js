import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { comoRecibe } from '@/lib/mercadito/recibir'

const error400 = mensaje => NextResponse.json({ ok: false, mensaje })

// Todos los pedidos abiertos y los últimos 200 cerrados, con foto, lo apartado y lo pagado.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)

  const CAMPOS = 'id, folio, cliente_id, invitado_nombre, invitado_telefono, items, faltantes, estado, motivo_cancelacion, historial, notas_internas, creado_en, actualizado_en, confirmado_en, domicilio_id, clientes(nombre, telefono), domicilios(fecha_preferida, estado)'
  const [abiertos, cerrados] = await Promise.all([
    supabase.from('pedidos_mercadito').select(CAMPOS).not('estado', 'in', '("entregado","cancelado")').order('creado_en'),
    supabase.from('pedidos_mercadito').select(CAMPOS).in('estado', ['entregado', 'cancelado']).order('actualizado_en', { ascending: false }).limit(200),
  ])
  if (abiertos.error || cerrados.error) return error400((abiertos.error || cerrados.error).message)
  const pedidos = [...(abiertos.data || []), ...(cerrados.data || [])]

  const ids = pedidos.map(p => p.id)
  const prodIds = [...new Set(pedidos.flatMap(p => [...(p.items || []), ...(p.faltantes || [])]).map(i => i.producto_id).filter(Boolean))]
  const [prods, aps] = await Promise.all([
    prodIds.length ? supabase.from('productos_tienda').select('id, imagen_url, stock').in('id', prodIds) : { data: [] },
    ids.length ? supabase.from('apartados_tienda').select('id, pedido_mercadito_id, estado, cantidad, precio_unitario').in('pedido_mercadito_id', ids) : { data: [] },
  ])
  const apartados = aps.data || []
  const [pagosAp, pagosPed] = await Promise.all([
    apartados.length ? supabase.from('pagos').select('apartado_id, monto').neq('tipo', 'Envío').in('apartado_id', apartados.map(a => a.id)) : { data: [] },
    ids.length ? supabase.from('pagos').select('pedido_mercadito_id, monto').in('pedido_mercadito_id', ids) : { data: [] },
  ])
  if (prods.error || aps.error || pagosAp.error || pagosPed.error) return error400('No se pudieron leer los pedidos. Intenta otra vez.')

  const prod = Object.fromEntries((prods.data || []).map(p => [p.id, p]))
  const conFoto = l => (l || []).map(i => ({ ...i, imagen_url: prod[i.producto_id]?.imagen_url || null, quedan: Number(prod[i.producto_id]?.stock) || 0 }))
  const pedidoDe = Object.fromEntries(apartados.map(a => [a.id, a.pedido_mercadito_id]))
  const pagado = {}
  for (const g of pagosAp.data || []) pagado[pedidoDe[g.apartado_id]] = (pagado[pedidoDe[g.apartado_id]] || 0) + (Number(g.monto) || 0)
  for (const g of pagosPed.data || []) pagado[g.pedido_mercadito_id] = (pagado[g.pedido_mercadito_id] || 0) + (Number(g.monto) || 0)

  return NextResponse.json({
    ok: true,
    pedidos: pedidos.map(({ clientes, domicilios, ...p }) => ({
      ...p,
      nombre: clientes?.nombre || p.invitado_nombre || 'Cliente',
      telefono: clientes?.telefono || p.invitado_telefono || '',
      recibir: comoRecibe(p.historial),
      domicilio: domicilios || null,
      items: conFoto(p.items), faltantes: conFoto(p.faltantes),
      pagado: pagado[p.id] || 0,
      vivos: apartados.filter(a => a.pedido_mercadito_id === p.id && a.estado === 'apartado').length,
    })),
  })
}

// { accion: 'confirmar' | 'cancelar' | 'devolver' | 'nota', id, ... }
// Todo se decide y se mueve en la base (db/migrations/2027-01-02_mercadito_confirmar.sql).
export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { accion, id, cantidades, motivo, texto } = await req.json()
  if (!id) return error400('Falta el pedido')
  const quien = { p_por: sesion.id, p_nombre: sesion.nombre || null }

  if (accion === 'confirmar') {
    const limpias = {}
    for (const [k, v] of Object.entries(cantidades || {})) {
      const n = Number(v)
      if (!Number.isInteger(n) || n < 0) return error400('Revisa las cantidades')
      limpias[k] = n
    }
    const { data, error } = await supabase.rpc('mercadito_confirmar', { p_id: id, p_cantidades: limpias, ...quien })
    if (error) return error400(error.message)
    return NextResponse.json({ ok: true, ...data })
  }

  if (accion === 'cancelar') {
    const { error } = await supabase.rpc('mercadito_cancelar', { p_id: id, p_motivo: String(motivo || '').trim() || 'El cliente ya no lo quiso', ...quien })
    return error ? error400(error.message) : NextResponse.json({ ok: true })
  }

  // Ya estaba apartado y no se lo va a llevar: las piezas regresan a la venta.
  // Con dinero de por medio se resuelve en Apartados, donde se ve cada pago.
  if (accion === 'devolver') {
    const { data: aps, error } = await supabase.from('apartados_tienda').select('id').eq('pedido_mercadito_id', id).eq('estado', 'apartado')
    if (error) return error400(error.message)
    if (!aps?.length) return error400('Este pedido ya no tiene nada apartado')
    const { count, error: e2 } = await supabase.from('pagos').select('id', { count: 'exact', head: true }).in('apartado_id', aps.map(a => a.id))
    if (e2) return error400(e2.message)
    if (count) return error400('Ya dejó dinero para este apartado. Un administrador lo libera en Apartados.')
    for (const a of aps) {
      const { error: e3 } = await supabase.rpc('liberar_apartado', { p_id: a.id, p_por: sesion.id })
      if (e3) return error400(e3.message)
    }
    return NextResponse.json({ ok: true })
  }

  if (accion === 'nota') {
    const limpio = String(texto || '').trim().slice(0, 500)
    if (!limpio) return error400('Escribe la nota')
    const { data: p, error } = await supabase.from('pedidos_mercadito').select('notas_internas').eq('id', id).single()
    if (error) return error400(error.message)
    const notas = [...(p.notas_internas || []), { ts: new Date().toISOString(), author_id: sesion.id, author_nombre: sesion.nombre || null, text: limpio }]
    const { error: e2 } = await supabase.from('pedidos_mercadito').update({ notas_internas: notas }).eq('id', id)
    return e2 ? error400(e2.message) : NextResponse.json({ ok: true })
  }
  return NextResponse.json({ ok: false, mensaje: 'Acción desconocida' }, { status: 400 })
}
