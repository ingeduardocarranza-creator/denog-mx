import { NextResponse, after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { avisarClienteDomicilio } from '@/lib/push/enviar'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { enviarAvisoEnCamino } from '@/lib/whatsapp/enviarAvisosDomicilio'
import { enviarTicketDeEntregaPorWhatsapp, enviarTicketPorWhatsapp } from '@/lib/whatsapp/enviarDocumentos'
import { a10Digitos } from '@/lib/whatsapp/telefono'
import { SIN_CONFIRMAR } from '@/lib/mercadito/reservas'
import { MARCA_PAGO } from '@/lib/domicilios/cuentas'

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

  // Estado anterior, para saber si este cambio es el que lo deja entregado.
  let estadoAnterior = null
  if (estado === 'entregado') {
    const { data: previo } = await supabase.from('domicilios').select('estado').eq('id', id).maybeSingle()
    estadoAnterior = previo?.estado || null
  }
  const inicioPeticion = new Date().toISOString()

  const actualizacion = { estado }
  // Seguimiento en vivo: al salir se marca la hora; al terminar se borra la ubicación.
  if (estado === 'en_camino') {
    actualizacion.en_camino_at = new Date().toISOString()
    // Si se vuelve a salir con él, ya no está solo esperando su pago.
    const { data: marcas } = await supabase.from('domicilios').select('carga_ok').eq('id', id).maybeSingle()
    if (Array.isArray(marcas?.carga_ok) && marcas.carga_ok.includes(MARCA_PAGO)) actualizacion.carga_ok = marcas.carga_ok.filter(c => c !== MARCA_PAGO)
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
    const { data: abiertos } = await supabase.from('pedidos_mercadito').select('id')
      .eq('domicilio_id', id).in('estado', SIN_CONFIRMAR)
    for (const p of abiertos || []) {
      const { error: e } = await supabase.rpc('mercadito_cancelar', { p_id: p.id, p_motivo: 'Domicilio cancelado', p_por: sesion.id, p_nombre: sesion.nombre || null })
      if (e) console.error('[domicilios/actualizar] mercadito', e.message)
    }
    // Lo que ya estaba apartado sigue siendo suyo: queda libre para otro
    // domicilio o para recogerlo en la tienda.
    await supabase.from('apartados_tienda').update({ domicilio_id: null }).eq('domicilio_id', id).eq('estado', 'apartado')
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

  // Ticket por WhatsApp al quedar entregado, lo mande quien lo mande.
  // Cualquier pantalla (sitio viejo o nuevo, app del iPhone, punto de venta)
  // pasa por aquí al cerrar un domicilio, así que este es el seguro: espera
  // 35 segundos a que la pantalla mande el suyo y, si no hay ningún ticket
  // confirmado de ese cliente desde que se cerró, lo manda el servidor. El 21
  // dic 2026 no les llegó a Mónica Ortiz, Yatzel Vejar ni Guadalupe Durazo.
  let ticketEnServidor = false
  if (estado === 'entregado' && estadoAnterior !== 'entregado') {
    ticketEnServidor = true
    after(async () => {
      try {
        const servicio = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
        const { data: dom } = await servicio.from('domicilios').select('cliente_id, es_externo').eq('id', id).maybeSingle()
        if (!dom?.cliente_id || dom.es_externo) return
        // La pantalla nueva no manda nada (lo manda el servidor desde
        // transacciones), las viejas sí: se les da tiempo.
        await new Promise(r => setTimeout(r, enviar_ticket_entrega ? 1500 : 35000))
        const desde = new Date(new Date(inicioPeticion).getTime() - 3 * 60 * 1000).toISOString()
        // Con cobro: el ticket de su transacción. Sin cobro: el de entrega.
        const { data: tx } = await servicio.from('transacciones')
          .select('id').eq('domicilio_id', id).is('nota', null)
          .order('creado_en', { ascending: false }).limit(1)
        // ¿Ya salió? Se busca por la transacción del domicilio, por el cliente
        // y por su teléfono, para no mandarlo dos veces (21 dic 2026, Zilka
        // Bajo: el ticket de la transacción quedaba sin cliente y el seguro no
        // lo vio).
        const { data: cli } = await servicio.from('clientes').select('telefono').eq('id', dom.cliente_id).maybeSingle()
        const tel10 = a10Digitos(cli?.telefono || '') || ''
        const condiciones = [`cliente_id.eq.${dom.cliente_id}`]
        if (tx?.[0]?.id) condiciones.push(`transaccion_id.eq.${tx[0].id}`)
        if (tel10.length === 10) condiciones.push(`telefono.eq.${tel10}`)
        const { data: yaSalio } = await servicio.from('whatsapp_envios')
          .select('id').eq('tipo', 'ticket').eq('exito', true)
          .gte('creado_en', desde).or(condiciones.join(',')).limit(1)
        if (yaSalio?.length) return
        const res = tx?.[0]?.id
          ? await enviarTicketPorWhatsapp(servicio, { transaccionId: tx[0].id, enviadoPor: sesion.id || null })
          : await enviarTicketDeEntregaPorWhatsapp(servicio, { clienteId: dom.cliente_id, domicilioId: id, enviadoPor: sesion.id || null, atendio: sesion.nombre || null })
        console.log('[domicilios/actualizar] ticket desde el servidor', id, res?.ok ? 'ok' : res?.mensaje)
      } catch (err) {
        console.error('[domicilios/actualizar] ticket:', err?.message)
      }
    })
  }

  return NextResponse.json({ ok: true, avisoEnCamino, ticket_en_servidor: ticketEnServidor })
}
