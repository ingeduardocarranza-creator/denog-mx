import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// POST { id, lat, lng } — el celular del repartidor manda su posición mientras
// el domicilio está "en camino". Solo guarda la última posición.
export async function POST(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { id, lat, lng } = await req.json()
    if (!id || typeof lat !== 'number' || typeof lng !== 'number') {
      return NextResponse.json({ ok: false, mensaje: 'Faltan datos' })
    }
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return NextResponse.json({ ok: false, mensaje: 'Ubicación inválida' })
    const { error } = await supabase
      .from('domicilios')
      .update({ repartidor_lat: lat, repartidor_lng: lng, repartidor_ubicacion_at: new Date().toISOString() })
      .eq('id', id)
      .eq('estado', 'en_camino')
    if (error) return NextResponse.json({ ok: false, mensaje: error.message })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}
