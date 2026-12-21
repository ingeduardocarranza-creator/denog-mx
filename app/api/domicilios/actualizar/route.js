import { NextResponse, after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { avisarClienteDomicilio } from '@/lib/push/enviar'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { enviarAvisoEnCamino } from '@/lib/whatsapp/enviarAvisosDomicilio'
import { enviarTicketDeEntregaPorWhatsapp } from '@/lib/whatsapp/enviarDocumentos'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { id, estado, costo_envio, total, monto_cobrado_ext, metodo_cobrado_ext, lat, lng, enviar_ticket_entrega } = await req.json()
  // Posición del repartidor al picar "en camino" (opcional): sirve para la hora
  // de llegada del aviso de WhatsApp y como primer punto del seguimiento.
  const origen = typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null

  // If canceling an external domicilio, restore stock
  if (estado === 'cancelado') {
    const { data: dom } = await supabase
      .from('domicilios')
      .select('es_externo, items_tienda')
      .eq('id', id)
      .single()

    if (dom?.es_externo && dom.items_tienda?.length) {
      for (const item of dom.items_tienda) {
        if (!item.productoId) continue
        const { data: prod } = await supabase
          .from('productos_tienda')
          .select('stock')
          .eq('id', item.productoId)
          .single()
        if (prod) {
          await supabase
            .from('productos_tienda')
            .update({ stock: (prod.stock || 0) + item.cantidad })
            .eq('id', item.productoId)
        }
      }
    }
  }

  const actualizacion = { estado }
  // Seguimiento en vivo: al salir se marca la hora; al terminar se borra la ubicación.
  if (estado === 'en_camino') {
    actualizacion.en_camino_at = new Date().toISOString()
    if (origen) Object.assign(actualizacion, { repartidor_lat: origen.lat, repartidor_lng: origen.lng, repartidor_ubicacion_at: actualizacion.en_camino_at })
  }
  else if (estado) Object.assign(actualizacion, { repartidor_lat: null, repartidor_lng: null, repartidor_ubicacion_at: null })
  if (costo_envio !== undefined) actualizacion.costo_envio = costo_envio
  if (total !== undefined) actualizacion.total = total
  if (monto_cobrado_ext !== undefined) actualizacion.monto_cobrado_ext = monto_cobrado_ext
  if (metodo_cobrado_ext !== undefined) actualizacion.metodo_cobrado_ext = metodo_cobrado_ext

  const { error } = await supabase
    .from('domicilios')
    .update(actualizacion)
    .eq('id', id)

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  // Cancel any linked Mercadito orders when domicilio is cancelled
  if (estado === 'cancelado') {
    await supabase
      .from('pedidos_mercadito')
      .update({ estado: 'cancelado', motivo_cancelacion: 'Domicilio cancelado' })
      .eq('domicilio_id', id)
      .not('estado', 'in', '("cancelado","entregado")')
  }

  // Insert payment into pagos so corte de caja picks it up
  if (monto_cobrado_ext) {
    await supabase.from('pagos').insert({
      cliente_id: null,
      entrega_id: null,
      tipo: 'Venta Liquidación',
      monto: monto_cobrado_ext,
      metodo: metodo_cobrado_ext || 'Efectivo',
    })
  }

  // Aviso 1 de WhatsApp ("Estamos cerca"): una sola vez al salir. Si falla, no
  // tumba el cambio de estado; el resultado queda en whatsapp_envios.
  let avisoEnCamino = null
  if (estado === 'en_camino') {
    try { avisoEnCamino = await enviarAvisoEnCamino(supabase, { domicilioId: id, origen }) }
    catch (err) { avisoEnCamino = { ok: false, mensaje: err.message } }
  }

  // Aviso al teléfono del cliente (apagado hasta PUSH_CLIENTES=si).
  if (process.env.PUSH_CLIENTES === 'si' && ['confirmado', 'en_camino', 'entregado'].includes(estado)) {
    after(async () => {
      const servicio = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
      const { data: dom } = await servicio.from('domicilios').select('cliente_id').eq('id', id).maybeSingle()
      if (dom?.cliente_id) await avisarClienteDomicilio(servicio, { cliente_id: dom.cliente_id, estado })
    })
  }

  // Entregado sin cobro (ya estaba pagado): el ticket de entrega lo manda el
  // servidor aquí, para que no dependa de que la página siga abierta.
  let ticketEnServidor = false
  if (estado === 'entregado' && enviar_ticket_entrega) {
    ticketEnServidor = true
    after(async () => {
      try {
        const servicio = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
        const { data: dom } = await servicio.from('domicilios').select('cliente_id, es_externo').eq('id', id).maybeSingle()
        if (dom?.cliente_id && !dom.es_externo) {
          await enviarTicketDeEntregaPorWhatsapp(servicio, { clienteId: dom.cliente_id, domicilioId: id, enviadoPor: sesion.id || null, atendio: sesion.nombre || null })
        }
      } catch (err) {
        console.error('[domicilios/actualizar] ticket de entrega:', err?.message)
      }
    })
  }

  return NextResponse.json({ ok: true, avisoEnCamino, ticket_en_servidor: ticketEnServidor })
}
