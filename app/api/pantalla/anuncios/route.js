import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { momentoTienda } from '@/lib/pantalla/programacion'

export const dynamic = 'force-dynamic'

// GET /api/pantalla/anuncios — lo que la TV de la tienda necesita. Es pública
// (la TV no inicia sesión): solo salen anuncios encendidos y que no han
// terminado, sin decir quién los hizo. La TV decide la hora exacta de cada uno.
export async function GET() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  )
  const { data, error } = await supabase
    .from('pantalla_anuncios')
    .select('id, tipo, arriba, mensaje, abajo, color, animacion, predeterminado, media_url, dias, hora_inicio, hora_fin, fecha_inicio, fecha_fin, duracion_seg, cada_productos, activo')
    .eq('activo', true)
    .or(`fecha_fin.is.null,fecha_fin.gte.${momentoTienda().fecha}`)
    .order('id')
  if (error) {
    console.error('[pantalla] error:', error.message)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
  return NextResponse.json({ ok: true, anuncios: data })
}
