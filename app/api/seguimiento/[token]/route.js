import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { haversineKm } from '@/lib/domicilios/ruta'
import { obtenerRuta } from '@/lib/seguimiento/ruta'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const cacheEta = new Map() // token -> { t, min }

async function minutosGoogle(origen, destino) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) return null
  try {
    const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${origen.lat},${origen.lng}&destinations=${destino.lat},${destino.lng}&mode=driving&departure_time=now&language=es&key=${apiKey}`
    const r = await fetch(url, { cache: 'no-store' }).then((x) => x.json())
    const el = r?.rows?.[0]?.elements?.[0]
    const seg = el?.duration_in_traffic?.value ?? el?.duration?.value
    return seg ? Math.max(1, Math.round(seg / 60)) : null
  } catch { return null }
}

// GET público. El token es un uuid imposible de adivinar (llega por WhatsApp).
// Solo devuelve el primer nombre, el estado, el punto de entrega y la posición
// del repartidor: nada de dinero ni de otros datos del cliente.
export async function GET(_req, { params }) {
  const { token } = await params
  if (token === 'demo') {
    // Solo para ver el diseño en localhost: ruta fija entre dos puntos de Hermosillo.
    const ruta = await obtenerRuta({ lat: 29.0950, lng: -110.9560 }, { lat: 29.0892, lng: -110.9613 })
    return NextResponse.json({ ok: true, ruta })
  }
  if (!UUID.test(token)) return NextResponse.json({ ok: false, mensaje: 'Link inválido' }, { status: 404 })

  const { data: d } = await supabase
    .from('domicilios')
    .select('estado, lat, lng, repartidor_lat, repartidor_lng, repartidor_ubicacion_at, cliente_id, es_externo, entrega_ids, items_tienda')
    .eq('seguimiento_token', token)
    .maybeSingle()
  if (!d) return NextResponse.json({ ok: false, mensaje: 'No encontramos este domicilio' }, { status: 404 })

  const { data: cli } = d.cliente_id
    ? await supabase.from('clientes').select('nombre').eq('id', d.cliente_id).maybeSingle()
    : { data: null }
  const nombre = String(cli?.nombre || '').trim().split(/\s+/)[0] || ''
  const destino = d.lat != null && d.lng != null ? { lat: d.lat, lng: d.lng } : null
  const frescoMs = d.repartidor_ubicacion_at ? Date.now() - new Date(d.repartidor_ubicacion_at).getTime() : Infinity
  const repartidor = d.estado === 'en_camino' && d.repartidor_lat != null && frescoMs < 10 * 60 * 1000
    ? { lat: d.repartidor_lat, lng: d.repartidor_lng, hace_seg: Math.round(frescoMs / 1000) }
    : null

  let etaMin = null
  let distanciaKm = null
  if (repartidor && destino) {
    distanciaKm = Math.round(haversineKm(repartidor, destino) * 10) / 10
    const c = cacheEta.get(token)
    if (c && Date.now() - c.t < 45000) etaMin = c.min
    else {
      etaMin = (await minutosGoogle(repartidor, destino)) ?? Math.max(1, Math.round((distanciaKm / 25) * 60))
      cacheEta.set(token, { t: Date.now(), min: etaMin })
    }
  }

  const ruta = repartidor && destino ? await obtenerRuta(repartidor, destino) : null

  // Cuántos artículos lleva este domicilio (mismo criterio que el aviso de WhatsApp).
  let articulos = 0
  if (d.es_externo) {
    articulos = (d.items_tienda || []).reduce((s, i) => s + Number(i.cantidad || 1), 0)
  } else if (d.entrega_ids?.length && d.cliente_id) {
    const { data: ped } = await supabase.from('pedidos').select('cantidad').eq('cliente_id', d.cliente_id).in('entrega_id', d.entrega_ids)
    articulos = (ped || []).reduce((s, p) => s + Number(p.cantidad || 1), 0)
  }

  return NextResponse.json({ ok: true, estado: d.estado, nombre, destino, repartidor, etaMin, distanciaKm, ruta, articulos })
}
