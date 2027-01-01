import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { sugerirFechaLimite } from '@/lib/entregas/fechaLimite'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export async function GET(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { data, error } = await supabase
    .from('entregas')
    .select('*')
    .order('fecha_entrega')
  
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, entregas: data })
}

// Se revisa aquí también, no solo en la pantalla: estas fechas salen impresas
// en el estado de cuenta del cliente.
const problema = (entrega, limite) => (!entrega ? 'Falta la fecha de entrega' : limite && limite < entrega ? 'La fecha límite no puede ser antes de la entrega' : null)

export async function POST(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { fecha_entrega, nota, fecha_limite } = await req.json()
  const mal = problema(fecha_entrega, fecha_limite)
  if (mal) return NextResponse.json({ ok: false, mensaje: mal })

  const { data, error } = await supabase
    .from('entregas')
    // Si no viene, se propone: 7 días después, sin contar domingos. Es una
    // sugerencia — se puede cambiar en cualquier momento desde Entregas.
    .insert([{ fecha_entrega, nota, estado: 'futura',
               fecha_limite: fecha_limite || sugerirFechaLimite(fecha_entrega) }])
    .select()
    .single()

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, entrega: data })
}

export async function PUT(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { id, fecha_entrega, nota, fecha_limite } = await req.json()
  if (!id) return NextResponse.json({ ok: false, mensaje: 'ID requerido' })

  // `fecha_limite` solo se toca si viene en la petición: así una edición de la
  // nota no borra la fecha que Lalo ya había ajustado a mano.
  const mal = problema(fecha_entrega, fecha_limite)
  if (mal) return NextResponse.json({ ok: false, mensaje: mal })
  const cambios = { fecha_entrega, nota }
  if (fecha_limite !== undefined) cambios.fecha_limite = fecha_limite || null

  const { data, error } = await supabase
    .from('entregas')
    .update(cambios)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, entrega: data })
}

// Eliminar una entrega. `pedidos` dice qué hacer con sus artículos: 'soltar'
// los deja sin entrega y 'eliminar' los borra.
//
// Una entrega con pagos, ventas o gastos NO se puede eliminar (la base lo
// impide). Eso se revisa antes de tocar nada: antes la pantalla borraba primero
// los artículos uno por uno y hasta el final la base se negaba, sin avisar.
export async function DELETE(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { id, pedidos } = await req.json().catch(() => ({}))
  if (!id) return NextResponse.json({ ok: false, mensaje: 'ID requerido' })
  const fallo = mensaje => NextResponse.json({ ok: false, mensaje })
  const supabase = supabaseConSesion(requerirStaff(req))

  const contar = tabla => supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('entrega_id', id)
  const USOS = [['pagos', 'pagos'], ['transacciones', 'cobros'], ['gastos', 'gastos'], ['whatsapp_envios', 'avisos de WhatsApp']]
  const [vivos, ...usos] = await Promise.all([contar('pedidos').eq('pendiente_aprobacion', false), ...USOS.map(u => contar(u[0]))])
  const roto = [vivos, ...usos].find(r => r.error)
  if (roto) return fallo(roto.error.message || 'No se pudo revisar la entrega')
  const tiene = USOS.flatMap(([, nombre], i) => (usos[i].count ? [`${usos[i].count} ${nombre}`] : []))
  if (tiene.length) return fallo(`No se puede eliminar: ya tiene ${tiene.join(', ')}. No se cambió nada.`)
  if (vivos.count && !['soltar', 'eliminar'].includes(pedidos)) return fallo(`Esta entrega tiene ${vivos.count} artículos. Elige qué hacer con ellos.`)

  if (pedidos === 'eliminar') {
    const { error } = await supabase.from('pedidos').delete().eq('entrega_id', id).eq('pendiente_aprobacion', false)
    if (error) return fallo(error.message)
  }
  // Los borradores por aprobar y los descartados solo se sueltan.
  const { error: errSoltar } = await supabase.from('pedidos').update({ entrega_id: null }).eq('entrega_id', id)
  if (errSoltar) return fallo(errSoltar.message)
  const { error } = await supabase.from('entregas').delete().eq('id', id)
  if (error) return fallo(error.message)
  return NextResponse.json({ ok: true })
}
