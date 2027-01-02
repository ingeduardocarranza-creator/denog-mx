import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { hoyLocal, sumarDias, r2, importe, diaDe, NADIE } from '@/lib/jarvis/plan'
import { colaboradoresActivos } from '@/lib/jarvis/equipo'

export const dynamic = 'force-dynamic'

// Números para el admin: la tienda por día contra la meta y, por colaborador,
// cuánto cumple y cuánto vende (tienda, sin encargos). El turno de cada quien
// sale de la caja que abrió y cerró, no del horario guardado.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const dias = Math.min(30, Math.max(3, Number(new URL(req.url).searchParams.get('dias')) || 14))
  try {
    const hoy = hoyLocal()
    const desde = sumarDias(hoy, -(dias - 1))
    const { gente } = await colaboradoresActivos(supabase, hoy)
    const ids = gente.length ? gente.map(g => g.id) : [NADIE]
    const rs = await Promise.all([
      supabase.from('jarvis_config').select('valor').eq('clave', 'meta_venta_diaria').maybeSingle(),
      supabase.from('ventas_tienda').select('cantidad, precio_unitario, vendedor_id, creado_en')
        .gte('creado_en', `${desde}T00:00:00`).lt('creado_en', `${sumarDias(hoy, 1)}T00:00:00`).limit(20000),
      supabase.from('cortes_caja').select('tipo, colaborador_id, creado_en').gte('creado_en', `${desde}T00:00:00`).in('colaborador_id', ids).order('creado_en').limit(1000),
      supabase.from('jarvis_turnos').select('usuario_id, fecha, tareas').gte('fecha', desde).in('usuario_id', ids),
      supabase.from('jarvis_aperturas').select('usuario_id, fecha, ultima_en').gte('fecha', desde).in('usuario_id', ids),
    ])
    for (const r of rs) if (r.error) throw new Error(r.error.message)
    const [cfg, ventas, cortes, turnos, aperturas] = rs.map(r => r.data)
    const suma = l => r2(l.reduce((s, v) => s + importe(v), 0))

    const tienda = Array.from({ length: dias }, (_, i) => sumarDias(desde, i))
      .map(fecha => ({ fecha, total: suma(ventas.filter(v => diaDe(v.creado_en) === fecha)) }))

    const colaboradores = gente.map(({ id, nombre }) => {
      const abierta = []
      for (const c of cortes.filter(x => x.colaborador_id === id)) {
        if (c.tipo === 'apertura') abierta.push({ desde: c.creado_en, hasta: null })
        else if (abierta.length && !abierta.at(-1).hasta) abierta.at(-1).hasta = c.creado_en
      }
      // Una caja que se quedó sin cerrar cuenta solo hasta el final de ese día.
      const enTurno = v => abierta.some(a => v.creado_en >= a.desde && v.creado_en <= (a.hasta || `${diaDe(a.desde)}T99`))
      const tareas = turnos.filter(t => t.usuario_id === id).flatMap(t => t.tareas)
      const puestas = tareas.filter(t => t.id.startsWith('p:'))
      const abrio = aperturas.filter(a => a.usuario_id === id)
      const jornadas = new Set(abierta.map(a => diaDe(a.desde)))
      return {
        usuario_id: id, nombre,
        cumplimiento_pct: tareas.length ? Math.round(tareas.filter(t => t.hecha).length / tareas.length * 100) : null,
        puestas: puestas.length, puestas_hechas: puestas.filter(t => t.hecha).length,
        turnos: jornadas.size, abrio_chapo: abrio.filter(a => jornadas.has(a.fecha)).length,
        ultima_apertura: abrio.map(a => a.ultima_en).filter(Boolean).sort().at(-1) || null,
        vendido: suma(ventas.filter(v => v.vendedor_id === id)), vendido_en_turno: suma(ventas.filter(enTurno)),
      }
    })
    return NextResponse.json({ ok: true, hoy, meta: Number(cfg?.valor?.monto) || null, tienda, colaboradores })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e.message })
  }
}
