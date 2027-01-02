import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff, requerirDuenoOStaff } from '@/lib/auth/session'
import { cobrosAnteriores } from '@/lib/domicilios/cobroAnterior'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const cliente_id = searchParams.get('cliente_id')
  const fecha = searchParams.get('fecha')

  // Clientes pueden ver solo sus propios domicilios; staff ve todos
  if (cliente_id) {
    if (!requerirDuenoOStaff(req, cliente_id)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  } else {
    if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  }

  let query = supabase
    .from('domicilios')
    .select('*, clientes(nombre, telefono)')
    .order('creado_en', { ascending: false })

  if (cliente_id) query = query.eq('cliente_id', cliente_id)
  if (fecha) query = query.eq('fecha_preferida', fecha)

  const { data, error } = await query
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  const domiciliosConProductos = await Promise.all(
    data.map(async (d) => {
      const { data: pedidos } = await supabase
        .from('pedidos')
        .select('id, estado, descripcion, precio_venta, cantidad, entrega_id, entregas(fecha_entrega)')
        .eq('cliente_id', d.cliente_id)
        .in('entrega_id', d.entrega_ids || [])
        // Borradores de WhatsApp y descartados no son mercancía: no se cobran
        // en la puerta. Mismo criterio que lib/estadosCuenta/datosServidor.js.
        .eq('pendiente_aprobacion', false)
        .not('estado', 'in', '("Cancelado","no_llego","pendiente","descartado")')

      const { data: anticipos } = await supabase
        .from('pagos')
        .select('monto, creado_en, entrega_id')
        .eq('cliente_id', d.cliente_id)
        .ilike('tipo', 'anticipo')
        .in('entrega_id', d.entrega_ids || [])
        .order('creado_en', { ascending: true })

      // TODO lo que ya pagó de esas entregas, no solo los anticipos. Con solo
      // los anticipos, una entrega vieja que ya estaba pagada volvía a salir
      // como pendiente y se le cobraba de nuevo. Los envíos no cuentan: son
      // servicio, no mercancía.
      const { data: pagosEntregas } = await supabase
        .from('pagos')
        .select('monto, entrega_id')
        .eq('cliente_id', d.cliente_id)
        .not('tipo', 'in', '("Envío","Envío Foráneo")')
        .in('entrega_id', d.entrega_ids || [])
      const pagado_por_entrega = {}
      for (const g of (pagosEntregas || [])) {
        pagado_por_entrega[g.entrega_id] = (pagado_por_entrega[g.entrega_id] || 0) + Number(g.monto || 0)
      }

      const { data: mercadito } = await supabase
        .from('pedidos_mercadito')
        .select('id, items, estado')
        .eq('domicilio_id', d.id)
        .neq('estado', 'cancelado')
        .eq('en_apartados', false) // ya confirmado: viene abajo, como apartado

      // Apartados de tienda que van en este domicilio. Lo que ya pagó de cada
      // uno (anticipos de tienda, o el cobro si ya se entregó) entra como un
      // anticipo sin entrega: así el total a cobrar ya lo descuenta.
      const { data: aps } = await supabase
        .from('apartados_tienda')
        .select('id, nombre_producto, cantidad, precio_unitario, estado, productos_tienda!apartados_tienda_producto_id_fkey(imagen_url)')
        .eq('domicilio_id', d.id)
        .neq('estado', 'liberado')
      let pagosAps = []
      if ((aps || []).length) {
        const { data } = await supabase.from('pagos').select('apartado_id, monto, creado_en')
          .in('apartado_id', aps.map(a => a.id)).neq('tipo', 'Envío')
        pagosAps = data || []
      }
      const apartados_detalle = (aps || []).map(a => {
        const total = Math.round((Number(a.precio_unitario) || 0) * (Number(a.cantidad) || 0) * 100) / 100
        const pagado = pagosAps.filter(p => p.apartado_id === a.id).reduce((s, p) => s + Number(p.monto || 0), 0)
        return {
          id: a.id, nombre: a.nombre_producto, cantidad: Number(a.cantidad) || 1, total, pagado,
          saldo: Math.max(0, Math.round((total - pagado) * 100) / 100), estado: a.estado,
          foto: a.productos_tienda?.imagen_url || null,
        }
      })
      const anticiposAps = apartados_detalle.filter(a => a.pagado > 0)
        .map(a => ({ monto: a.pagado, creado_en: null, entrega_id: null, apartado_id: a.id }))

      return {
        ...d,
        productos_detalle: pedidos || [],
        anticipos_detalle: [...(anticipos || []), ...anticiposAps],
        apartados_detalle,
        pagado_por_entrega,
        mercadito_detalle: mercadito || [],
      }
    })
  )

  // Para el personal: cuánto se cobró de envío la vez pasada a esa misma
  // dirección, para cobrar igual sin buscarlo (ver lib/domicilios/cobroAnterior).
  if (!cliente_id) {
    try {
      const anteriores = await cobrosAnteriores(supabase, data)
      for (const d of domiciliosConProductos) d.cobro_anterior = anteriores[d.id] || null
    } catch (e) {
      console.error('[domicilios/listar] cobro anterior', e)
    }
  }

  // Para el personal: si el ticket de cada domicilio entregado de verdad salió
  // por WhatsApp (lo que quedó en whatsapp_envios), para que la tarjeta lo
  // diga aunque se haya cerrado la página. ticket_estado: 'ok' | 'error' |
  // 'sin_envio'; ticket_transaccion_id: el cobro más reciente, para reenviar.
  if (!cliente_id) {
    try {
      const entregados = domiciliosConProductos.filter(d => d.estado === 'entregado' && d.cliente_id && !d.es_externo)
      if (entregados.length) {
        const { data: txs } = await supabase.from('transacciones')
          .select('id, domicilio_id, creado_en').in('domicilio_id', entregados.map(d => d.id)).is('nota', null)
          .order('creado_en', { ascending: false })
        const txIds = (txs || []).map(t => t.id)
        const clienteIds = [...new Set(entregados.map(d => d.cliente_id))]
        const fechas = entregados.map(d => d.fecha_preferida).filter(Boolean).sort()
        const desde = fechas.length ? new Date(`${fechas[0]}T00:00:00-07:00`).toISOString() : null
        const consultas = []
        if (txIds.length) consultas.push(supabase.from('whatsapp_envios').select('transaccion_id, cliente_id, exito, error, creado_en').eq('tipo', 'ticket').in('transaccion_id', txIds))
        let qEntrega = supabase.from('whatsapp_envios').select('transaccion_id, cliente_id, exito, error, creado_en').eq('tipo', 'ticket').is('transaccion_id', null).in('cliente_id', clienteIds)
        if (desde) qEntrega = qEntrega.gte('creado_en', desde)
        consultas.push(qEntrega)
        const envios = (await Promise.all(consultas)).flatMap(r => r.data || [])
        const diaHmo = (iso) => new Date(new Date(iso).getTime() - 7 * 3600 * 1000).toISOString().slice(0, 10)
        for (const d of domiciliosConProductos) {
          if (!entregados.includes(d)) continue
          const susTx = (txs || []).filter(t => t.domicilio_id === d.id).map(t => t.id)
          const suyos = envios.filter(e => (e.transaccion_id && susTx.includes(e.transaccion_id)) ||
            (!e.transaccion_id && e.cliente_id === d.cliente_id && (!d.fecha_preferida || diaHmo(e.creado_en) === d.fecha_preferida)))
          d.ticket_estado = suyos.some(e => e.exito) ? 'ok' : suyos.length ? 'error' : 'sin_envio'
          d.ticket_error = d.ticket_estado === 'error' ? (suyos.sort((a, b) => b.creado_en.localeCompare(a.creado_en))[0].error || null) : null
          d.ticket_transaccion_id = susTx[0] || null
        }
      }
    } catch (e) {
      console.error('[domicilios/listar] estado del ticket', e)
    }
  }

  return NextResponse.json({ ok: true, domicilios: domiciliosConProductos })
}