// Avisos de WhatsApp del repartidor. Aviso 1 "estamos cerca": se manda UNA
// sola vez cuando el domicilio pasa a "en camino". Siempre por plantilla
// (lleva foto/video y botón al mapa). Cada intento queda en whatsapp_envios y
// aviso_en_camino_at evita mandarlo dos veces.

import { a10Digitos, paraWaMe } from '@/lib/whatsapp/telefono'
import { enviarPlantillaConMediaYBoton } from '@/lib/whatsapp/enviar'
import { plantillaEstamosCerca, parametrosEstamosCerca, plantillaLlegue, parametrosLlegue } from '@/lib/whatsapp/plantillas'

async function registrar(supabase, fila) {
  try {
    await supabase.from('whatsapp_envios').insert(fila)
  } catch (err) {
    console.error('[whatsapp] no se pudo registrar en whatsapp_envios:', err?.message)
  }
}

// "3:00pm - 7:00pm" -> "7:00pm" (fin del horario agendado).
export function horaLimiteDeHorario(horario) {
  if (!horario) return ''
  const partes = String(horario).split('-')
  return partes[partes.length - 1].trim()
}

// Hora de llegada aproximada para el aviso "va en camino". La plantilla de
// Meta dice "Tu pedido llega antes de las {{2}}", así que {{2}} es una hora:
// antes se ponía el fin del horario (p. ej. 7:00pm) aunque el repartidor
// llegara en minutos. Ahora:
//  - con la ubicación del repartidor y el pin del cliente: distancia en línea
//    recta x1.4 (calles) a ~25 km/h en ciudad + 3 min, mínimo 10 min;
//  - sin ubicación: ahora + 30 min.
// Se redondea hacia arriba a múltiplos de 5 min, en hora de Hermosillo.
const FACTOR_CALLES = 1.4
const KMH_CIUDAD = 25
export function minutosEstimados(origen, destino) {
  if (!origen || !destino || origen.lat == null || destino.lat == null) return null
  const km = (distanciaMetros(origen, destino) / 1000) * FACTOR_CALLES
  return Math.max(10, Math.ceil((km / KMH_CIUDAD) * 60 + 3))
}
export function horaLlegadaAproximada(minutos, ahora = new Date()) {
  const ms = ahora.getTime() + (minutos || 30) * 60000
  const cinco = 5 * 60000
  const llegada = new Date(Math.ceil(ms / cinco) * cinco)
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Hermosillo', hour: 'numeric', minute: '2-digit', hour12: true,
  }).formatToParts(llegada)
  const v = (t) => partes.find((p) => p.type === t)?.value || ''
  return `${v('hour')}:${v('minute')}${v('dayPeriod').toLowerCase()}` // "1:15pm"
}

async function contarArticulos(supabase, dom) {
  if (dom.es_externo) {
    return (dom.items_tienda || []).reduce((s, i) => s + Number(i.cantidad || 1), 0) || 1
  }
  if (!dom.entrega_ids?.length) return 1
  const { data } = await supabase
    .from('pedidos')
    .select('cantidad')
    .eq('cliente_id', dom.cliente_id)
    .in('entrega_id', dom.entrega_ids)
  const n = (data || []).reduce((s, p) => s + Number(p.cantidad || 1), 0)
  return n || 1
}

export async function enviarAvisoEnCamino(supabase, { domicilioId, origen = null }) {
  const { data: dom, error } = await supabase
    .from('domicilios')
    .select('id, cliente_id, es_externo, nombre_externo, telefono_externo, horario, lat, lng, repartidor_lat, repartidor_lng, entrega_ids, items_tienda, seguimiento_token, aviso_en_camino_at')
    .eq('id', domicilioId)
    .single()
  if (error || !dom) return { ok: false, mensaje: 'No se encontró el domicilio.' }
  if (dom.aviso_en_camino_at) return { ok: true, omitido: 'ya_enviado' }

  let nombre = dom.nombre_externo
  let telefono = dom.telefono_externo
  if (!dom.es_externo) {
    const { data: c } = await supabase.from('clientes').select('nombre, telefono').eq('id', dom.cliente_id).single()
    nombre = c?.nombre
    telefono = c?.telefono
  }
  const telefono10 = a10Digitos(telefono)
  if (!telefono10) return { ok: false, mensaje: 'Ese cliente no tiene teléfono guardado.' }

  const plantilla = plantillaEstamosCerca()
  const articulos = await contarArticulos(supabase, dom)
  const primerNombre = String(nombre || '').trim().split(/\s+/)[0]
  const desde = origen || (dom.repartidor_lat != null ? { lat: dom.repartidor_lat, lng: dom.repartidor_lng } : null)
  const minutos = minutosEstimados(desde, dom.lat != null ? { lat: dom.lat, lng: dom.lng } : null)
  const parametros = parametrosEstamosCerca({ nombre: primerNombre, hora: horaLlegadaAproximada(minutos), articulos })

  try {
    await enviarPlantillaConMediaYBoton(paraWaMe(telefono10), plantilla, parametros, dom.seguimiento_token)
    await supabase.from('domicilios').update({ aviso_en_camino_at: new Date().toISOString() }).eq('id', dom.id)
    await registrar(supabase, {
      tipo: 'aviso_en_camino', transaccion_id: null, cliente_id: dom.es_externo ? null : dom.cliente_id,
      telefono: telefono10, via: 'plantilla', plantilla: plantilla.nombre, exito: true,
    })
    return { ok: true }
  } catch (err) {
    console.error('[whatsapp] error mandando aviso en camino:', err.message)
    await registrar(supabase, {
      tipo: 'aviso_en_camino', transaccion_id: null, cliente_id: dom.es_externo ? null : dom.cliente_id,
      telefono: telefono10, via: 'plantilla', plantilla: plantilla.nombre, exito: false, error: err.message,
    })
    return { ok: false, mensaje: err.message }
  }
}

// Aviso 2 "¡Llegamos!": una sola vez, cuando el repartidor está a ~300 m o
// cuando se toca el botón manual "Ya llegué". Marca aviso_afuera_at.
export async function enviarAvisoLlegue(supabase, { domicilioId }) {
  const { data: dom, error } = await supabase
    .from('domicilios')
    .select('id, cliente_id, es_externo, nombre_externo, telefono_externo, entrega_ids, items_tienda, seguimiento_token, aviso_afuera_at')
    .eq('id', domicilioId)
    .single()
  if (error || !dom) return { ok: false, mensaje: 'No se encontró el domicilio.' }
  if (dom.aviso_afuera_at) return { ok: true, omitido: 'ya_enviado' }

  let nombre = dom.nombre_externo
  let telefono = dom.telefono_externo
  if (!dom.es_externo) {
    const { data: c } = await supabase.from('clientes').select('nombre, telefono').eq('id', dom.cliente_id).single()
    nombre = c?.nombre
    telefono = c?.telefono
  }
  const telefono10 = a10Digitos(telefono)
  if (!telefono10) return { ok: false, mensaje: 'Ese cliente no tiene teléfono guardado.' }

  // Se marca ANTES de mandar: dos posiciones seguidas dentro del radio no
  // deben disparar dos avisos. Si el envío falla se vuelve a dejar en null.
  const { data: marcado } = await supabase
    .from('domicilios').update({ aviso_afuera_at: new Date().toISOString() })
    .eq('id', dom.id).is('aviso_afuera_at', null).select('id')
  if (!marcado?.length) return { ok: true, omitido: 'ya_enviado' }

  const plantilla = plantillaLlegue()
  const articulos = await contarArticulos(supabase, dom)
  const primerNombre = String(nombre || '').trim().split(/\s+/)[0]
  const fila = {
    tipo: 'aviso_llegue', transaccion_id: null, cliente_id: dom.es_externo ? null : dom.cliente_id,
    telefono: telefono10, via: 'plantilla', plantilla: plantilla.nombre,
  }
  try {
    await enviarPlantillaConMediaYBoton(paraWaMe(telefono10), plantilla, parametrosLlegue({ nombre: primerNombre, articulos }), dom.seguimiento_token)
    await registrar(supabase, { ...fila, exito: true })
    return { ok: true }
  } catch (err) {
    console.error('[whatsapp] error mandando aviso llegué:', err.message)
    await supabase.from('domicilios').update({ aviso_afuera_at: null }).eq('id', dom.id)
    await registrar(supabase, { ...fila, exito: false, error: err.message })
    return { ok: false, mensaje: err.message }
  }
}

// Distancia en metros entre dos puntos (haversine).
export function distanciaMetros(a, b) {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// El cliente tocó "Ya salgo" en el aviso: se anota en su domicilio abierto.
export async function registrarClienteSale(supabase, telefono10) {
  const { data: cli } = await supabase.from('clientes').select('id').like('telefono', `%${telefono10}`)
  const ids = (cli || []).map((c) => c.id)
  if (!ids.length) return false
  const { data } = await supabase
    .from('domicilios').update({ cliente_sale_at: new Date().toISOString() })
    .in('cliente_id', ids).eq('estado', 'en_camino').not('aviso_afuera_at', 'is', null).is('cliente_sale_at', null)
    .select('id')
  return !!data?.length
}
