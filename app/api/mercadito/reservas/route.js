import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { leerReservas } from '@/lib/mercadito/reservas'

// Para la caja: qué productos están pedidos en línea o ya apartados desde el
// Mercadito. Los que se quedaron en cero vienen completos: /api/productos no
// los manda y antes desaparecían de la caja sin explicar por qué.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  try {
    const mapa = await leerReservas(supabase)
    let agotados = []
    if (mapa.size) {
      const { data, error } = await supabase.from('productos_tienda').select('*').in('id', [...mapa.keys()]).lte('stock', 0)
      if (error) throw new Error(error.message)
      agotados = data || []
    }
    return NextResponse.json({ ok: true, reservas: Object.fromEntries(mapa), agotados })
  } catch (e) {
    console.error('[mercadito/reservas]', e?.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudieron leer los pedidos del Mercadito' })
  }
}
