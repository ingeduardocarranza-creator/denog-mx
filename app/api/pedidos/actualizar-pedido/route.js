import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'

// Solo se guarda lo que viene en la petición. Antes, lo que NO venía se
// borraba: editar un artículo desde Entregas o Estados de cuenta le quitaba la
// foto, el tipo de bolsa y la marca de frágil.
const CAMPOS = ['cliente_id', 'entrega_id', 'descripcion', 'lugar_compra', 'cantidad', 'fecha_compra', 'precio_usd', 'tipo_cambio',
  'impuesto_pct', 'costo_mxn', 'precio_venta', 'utilidad', 'notas', 'estado', 'vendedor_id', 'categoria', 'apartado_fragil',
  'imagen_url', 'tipo_empaque', 'pendiente_aprobacion']
// Lo que no está en la mano no se cobra ni se entrega (igual que actualizar-estado).
const NO_EN_MANO = ['Cancelado', 'no_llego', 'pendiente', 'descartado']
const DINERO = ['cantidad', 'precio_venta', 'precio_usd', 'costo_mxn']
const horaLocal = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Hermosillo' }).replace(' ', 'T')
const fallo = mensaje => NextResponse.json({ ok: false, mensaje })

// PUT { id, ...campos a cambiar, visto?: { cantidad, precio_venta, precio_usd, costo_mxn } }
export async function PUT(req) {
  const sesionPut = requerirStaff(req)
  if (!sesionPut) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesionPut)
  const body = await req.json().catch(() => ({}))
  const { id, visto, devuelto, devuelto_motivo, reembolso_usd, reembolso_en } = body
  if (!id) return fallo('ID requerido')

  // Un campo vacío es "sin dato", no un texto vacío: la base rechaza '' en
  // números, fechas e ids, y por eso a veces no dejaba guardar.
  const cambios = {}
  for (const k of CAMPOS) if (body[k] !== undefined) cambios[k] = body[k] === '' ? null : body[k]
  if ('apartado_fragil' in cambios) cambios.apartado_fragil = !!cambios.apartado_fragil
  if (cambios.estado === null) delete cambios.estado
  if ('cantidad' in cambios) {
    cambios.cantidad = Number(cambios.cantidad)
    if (!Number.isInteger(cambios.cantidad) || cambios.cantidad < 1) return fallo('Las piezas deben ser un número entero, de 1 en adelante.')
  }

  const { data: actual, error: errLeer } = await supabase.from('pedidos').select('*').eq('id', id).maybeSingle()
  if (errLeer) return fallo(errLeer.message)
  if (!actual) return fallo('Ese artículo ya no existe.')
  if (visto && DINERO.some(k => k in cambios) && DINERO.some(k => k in visto && Number(visto[k] ?? -1) !== Number(actual[k] ?? -1))) {
    return fallo('Alguien cambió las piezas o el precio de este artículo mientras lo editabas. Ciérralo y ábrelo otra vez.')
  }

  const queda = { ...actual, ...cambios }
  const entregando = cambios.estado === 'Entregado' && actual.estado !== 'Entregado'
  // No permitir marcar como Entregado si el cliente aún tiene saldo pendiente en esa entrega
  if (entregando && queda.cliente_id && queda.entrega_id) {
    const de = tabla => supabase.from(tabla)
    const [{ data: peds, error: e1 }, { data: pagos, error: e2 }] = await Promise.all([
      de('pedidos').select('id, precio_venta, estado').eq('cliente_id', queda.cliente_id).eq('entrega_id', queda.entrega_id).eq('pendiente_aprobacion', false),
      de('pagos').select('monto').eq('cliente_id', queda.cliente_id).eq('entrega_id', queda.entrega_id),
    ])
    if (e1 || e2) return fallo((e1 || e2).message)
    const suma = (l, k) => l.reduce((s, x) => s + (Number(x[k]) || 0), 0)
    const otros = peds.filter(p => p.id !== id && !NO_EN_MANO.includes(p.estado))
    const saldo = suma(otros, 'precio_venta') + (Number(queda.precio_venta) || 0) - suma(pagos, 'monto')
    if (saldo > 0.5) return fallo(`No se puede marcar como Entregado: el cliente tiene un saldo pendiente de $${saldo.toFixed(2)} en esta entrega.`)
  }
  // El día y quién lo entregó, igual que cuando se cobra en el punto de venta.
  if (entregando) Object.assign(cambios, { entregado_en: horaLocal(), entregado_por: sesionPut.nombre || null })
  else if (cambios.estado && cambios.estado !== 'Entregado' && actual.estado === 'Entregado') Object.assign(cambios, { entregado_en: null, entregado_por: null })

  // Ya empacado y con otras piezas, o en otra entrega: hay que volver a contarlo.
  const otrasPiezas = 'cantidad' in cambios && cambios.cantidad !== (actual.cantidad || 1)
  const otraEntrega = 'entrega_id' in cambios && cambios.entrega_id !== actual.entrega_id
  if ((otrasPiezas || otraEntrega) && queda.estado === 'empacado') cambios.estado = 'comprado'

  // Devolución a la tienda de EUA (Fase 7 — control de compras). Solo se
  // toca cuando el llamador manda el campo `devuelto`; si pasa de false a
  // true se deja constancia de quién y cuándo, igual que corte/retiro — un
  // movimiento de dinero (el reembolso) necesita nombre y fecha, no solo el
  // monto.
  if (devuelto !== undefined) {
    Object.assign(cambios, {
      devuelto: !!devuelto,
      devuelto_motivo: devuelto ? (devuelto_motivo || null) : null,
      reembolso_usd: devuelto && reembolso_usd !== '' && reembolso_usd != null ? Number(reembolso_usd) : null,
      reembolso_en: devuelto && reembolso_en ? reembolso_en : null,
      ...(devuelto && !actual.devuelto ? { devuelto_en: new Date().toISOString(), devuelto_por: sesionPut.id } : {}),
      ...(!devuelto ? { devuelto_en: null, devuelto_por: null } : {}),
    })
  }
  if (!Object.keys(cambios).length) return NextResponse.json({ ok: true, pedido: actual })

  const { data, error } = await supabase.from('pedidos').update(cambios).eq('id', id).select().single()
  if (error) return fallo(error.message)
  if (otraEntrega) await supabase.from('empacado_conteo').delete().eq('pedido_id', id)
  else if (otrasPiezas) await supabase.from('empacado_conteo').update({ contadas: 0, actualizado_en: new Date().toISOString() }).eq('pedido_id', id)
  return NextResponse.json({ ok: true, pedido: data })
}

export async function DELETE(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { id } = await req.json()
  if (!id) return NextResponse.json({ ok: false, mensaje: 'ID requerido' })

  const { error } = await supabase.from('pedidos').delete().eq('id', id)
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true })
}
