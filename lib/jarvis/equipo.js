import { hm, dowDe, sumarDias, hoyLocal, diaDe, horaDe, cargarVentaDelDia, r2, importe, NADIE } from './plan'
import { aperturaActual, alDia, armarTareas, datosDeFila, enFila, evaluar } from './turno'

// Quiénes son el equipo: los que tienen horario y los que han abierto caja en
// las últimas dos semanas (los horarios guardados no siempre están al corriente).
export async function colaboradoresActivos(supabase, hoy = hoyLocal()) {
  const [ho, ca] = await Promise.all([
    supabase.from('jarvis_horarios').select('usuario_id, dia, desde, hasta'),
    supabase.from('cortes_caja').select('tipo, colaborador_id, creado_en').gte('creado_en', `${sumarDias(hoy, -14)}T00:00:00`).order('creado_en').limit(1000),
  ])
  for (const r of [ho, ca]) if (r.error) throw new Error(r.error.message)
  const ids = [...new Set([...ho.data.map(h => h.usuario_id), ...ca.data.filter(c => c.tipo === 'apertura').map(c => c.colaborador_id)])].filter(Boolean)
  const { data, error } = await supabase.from('clientes').select('id, nombre, rol').in('id', ids.length ? ids : [NADIE])
  if (error) throw new Error(error.message)
  const gente = data.filter(g => g.rol === 'vendedor').map(g => ({
    id: g.id, nombre: String(g.nombre).trim().split(' ')[0].toLowerCase().replace(/^./, x => x.toUpperCase()),
    horarios: ho.data.filter(h => h.usuario_id === g.id),
  })).sort((a, b) => b.horarios.length - a.horarios.length || a.nombre.localeCompare(b.nombre))
  return { gente, movimientos: ca.data }
}

// La pantalla de Tareas del admin: qué tiene hoy cada quien, qué le sigue, lo
// que es para todos y lo que ya quedó puesto para otro día.
export async function listaEquipo(supabase) {
  const hoy = hoyLocal()
  const [{ gente, movimientos }, pts, pls, tus, apertura, venta, ventas] = await Promise.all([
    colaboradoresActivos(supabase, hoy),
    supabase.from('jarvis_tareas').select('*').eq('activa', true).order('creada_en'),
    supabase.from('jarvis_plantillas').select('*').eq('activa', true).eq('para', 'colaborador'),
    supabase.from('jarvis_turnos').select('*').eq('fecha', hoy),
    aperturaActual(supabase),
    cargarVentaDelDia(supabase, null, hoy),
    supabase.from('ventas_tienda').select('cantidad, precio_unitario, creado_en').gte('creado_en', `${sumarDias(hoy, -30)}T00:00:00`).lt('creado_en', `${hoy}T00:00:00`).limit(20000),
  ])
  for (const r of [pts, pls, tus, ventas]) if (r.error) throw new Error(r.error.message)
  const original = Object.fromEntries([...pts.data.map(t => [`p:${t.id}`, { ...t, puntual: true }]), ...pls.data.map(t => [t.id, t])])
  const ver = (t, extra = {}) => {
    const o = original[t.id]
    return {
      id: t.id, titulo: o?.titulo || t.titulo, detalle: o?.detalle || '', editable: !!o, puntual: !!o?.puntual,
      para: o?.puntual ? o.para_usuario : undefined, prioridad: o?.puntual ? o.prioridad : 2, es_venta: !!o?.es_venta, requiere_foto: !!o?.requiere_foto,
      dia_unico: o?.dia_unico || null, fecha_limite: o?.fecha_limite || null, hora: o && !o.puntual ? hm(o.hora) : null,
      meta: o && !o.puntual && o.verif !== 'foto' ? o.meta : null, ...extra,
    }
  }

  const personas = await Promise.all(gente.map(async g => {
    const suyos = movimientos.filter(m => m.colaborador_id === g.id && diaDe(m.creado_en) === hoy)
    const abrio = suyos.find(m => m.tipo === 'apertura')
    const abierto = apertura?.colaborador_id === g.id && diaDe(apertura.creado_en) === hoy
    const horario = g.horarios.find(h => h.dia === dowDe(hoy))
    const datos = await datosDeFila(supabase, { usuarioId: g.id, fecha: hoy, hora: abrio ? horaDe(abrio.creado_en) : horario ? hm(horario.desde) : null, guardar: false })
    const turno = tus.data.find(t => t.usuario_id === g.id)
    const suya = turno
      ? await evaluar(supabase, { usuarioId: g.id, fecha: hoy, tareas: abierto ? alDia(turno, datos.puntuales) : turno.tareas })
      : armarTareas(datos)
    const fila = enFila(datos)
    const grupo = Object.fromEntries(fila.map(x => [x.t.id, x.grupo]))
    return {
      id: g.id, nombre: g.nombre, abierto,
      abrio: abrio ? horaDe(abrio.creado_en) : null,
      cerro: abrio && !abierto ? horaDe(suyos.filter(m => m.tipo !== 'apertura').at(-1)?.creado_en || abrio.creado_en) : null,
      entra: horario ? hm(horario.desde) : null,
      // Con la lista ya armada el orden de hoy no cambia; sin abrir, sí.
      hoy: suya.map(t => ver(t, { hecha: t.hecha, actual: t.actual, lleva: t.meta, foto_url: t.foto_url || null, elegida: t.elegida, pasada: t.pasada, grupo: turno ? null : grupo[t.id] })),
      despues: fila.filter(x => !suya.some(s => s.id === x.t.id)).map(x => ver(x.t, { grupo: x.grupo })),
      orden: fila.map(x => x.t.id),
    }
  }))

  // Para todos: le sale a cada quien; aquí se ve quién ya la hizo.
  const comunes = pts.data.filter(t => !t.para_usuario && (t.dia_unico ? t.dia_unico === hoy : !t.fecha_limite || t.fecha_limite >= sumarDias(hoy, -2)))
  const { data: hs, error } = await supabase.from('jarvis_tareas_hechas').select('tarea_id, usuario_id, hecha_en').in('tarea_id', comunes.length ? comunes.map(t => t.id) : [NADIE])
  if (error) throw new Error(error.message)
  const todos = comunes.map(t => {
    const hechas = hs.filter(h => h.tarea_id === t.id && gente.some(g => g.id === h.usuario_id))
    return ver({ id: `p:${t.id}` }, { hecha: gente.length > 0 && hechas.length >= gente.length, ya: hechas.map(h => gente.find(g => g.id === h.usuario_id).nombre), ultima: hechas.map(h => diaDe(h.hecha_en)).sort().at(-1) })
  }).filter(t => !t.hecha || t.ultima === hoy)

  const porDia = {}
  for (const v of ventas.data) porDia[diaDe(v.creado_en)] = (porDia[diaDe(v.creado_en)] || 0) + importe(v)
  const dias = Object.values(porDia)
  return {
    hoy, personas, todos,
    adelante: pts.data.filter(t => t.dia_unico > hoy).sort((a, b) => a.dia_unico.localeCompare(b.dia_unico)).map(t => ver({ id: `p:${t.id}` })),
    venta: { hoy: venta.hoy, meta: venta.meta, normal: dias.length ? r2(dias.reduce((s, n) => s + n, 0) / dias.length) : null },
  }
}
