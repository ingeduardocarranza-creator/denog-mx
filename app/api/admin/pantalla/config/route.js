import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { leerYoutube } from '@/lib/pantalla/youtube'

export const dynamic = 'force-dynamic'

const noAutorizado = () => NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })

export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return noAutorizado()
  const { data, error } = await supabaseConSesion(sesion).from('pantalla_config').select('youtube_url, youtube_activo, youtube_sonido').eq('id', 1).maybeSingle()
  if (error) return NextResponse.json({ ok: false, mensaje: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, config: data || { youtube_url: null, youtube_activo: true, youtube_sonido: false } })
}

// { youtube_url, youtube_activo, youtube_sonido } — enlace vacío = la publicidad ocupa toda la pantalla.
export async function PATCH(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return noAutorizado()
  const b = await req.json().catch(() => null)
  const url = String(b?.youtube_url ?? '').trim().slice(0, 500) || null
  if (url && !leerYoutube(url)) return NextResponse.json({ ok: false, mensaje: 'Ese enlace no es de un video o una playlist de YouTube' }, { status: 400 })
  const { data, error } = await supabaseConSesion(sesion).from('pantalla_config')
    .upsert({ id: 1, youtube_url: url, youtube_activo: b?.youtube_activo !== false, youtube_sonido: !!b?.youtube_sonido, actualizado_por: sesion.nombre || null, actualizado_en: new Date().toISOString() })
    .select('youtube_url, youtube_activo, youtube_sonido').single()
  if (error) return NextResponse.json({ ok: false, mensaje: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, config: data })
}
