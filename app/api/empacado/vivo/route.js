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
//        equipo?: 1..9, rol?: 'empacador' | 'recolector', salio? }
//
// Lalo y su compañero a veces usan la misma cuenta en los dos aparatos. Cada
// aparato se guarda como "Nombre · 1e" (equipo 1, empaca) o "Nombre · 1r"
// (recoge); con puro nombre uno borraba al otro y nadie veía quién iba en cada
// cliente. `salio` es el nombre que este aparato usaba antes de cambiar.
const VIVO_SEGUNDOS = 25

// PostgREST entrega máximo 1000 renglones. Una entrega ya llevó 800 artículos:
// pasando de mil, la pantalla creería que faltan y se recargaría sin parar.
async function todo(consulta) {
  const filas = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await consulta().range(de, de + 999)
    if (error) return { error }
    filas.push(...data)
    if (data.length < 1000) return { data: filas }
  }
}

export async function POST(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || !['admin', 'vendedor'].includes(sesion.rol)) {
    return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  }
  const body = await req.json().catch(() => ({}))
  const { entrega_id, cliente_actual_id, cliente_actual_nombre, tramo, equipo, rol, salio } = body
  if (!entrega_id) return NextResponse.json({ ok: false, mensaje: 'Falta la entrega' })

  const base = sesion.nombre || 'Alguien'
  const fila = {
    entrega_id,
    nombre: base,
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
    fila.nombre = `${base} · ${nEquipo}${fila.rol === 'recolector' ? 'r' : 'e'}`
  }
  if (typeof salio === 'string' && salio !== fila.nombre && (salio === base || (salio.startsWith(`${base} · `) && /^\d[er]$/.test(salio.slice(base.length + 3))))) {
    await supabase.from('empacado_equipo').delete().eq('entrega_id', entrega_id).eq('nombre', salio)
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
    todo(() => supabase.from('pedidos')
      .select('id, cliente_id, estado, tipo_empaque, apartado_fragil, cantidad, descripcion, precio_venta, precio_usd, costo_mxn, utilidad')
      .eq('entrega_id', entrega_id)
      .eq('pendiente_aprobacion', false)
      .order('id')),
    supabase.from('empacado_equipo')
      .select('nombre, desde, hasta, de_fin, cliente_actual_id, cliente_actual_nombre, visto_en, equipo, rol')
      .eq('entrega_id', entrega_id)
      .gte('visto_en', corte),
    todo(() => supabase.from('empacado_conteo')
      .select('pedido_id, contadas, recogido')
      .eq('entrega_id', entrega_id)
      .order('pedido_id')),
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
