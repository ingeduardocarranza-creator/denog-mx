import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { leerYoutube } from '@/lib/pantalla/youtube'

export const dynamic = 'force-dynamic'

// GET /api/pantalla/config — ajustes de la TV de la tienda. Pública (la TV no
// inicia sesión): solo dice qué video de YouTube va abajo, si hay.
export async function GET() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  )
  const { data, error } = await supabase.from('pantalla_config').select('youtube_url, youtube_activo, youtube_sonido').eq('id', 1).maybeSingle()
  if (error) return NextResponse.json({ ok: false }, { status: 500 })
  const youtube = data?.youtube_activo ? leerYoutube(data.youtube_url) : null
  return NextResponse.json({ ok: true, youtube, sonido: !!data?.youtube_sonido })
}
