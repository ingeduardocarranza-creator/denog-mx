import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { hoyLocal, sumarDias } from '@/lib/jarvis/plan'
import { listaEquipo } from '@/lib/jarvis/equipo'

export const dynamic = 'force-dynamic'

// El admin arma la lista del equipo: ver, crear, cambiar, quitar y ordenar.
// Los ids con "p:" son tareas que puso el admin; los demás, actividades fijas.
const limpio = (t, n) => String(t ?? '').trim().slice(0, n)
const esPuntual = (id) => id.startsWith('p:')
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const XP = { 1: 40, 2: 25, 3: 15 }
const mal = (mensaje, status = 400) => NextResponse.json({ ok: false, mensaje }, { status })

export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return mal('No autorizado', 401)
  try {
    return NextResponse.json({ ok: true, ...(await listaEquipo(supabaseConSesion(sesion))) })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e.message })
  }
}

export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return mal('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  const body = await req.json().catch(() => ({}))
  const hacer = async (consulta) => { const { error } = await consulta; if (error) throw new Error(error.message); return NextResponse.json({ ok: true }) }
  try {
    // listas: [{ usuario_id, items }], la fila completa de cada persona ya acomodada.
    if (body.accion === 'orden') {
      const filas = (Array.isArray(body.listas) ? body.listas.slice(0, 20) : [])
        .flatMap(l => (l.items || []).slice(0, 80).map((item, i) => ({ usuario_id: String(l.usuario_id), item: String(item), posicion: i })))
      if (!filas.length) return mal('Faltan datos')
      return await hacer(supabase.from('jarvis_orden_equipo').upsert(filas, { onConflict: 'usuario_id,item' }))
    }

    const id = String(body.id || '')
    if (body.accion === 'quitar' || body.accion === 'reponer') {
      if (!id) return mal('Falta la tarea')
      const activa = body.accion === 'reponer'
      return await hacer(esPuntual(id)
        ? supabase.from('jarvis_tareas').update({ activa }).eq('id', id.slice(2))
        : supabase.from('jarvis_plantillas').update({ activa }).eq('id', id).eq('para', 'colaborador'))
    }

    if (body.accion === 'guardar') {
      const titulo = limpio(body.titulo, 120)
      if (!titulo) return mal('Escribe qué hay que hacer')
      const detalle = limpio(body.detalle, 300) || null
      if (id && !esPuntual(id)) {
        if (!HORA.test(String(body.hora))) return mal('Hora no válida')
        const cambios = { titulo, detalle, hora: `${body.hora}:00` }
        if (body.meta != null) {
          const meta = Math.round(Number(body.meta))
          if (!(meta >= 1 && meta <= 50)) return mal('La cantidad debe estar entre 1 y 50')
          cambios.meta = meta
        }
        return await hacer(supabase.from('jarvis_plantillas').update(cambios).eq('id', id).eq('para', 'colaborador'))
      }
      const para = body.para ? String(body.para) : null
      if (para) {
        const { data } = await supabase.from('clientes').select('id').eq('id', para).eq('rol', 'vendedor').maybeSingle()
        if (!data) return mal('Esa persona no es del equipo')
      }
      const prioridad = [1, 2, 3].includes(Number(body.prioridad)) ? Number(body.prioridad) : 2
      const campos = { titulo, detalle, prioridad, xp: XP[prioridad], es_venta: !!body.es_venta, requiere_foto: !!body.requiere_foto, para_usuario: para }
      // cuando: una fecha = solo ese día; 'siempre' = hasta que la haga; sin mandar = se queda como estaba.
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(body.cuando || ''))) {
        if (body.cuando < hoyLocal() || body.cuando > sumarDias(hoyLocal(), 60)) return mal('Elige un día de hoy en adelante')
        Object.assign(campos, { dia_unico: body.cuando, fecha_limite: null })
      } else if (body.cuando === 'siempre') Object.assign(campos, { dia_unico: null, fecha_limite: null })
      else if (!id) return mal('Falta decir cuándo')
      return await hacer(id
        ? supabase.from('jarvis_tareas').update(campos).eq('id', id.slice(2))
        : supabase.from('jarvis_tareas').insert({ ...campos, creada_por: sesion.id }))
    }
    return mal('Acción no válida')
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e.message })
  }
}
