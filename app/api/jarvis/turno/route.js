import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { hoyLocal, sumarDias, dowDe } from '@/lib/jarvis/plan'
import { MOTIVOS } from '@/lib/jarvis/motivos'
import { IDEAS, ideasPara, miTurno, guardarTareas, semanaEquipo, evaluar } from '@/lib/jarvis/turno'

export const dynamic = 'force-dynamic'

const mal = (mensaje, status = 400) => NextResponse.json({ ok: false, mensaje }, { status })
const lunesDe = (f) => sumarDias(f, 1 - dowDe(f))

const responder = (turno, extra = {}) => NextResponse.json({
  ok: true,
  turno: turno && { fecha: turno.fecha, tareas: turno.tareas, pidieron: turno.pidieron, resumen_en: turno.resumen_en },
  ideas: turno && !turno.tareas.some(t => t.elegida) ? ideasPara(turno.tareas) : [],
  ...extra,
})

// Colaborador: su turno abierto con el avance al momento, su semana y lo que le
// contestaron. Admin con ?equipo=1[&semana=AAAA-MM-DD]: cómo cerró cada quien.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return mal('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  const url = new URL(req.url)
  const hoy = hoyLocal()
  try {
    if (url.searchParams.get('equipo')) {
      if (sesion.rol !== 'admin') return mal('Solo el admin', 403)
      const pedida = String(url.searchParams.get('semana') || '')
      const dia = /^\d{4}-\d{2}-\d{2}$/.test(pedida) && pedida <= hoy ? pedida : hoy
      return NextResponse.json({ ok: true, ...(await semanaEquipo(supabase, { desde: lunesDe(dia), hoy })) })
    }
    if (sesion.rol === 'admin') return responder(null)
    const turno = await miTurno(supabase, sesion.id, { crear: !url.searchParams.get('cierre') })
    const [se, co] = await Promise.all([
      supabase.from('jarvis_turnos').select('fecha, tareas').eq('usuario_id', sesion.id).gte('fecha', lunesDe(hoy)).order('fecha'),
      supabase.from('jarvis_comentarios').select('id, fecha, valoracion, comentario, leido_en').eq('usuario_id', sesion.id)
        .gte('fecha', sumarDias(hoy, -14)).is('leido_en', null).order('fecha', { ascending: false }).limit(1).maybeSingle(),
    ])
    if (se.error) throw new Error(se.error.message)
    return responder(turno, {
      semana: se.data.map(f => ({ fecha: f.fecha, total: f.tareas.length, hechas: f.tareas.filter(t => t.hecha).length })),
      mensaje: co.data || null,
    })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e.message })
  }
}

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return mal('No autorizado', 401)
  if (sesion.rol === 'admin') return mal('Las tareas del turno son de los colaboradores')
  const supabase = supabaseConSesion(sesion)
  const body = await req.json().catch(() => ({}))
  try {
    const fila = await miTurno(supabase, sesion.id, { crear: false })
    if (!fila) return mal('No tienes turno abierto', 409)

    if (body.accion === 'elegir') {
      const idea = IDEAS.find(i => i.id === body.id)
      if (!idea) return mal('Elige una de la lista')
      const elegida = fila.tareas.find(t => t.elegida)
      if (elegida?.hecha) return mal('La que elegiste ya está hecha')
      const resto = fila.tareas.filter(t => !t.elegida)
      if (!ideasPara(resto).some(i => i.id === idea.id) || resto.some(t => t.id === idea.id)) return mal('Esa ya está en tu lista')
      const tareas = await evaluar(supabase, {
        usuarioId: sesion.id, fecha: fila.fecha,
        tareas: [...resto, { ...idea, detalle: null, pasada: 0, elegida: true, actual: 0, hecha: false, hecha_en: null, foto_url: null, motivo: null }],
      })
      return responder(await guardarTareas(supabase, fila, tareas))
    }

    if (body.accion === 'hecha') {
      const t = fila.tareas.find(x => x.id === body.id)
      if (!t) return mal('Esa tarea no está en tu lista')
      if (t.hecha) return responder(fila)
      const foto = /^https:\/\//.test(String(body.foto_url || '')) ? String(body.foto_url) : null
      let tareas = fila.tareas
      if (t.verif === 'idea') {
        const texto = String(body.texto || '').trim().slice(0, 500)
        if (texto.length < 3) return mal('Escribe qué traerías')
        const { error } = await supabase.from('jarvis_avisos').insert({ tipo: 'otro', texto: `Idea para traer de USA: ${texto}`, creado_por: sesion.id })
        if (error) throw new Error(error.message)
        tareas = await evaluar(supabase, { usuarioId: sesion.id, fecha: fila.fecha, tareas })
      } else {
        if (t.verif && t.verif !== 'foto') return mal('Esta se marca sola cuando la haces')
        if (t.verif === 'foto' && !foto) return mal('Toma la foto para marcarla')
        tareas = tareas.map(x => x.id === t.id ? { ...x, hecha: true, actual: x.meta, hecha_en: new Date().toISOString(), foto_url: foto, motivo: null } : x)
      }
      return responder(await guardarTareas(supabase, fila, tareas))
    }

    // Resumen antes del corte. Cada pendiente necesita su motivo; el corte NO
    // depende de esto (la caja sigue aunque esta llamada falle).
    if (body.accion === 'cerrar') {
      const motivos = body.motivos || {}
      if (fila.tareas.some(t => !t.hecha && !MOTIVOS.some(m => m.v === motivos[t.id]))) return mal('Falta decir qué pasó con una tarea')
      const pidieron = String(body.pidieron || '').trim().slice(0, 500) || null
      if (pidieron && pidieron !== fila.pidieron) {
        const { error } = await supabase.from('jarvis_avisos').insert({ tipo: 'pidieron', texto: pidieron, creado_por: sesion.id })
        if (error) throw new Error(error.message)
      }
      const tareas = fila.tareas.map(t => ({ ...t, motivo: t.hecha ? null : motivos[t.id] }))
      return responder(await guardarTareas(supabase, fila, tareas, { pidieron, resumen_en: new Date().toISOString() }))
    }
    return mal('Acción no válida')
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e.message })
  }
}
