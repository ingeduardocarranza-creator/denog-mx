import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { obtenerSesion } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export const dynamic = 'force-dynamic'

// Empacado en tiempo real. La pantalla pregunta aquí cada pocos segundos y de
// paso avisa "sigo aquí, voy en este cliente". Devuelve:
//  - pedidos: solo lo que cambia al empacar (estado, bolsa, frágil, cantidad)
//  - equipo:  quién está conectado, su tramo y en qué cliente va
//  - conteos: piezas contadas y "recogido" por artículo (compartido por todos)
//  - parejas: en qué cliente va el empacador de cada equipo, para que su
//             recolector lo siga desde el celular
// POST { entrega_id, cliente_actual_id?, cliente_actual_nombre?, tramo?: { desde, hasta, de_fin },
//        equipo?: 1..9, rol?: 'empacador' | 'recolector' }
const VIVO_SEGUNDOS = 25

export async function POST(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || !['admin', 'vendedor'].includes(sesion.rol)) {
    return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  }
  const body = await req.json().catch(() => ({}))
  const { entrega_id, cliente_actual_id, cliente_actual_nombre, tramo, equipo, rol } = body
  if (!entrega_id) return NextResponse.json({ ok: false, mensaje: 'Falta la entrega' })

  const fila = {
    entrega_id,
    nombre: sesion.nombre || 'Alguien',
    cliente_actual_id: cliente_actual_id || null,
    cliente_actual_nombre: cliente_actual_nombre || null,
    visto_en: new Date().toISOString(),
    equipo: null,
    rol: null,
  }
  if (tramo) {
    fila.desde = tramo.desde ?? null
    fila.hasta = tramo.hasta ?? null
    fila.de_fin = !!tramo.de_fin
  }
  const nEquipo = Number(equipo)
  if (Number.isInteger(nEquipo) && nEquipo >= 1 && nEquipo <= 9) {
    fila.equipo = nEquipo
    fila.rol = rol === 'recolector' ? 'recolector' : 'empacador'
  }
  await supabase.from('empacado_equipo').upsert(fila, { onConflict: 'entrega_id,nombre' })

  // El empacador de un equipo marca dónde va; su recolector lo sigue.
  if (rol === 'empacador' && Number.isInteger(nEquipo) && nEquipo >= 1 && nEquipo <= 9 && cliente_actual_id) {
    await supabase.from('empacado_parejas').upsert({
      entrega_id, equipo: nEquipo, cliente_actual_id, cliente_actual_nombre: cliente_actual_nombre || null,
      actualizado_en: fila.visto_en,
    }, { onConflict: 'entrega_id,equipo' })
  }

  const corte = new Date(Date.now() - VIVO_SEGUNDOS * 1000).toISOString()
  const [{ data: pedidos, error }, { data: equipoVivo }, { data: conteos }, { data: parejas }, { data: plan }] = await Promise.all([
    supabase.from('pedidos')
      .select('id, estado, tipo_empaque, apartado_fragil, cantidad, descripcion, precio_venta, precio_usd, costo_mxn, utilidad')
      .eq('entrega_id', entrega_id)
      .eq('pendiente_aprobacion', false),
    supabase.from('empacado_equipo')
      .select('nombre, desde, hasta, de_fin, cliente_actual_id, cliente_actual_nombre, visto_en, equipo, rol')
      .eq('entrega_id', entrega_id)
      .gte('visto_en', corte),
    supabase.from('empacado_conteo')
      .select('pedido_id, contadas, recogido')
      .eq('entrega_id', entrega_id),
    supabase.from('empacado_parejas')
      .select('equipo, cliente_actual_id, cliente_actual_nombre, actualizado_en')
      .eq('entrega_id', entrega_id),
    supabase.from('empacado_plan')
      .select('equipos')
      .eq('entrega_id', entrega_id)
      .maybeSingle(),
  ])
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, yo: fila.nombre, pedidos: pedidos || [], equipo: equipoVivo || [], conteos: conteos || [], parejas: parejas || [], plan_equipos: plan?.equipos || null })
}

// DELETE ?entrega_id=...  -> salir del equipo (quita mi tramo)
export async function DELETE(req) {
  const sesion = obtenerSesion(req)
  if (!sesion) return NextResponse.json({ ok: false }, { status: 401 })
  const entrega_id = new URL(req.url).searchParams.get('entrega_id')
  if (!entrega_id) return NextResponse.json({ ok: false })
  await supabase.from('empacado_equipo').delete().eq('entrega_id', entrega_id).eq('nombre', sesion.nombre || 'Alguien')
  return NextResponse.json({ ok: true })
}
