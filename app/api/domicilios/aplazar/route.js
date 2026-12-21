import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { horariosDelDia, HORARIOS_SEMANA, HORARIOS_SABADO } from '@/lib/domicilios/horarios'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// POST { id, fecha }
// Pasa un domicilio a otro día SIN cancelarlo: sigue pendiente/confirmado con
// sus mismos pedidos. Sale de la ruta de hoy. No le avisa nada al cliente.
export async function POST(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { id, fecha } = await req.json()
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) return NextResponse.json({ ok: false, mensaje: 'Falta el día nuevo' })
    const nuevos = horariosDelDia(fecha)
    if (nuevos.length === 0) return NextResponse.json({ ok: false, mensaje: 'Ese día no hay entregas (domingo). Elige otro día.' })

    const { data: d, error } = await supabase.from('domicilios').select('id, estado, horario, fecha_preferida').eq('id', id).single()
    if (error || !d) return NextResponse.json({ ok: false, mensaje: 'No encontré ese domicilio' })
    if (d.estado === 'entregado' || d.estado === 'cancelado') return NextResponse.json({ ok: false, mensaje: 'Ese domicilio ya está terminado' })
    if (d.fecha_preferida === fecha) return NextResponse.json({ ok: false, mensaje: 'Elige un día distinto' })

    // Si el horario no existe ese día (sábado tiene otros), se usa el equivalente: mañana o tarde.
    let horario = d.horario
    if (horario && !nuevos.includes(horario)) {
      const idx = [...HORARIOS_SEMANA, ...HORARIOS_SABADO].indexOf(horario) % 2
      horario = nuevos[idx >= 0 ? idx : 0]
    }

    const cambios = { fecha_preferida: fecha, horario, orden_ruta: null }
    if (d.estado === 'en_camino') Object.assign(cambios, {
      estado: 'confirmado', en_camino_at: null, aviso_en_camino_at: null, aviso_afuera_at: null,
      repartidor_lat: null, repartidor_lng: null, repartidor_ubicacion_at: null,
    })
    const { error: e } = await supabase.from('domicilios').update(cambios).eq('id', id)
    if (e) return NextResponse.json({ ok: false, mensaje: e.message })
    return NextResponse.json({ ok: true, fecha, horario })
  } catch {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}
