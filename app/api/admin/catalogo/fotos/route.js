import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { buscarFotos, guardarFoto, leerFotoPropia } from '@/lib/catalogo/fotos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

// Busca las fotos que le faltan a un artículo para completar 3.
//   { codigo, nombre, tiene: [url, …] } → { ok, fotos: [url, …] }
// Nunca cambia ni quita las que ya tiene. No guarda el artículo: solo propone.
export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const codigo = String(body.codigo || '').trim()
  const urls = (Array.isArray(body.tiene) ? body.tiene : []).slice(0, 3)
  const faltan = 3 - urls.length
  if (!/^\d{7,14}$/.test(codigo) || faltan < 1) return NextResponse.json({ ok: true, fotos: [] })
  try {
    const tiene = (await Promise.all(urls.map(leerFotoPropia))).filter(Boolean)
    const jpgs = await buscarFotos({ codigo, nombre: String(body.nombre || '').slice(0, 160), tiene, faltan })
    const supabase = supabaseConSesion(sesion)
    const fotos = (await Promise.all(jpgs.map((j) => guardarFoto(supabase, j)))).filter(Boolean)
    return NextResponse.json({ ok: true, fotos })
  } catch (e) {
    console.error('[catalogo/fotos]', e?.status || '', e?.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudieron buscar más fotos en este momento.' })
  }
}
