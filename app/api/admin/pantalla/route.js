import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { validarAnuncio } from '@/lib/pantalla/validar'

export const dynamic = 'force-dynamic'

const noAutorizado = () => NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
const falla = (mensaje, status = 400) => NextResponse.json({ ok: false, mensaje }, { status })

export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return noAutorizado()
  const { data, error } = await supabaseConSesion(sesion).from('pantalla_anuncios').select('*').order('id', { ascending: false })
  if (error) return falla(error.message, 500)
  return NextResponse.json({ ok: true, anuncios: data })
}

export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return noAutorizado()
  const { datos, error: invalido } = validarAnuncio(await req.json().catch(() => null))
  if (invalido) return falla(invalido)
  const { data, error } = await supabaseConSesion(sesion).from('pantalla_anuncios')
    .insert([{ ...datos, creado_por: sesion.nombre || null }]).select('*').single()
  if (error) return falla(error.message, 500)
  return NextResponse.json({ ok: true, anuncio: data })
}

// Con solo { id, activo } prende o apaga; con el anuncio completo lo edita.
export async function PATCH(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return noAutorizado()
  const body = await req.json().catch(() => null)
  if (!body?.id) return falla('Falta el anuncio')
  let cambios
  if (!('tipo' in body)) {
    if (typeof body.activo !== 'boolean') return falla('Nada que cambiar')
    cambios = { activo: body.activo }
  } else {
    const { datos, error: invalido } = validarAnuncio(body)
    if (invalido) return falla(invalido)
    cambios = datos
  }
  const { data, error } = await supabaseConSesion(sesion).from('pantalla_anuncios')
    .update({ ...cambios, actualizado_en: new Date().toISOString() }).eq('id', body.id).select('*').maybeSingle()
  if (error) return falla(error.message, 500)
  if (!data) return falla('Ese anuncio ya no existe', 404)
  return NextResponse.json({ ok: true, anuncio: data })
}

export async function DELETE(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return noAutorizado()
  const body = await req.json().catch(() => null)
  if (!body?.id) return falla('Falta el anuncio')
  // Los predeterminados no se borran: así la pantalla siempre tiene algo que mostrar.
  const { data, error } = await supabaseConSesion(sesion).from('pantalla_anuncios')
    .delete().eq('id', body.id).eq('predeterminado', false).select('id')
  if (error) return falla(error.message, 500)
  if (!data?.length) return falla('Ese anuncio ya no existe o es predeterminado. Los predeterminados solo se apagan.')
  return NextResponse.json({ ok: true })
}
