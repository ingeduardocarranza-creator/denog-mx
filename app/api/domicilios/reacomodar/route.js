import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { geocodificar } from '@/lib/domicilios/geocodificar'
import { ordenarPorCercania } from '@/lib/domicilios/ruta'
import { esperaPago } from '@/lib/domicilios/cuentas'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

let origenCache = null
async function origenTienda() {
  if (origenCache) return origenCache
  const g = await geocodificar({ direccion: 'Paseo de los Alamos 160A', colonia: 'Nueva Galicia' })
  if (g) origenCache = { lat: g.lat, lng: g.lng }
  return origenCache
}

// POST { fecha, lat?, lng?, desde_id? }
// Reacomoda lo que falta del día por cercanía desde la ubicación del celular
// (o desde la parada desde_id, o desde la tienda) sin fijarse en el horario,
// y lo guarda como orden manual. "Volver al orden automático" lo deshace.
export async function POST(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { fecha, lat, lng, desde_id } = await req.json()
    if (!fecha) return NextResponse.json({ ok: false, mensaje: 'Falta la fecha' })

    const { data, error } = await supabase
      .from('domicilios')
      .select('id, lat, lng, estado, carga_ok')
      .eq('fecha_preferida', fecha)
      .in('estado', ['pendiente', 'confirmado', 'en_camino'])
    if (error) return NextResponse.json({ ok: false, mensaje: error.message })
    const activos = (data || []).filter((d) => !esperaPago(d))
    if (activos.length === 0) return NextResponse.json({ ok: false, mensaje: 'No quedan paradas por hacer' })

    let desde = null
    let fuente = 'tienda'
    if (typeof lat === 'number' && typeof lng === 'number') { desde = { lat, lng }; fuente = 'ubicacion' }
    else if (desde_id) {
      const { data: d } = await supabase.from('domicilios').select('lat, lng').eq('id', desde_id).single()
      if (d?.lat != null) { desde = { lat: d.lat, lng: d.lng }; fuente = 'parada' }
    }
    if (!desde) desde = await origenTienda()

    const ordenadas = ordenarPorCercania(activos, desde)
    for (let i = 0; i < ordenadas.length; i++) {
      const { error: e } = await supabase.from('domicilios').update({ orden_ruta: i + 1 }).eq('id', ordenadas[i].id)
      if (e) return NextResponse.json({ ok: false, mensaje: e.message })
    }
    return NextResponse.json({ ok: true, fuente, paradas: ordenadas.length })
  } catch {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}
