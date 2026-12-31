import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'

export const dynamic = 'force-dynamic'

// Puente entre el celular (que toma la foto) y la computadora (que registra el
// artículo). Es un recado temporal en jarvis_config que se borra al terminar.
const NO = () => NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
const MALO = () => NextResponse.json({ ok: false, mensaje: 'Este código ya no sirve. Abre otro en la computadora.' })
const claveDe = (t) => (/^[a-f0-9]{32}$/.test(t || '') ? `catalogo_fotos_${t}` : null)
const deAqui = (u) => typeof u === 'string' && u.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/`)

async function leer(supabase, clave) {
  const { data, error } = await supabase.from('jarvis_config').select('valor').eq('clave', clave).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.valor?.fotos || null
}

export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NO()
  const clave = claveDe(new URL(req.url).searchParams.get('t'))
  if (!clave) return MALO()
  const fotos = await leer(supabaseConSesion(sesion), clave).catch(() => null)
  return fotos ? NextResponse.json({ ok: true, fotos }) : MALO()
}

// Sin `url` abre el puente (computadora); con `url` agrega una foto (celular).
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NO()
  const { t, url } = await req.json().catch(() => ({}))
  const clave = claveDe(t)
  if (!clave || (url && !deAqui(url))) return MALO()
  const supabase = supabaseConSesion(sesion)
  let fotos = []
  if (url) {
    const antes = await leer(supabase, clave).catch(() => null)
    if (!antes) return MALO()
    fotos = [...antes, url].slice(-30)
  }
  const { error } = await supabase.from('jarvis_config')
    .upsert({ clave, valor: { fotos }, actualizado_en: new Date().toISOString() }, { onConflict: 'clave' })
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NO()
  const clave = claveDe(new URL(req.url).searchParams.get('t'))
  if (clave) await supabaseConSesion(sesion).from('jarvis_config').delete().eq('clave', clave)
  return NextResponse.json({ ok: true })
}
