import { hm, dowDe, sumarDias, hoyLocal, diaDe, horaDe, cargarPuntuales, cargarOrden, rango } from './plan'

// El turno de un colaborador: 3 tareas al abrir la caja, una que elige él y
// cómo quedó todo al cerrar. El turno es de QUIEN ABRIÓ LA CAJA, no del horario
// guardado: los horarios cambian y nadie los actualiza.

export const CUANTAS = 3
// Estas no se ponen en la lista: abrir, vender y cortar pasan solas en todos los
// turnos, el relevo lo reemplaza el resumen de cierre, y abrir una pantalla
// ("visita") no demuestra que se haya hecho algo.
const FUERA = new Set(['apertura', 'corte', 'ventas', 'relevos', 'visita'])
const MEDIODIA = '14:30' // las actividades están escritas para mañana o para tarde

// Las que puede elegir por su cuenta. Todas se comprueban: con la base, con foto o con texto.
export const IDEAS = [
  { id: 'x:fotos', titulo: 'Ponerle foto a 3 productos', emoji: '📸', verif: 'fotos', meta: 3, enlace: '/pos/catalogo' },
  { id: 'x:vitrina', titulo: 'Acomodar la vitrina', emoji: '✨', verif: 'foto', meta: 1, enlace: null },
  { id: 'x:clientes', titulo: 'Confirmar 3 clientes con pedido en tienda', emoji: '📞', verif: 'seguimientos', meta: 3, enlace: null },
  { id: 'x:idea', titulo: 'Proponer qué traer de USA', emoji: '💡', verif: 'idea', meta: 1, enlace: null },
  { id: 'x:codigos', titulo: 'Cambiar 3 códigos GEN- por el real', emoji: '🏷️', verif: 'codigos', meta: 3, enlace: '/pos/catalogo' },
  { id: 'x:video', titulo: 'Subir 1 video de un producto', emoji: '🎬', verif: 'videos', meta: 1, enlace: '/pos/catalogo' },
]
export const ideasPara = (tareas) => IDEAS.filter(i => !(i.verif === 'fotos' && tareas.some(t => t.verif === 'fotos3'))).filter(i => i.verif === 'foto' || !tareas.some(t => t.verif === i.verif)).slice(0, 4)

const limpia = (t, extra = {}) => ({
  id: t.id, titulo: t.titulo, detalle: t.detalle || null, emoji: t.emoji || '📌', enlace: t.enlace || null,
  verif: t.verif || null, meta: Number(t.meta) || 1, xp: Number(t.xp) || 0, pasada: 0, antes: 0, elegida: false,
  actual: 0, hecha: false, hecha_en: null, foto_url: null, motivo: null, ...extra,
})

const delPlan = (t) => ({ ...t, verif: t.requiere_foto ? 'foto' : null, meta: 1 })

// Todo lo que tiene en la fila, en el orden en que le va a ir saliendo: lo
// urgente del admin, lo que dejó pendiente y lo demás. Dentro de cada grupo
// manda el orden que el admin acomodó; sin acomodar, lo que él agregó va antes
// que las actividades fijas del día.
export function enFila({ pendientes = [], puntuales = [], plantillas = [], orden = {}, dow, hora }) {
  const manana = (hora || '') < MEDIODIA
  const fijas = !hora ? [] : plantillas
    .filter(p => p.para === 'colaborador' && p.dias.includes(dow) && !FUERA.has(p.verif) && (hm(p.hora) < MEDIODIA) === manana)
    .sort((a, b) => rango(a) - rango(b) || hm(a.hora).localeCompare(hm(b.hora)))
  const plan = puntuales.filter(t => t.estado !== 'hecha').map(delPlan).sort((a, b) => a.prioridad - b.prioridad)
  const acomodar = l => [...l].sort((a, b) => (orden[a.id] ?? (a.puntual ? -1 : 999)) - (orden[b.id] ?? (b.puntual ? -1 : 999)))
  const vistas = new Set()
  return [
    ...acomodar(plan.filter(t => t.prioridad === 1)).map(t => ({ t, grupo: 'urgente' })),
    ...pendientes.map(t => ({ t, grupo: 'pendiente', extra: { pasada: (t.pasada || 0) + 1, antes: t.antes || 0 } })),
    ...acomodar([...plan.filter(t => t.prioridad !== 1), ...fijas]).map(t => ({ t, grupo: 'resto' })),
  ].filter(x => !vistas.has(x.t.id) && vistas.add(x.t.id))
}

// Qué le toca en un turno: lo primero de la fila. Nunca más de CUANTAS.
export function armarTareas(datos) {
  const lista = []
  for (const { t, extra } of enFila(datos)) {
    if (lista.length >= CUANTAS) break
    // No repetir dos que se cuenten igual ("5 fotos" y "3 fotos").
    if (lista.some(x => t.verif && t.verif !== 'foto' && x.verif === t.verif)) continue
    lista.push(limpia(t, extra))
  }
  return lista
}

// Lo que el admin cambió con el turno ya abierto: lo nuevo entra a la lista
// (lo urgente, lo de "solo hoy" y lo que agregó después de que abrió la caja),
// lo editado se actualiza y lo que quitó o pasó a otra persona sale.
export function alDia(fila, puntuales) {
  if (fila.resumen_en) return fila.tareas
  const plan = puntuales.map(delPlan)
  const quedan = fila.tareas.flatMap(x => {
    if (x.hecha || !x.id.startsWith('p:')) return [x]
    const t = plan.find(p => p.id === x.id)
    return t ? [{ ...x, titulo: t.titulo, detalle: t.detalle || null, verif: t.verif }] : []
  })
  const nuevas = plan.filter(t => t.estado !== 'hecha' && !fila.tareas.some(x => x.id === t.id)
    && (t.prioridad === 1 || t.dia_unico === fila.fecha || new Date(t.creada_en) > new Date(fila.creado_en)))
  return [...quedan, ...nuevas.map(t => limpia(t))]
}

// Turno abierto ahora mismo: el último movimiento de la caja, sin importar la
// fecha (igual que /api/caja?estado=turno).
export async function aperturaActual(supabase) {
  const { data, error } = await supabase.from('cortes_caja').select('id, tipo, colaborador_id, creado_en')
    .order('creado_en', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.tipo === 'apertura' ? data : null
}

// Cuánto lleva de cada tarea. Lo de foto y lo que se marca a mano ya viene guardado.
export async function evaluar(supabase, { usuarioId, fecha, tareas }) {
  const porBase = tareas.some(t => t.verif && !['foto', 'idea'].includes(t.verif))
  const [pr, ideas] = await Promise.all([
    porBase ? supabase.rpc('jarvis_progreso', { p_usuario: usuarioId, p_fecha: fecha }) : { data: {} },
    tareas.some(t => t.verif === 'idea')
      ? supabase.from('jarvis_avisos').select('id').eq('tipo', 'otro').eq('creado_por', usuarioId)
        .gte('creado_en', `${fecha}T00:00:00-07:00`).lt('creado_en', `${sumarDias(fecha, 1)}T00:00:00-07:00`)
      : { data: [] },
  ])
  if (pr.error) throw new Error(pr.error.message)
  if (ideas.error) throw new Error(ideas.error.message)
  return tareas.map(t => {
    // Lo que ya se dio por hecho no se le quita después.
    if (t.hecha || !t.verif || t.verif === 'foto') return { ...t, actual: t.hecha ? t.meta : 0 }
    // antes: lo que ya llevaba de turnos anteriores, si la arrastra.
    const n = (t.antes || 0) + (t.verif === 'idea' ? ideas.data.length : Number(pr.data?.[t.verif] || 0))
    const hecha = n >= t.meta
    return { ...t, actual: Math.min(n, t.meta), hecha, hecha_en: hecha ? new Date().toISOString() : null }
  })
}

export async function guardarTareas(supabase, fila, tareas, extra = {}) {
  const cambia = Object.keys(extra).length || JSON.stringify(tareas) !== JSON.stringify(fila.tareas)
  if (cambia) {
    const { error } = await supabase.from('jarvis_turnos').update({ tareas, ...extra }).eq('id', fila.id)
    if (error) throw new Error(error.message)
  }
  // Las fijas y las del plan también quedan en su tabla de siempre, para que
  // Números y el plan del admin sigan contando bien.
  const nuevas = tareas.filter(t => t.hecha && !fila.tareas.find(x => x.id === t.id)?.hecha)
  const plan = nuevas.filter(t => t.id.startsWith('p:'))
  const fijas = nuevas.filter(t => !/^[px]:/.test(t.id))
  if (plan.length) {
    const { error } = await supabase.from('jarvis_tareas_hechas').upsert(
      plan.map(t => ({ tarea_id: t.id.slice(2), usuario_id: fila.usuario_id, hecha_en: t.hecha_en, xp: t.xp || 0, foto_url: t.foto_url })),
      { onConflict: 'tarea_id,usuario_id', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  }
  if (fijas.length) {
    const { error } = await supabase.from('jarvis_hechas').upsert(
      fijas.map(t => ({ fecha: fila.fecha, plantilla_id: t.id, usuario_id: fila.usuario_id, estado: 'hecha', xp: t.xp || 0, auto: t.verif !== 'foto', hecha_en: t.hecha_en, foto_url: t.foto_url })),
      { onConflict: 'fecha,plantilla_id,usuario_id', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  }
  return { ...fila, ...extra, tareas }
}

async function pendientesDeAntes(supabase, usuarioId, fecha, guardar) {
  const { data, error } = await supabase.from('jarvis_turnos').select('*').eq('usuario_id', usuarioId)
    .lt('fecha', fecha).gte('fecha', sumarDias(fecha, -14)).order('fecha', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return []
  // Se vuelve a contar: pudo terminar algo entre el resumen y el corte.
  const tareas = await evaluar(supabase, { usuarioId, fecha: data.fecha, tareas: data.tareas })
  if (guardar) await guardarTareas(supabase, data, tareas)
  return tareas.filter(t => !t.hecha).map(t => ({ ...t, motivo: null }))
}

// Lo que hace falta para armar la fila de una persona ese día. `guardar: false`
// es para cuando solo se mira (la pantalla del admin).
export async function datosDeFila(supabase, { usuarioId, fecha, hora, guardar = true }) {
  const [pendientes, puntuales, orden, pl] = await Promise.all([
    pendientesDeAntes(supabase, usuarioId, fecha, guardar),
    cargarPuntuales(supabase, usuarioId, fecha),
    cargarOrden(supabase, usuarioId),
    supabase.from('jarvis_plantillas').select('*').eq('activa', true),
  ])
  if (pl.error) throw new Error(pl.error.message)
  // Lo pendiente se arrastra como está HOY: si el admin la editó, va con su
  // cambio; si la quitó o ya venció, no se arrastra.
  const vigente = Object.fromEntries([...puntuales.map(delPlan), ...pl.data, ...IDEAS].map(t => [t.id, t]))
  return {
    pendientes: pendientes.filter(t => vigente[t.id]).map(t => ({ ...vigente[t.id], pasada: t.pasada, antes: vigente[t.id].verif === t.verif ? t.actual : 0 })),
    puntuales, plantillas: pl.data, orden, dow: dowDe(fecha), hora,
  }
}

// El turno abierto de esta persona, con su avance al momento. Si acaba de abrir
// la caja, aquí se le arma la lista; al cerrar no (crear: false), porque no se
// le puede pedir cuentas de algo que nunca vio. null = no hay turno o lista.
export async function miTurno(supabase, usuarioId, { crear = true } = {}) {
  const apertura = await aperturaActual(supabase)
  if (!apertura || apertura.colaborador_id !== usuarioId) return null
  const fecha = diaDe(apertura.creado_en)
  const buscar = () => supabase.from('jarvis_turnos').select('*').eq('usuario_id', usuarioId).eq('fecha', fecha).maybeSingle()
  let { data: fila, error } = await buscar()
  if (error) throw new Error(error.message)
  if (!fila && !crear) return null
  if (!fila) {
    const tareas = armarTareas(await datosDeFila(supabase, { usuarioId, fecha, hora: horaDe(apertura.creado_en) }))
    // Dos pantallas abiertas a la vez: gana la primera y las dos leen la misma.
    const ins = await supabase.from('jarvis_turnos').upsert({ usuario_id: usuarioId, fecha, tareas }, { onConflict: 'usuario_id,fecha', ignoreDuplicates: true })
    if (ins.error) throw new Error(ins.error.message)
    ;({ data: fila, error } = await buscar())
    if (error || !fila) throw new Error(error?.message || 'No se pudo crear el turno')
  }
  const lista = crear ? alDia(fila, await cargarPuntuales(supabase, usuarioId, fecha)) : fila.tareas
  return guardarTareas(supabase, fila, await evaluar(supabase, { usuarioId, fecha, tareas: lista }))
}

// Lo que ve el admin: la semana (lunes a domingo) de cada colaborador.
export async function semanaEquipo(supabase, { desde, hoy = hoyLocal() }) {
  const hasta = sumarDias(desde, 7)
  const [tu, mo, co] = await Promise.all([
    supabase.from('jarvis_turnos').select('*').gte('fecha', desde).lt('fecha', hasta).order('fecha', { ascending: false }),
    supabase.from('cortes_caja').select('tipo, colaborador_id, creado_en').gte('creado_en', `${desde}T00:00:00`).lt('creado_en', `${sumarDias(hasta, 1)}T00:00:00`).order('creado_en').limit(1000),
    supabase.from('jarvis_comentarios').select('usuario_id, fecha, valoracion, comentario, leido_en').gte('fecha', desde).lt('fecha', hasta),
  ])
  for (const r of [tu, mo, co]) if (r.error) throw new Error(r.error.message)
  const ids = [...new Set([...tu.data.map(t => t.usuario_id), ...mo.data.map(m => m.colaborador_id)])].filter(Boolean)
  const { data: gente, error } = ids.length
    ? await supabase.from('clientes').select('id, nombre, rol').in('id', ids) : { data: [] }
  if (error) throw new Error(error.message)
  const equipo = gente.filter(g => g.rol === 'vendedor').map(g => ({ id: g.id, nombre: String(g.nombre).trim().split(' ')[0] }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
  // Cada corte cierra la última apertura de esa misma persona.
  const turnos = {}
  const abierta = {}
  for (const m of mo.data) {
    if (m.tipo === 'apertura') {
      const k = `${m.colaborador_id}|${diaDe(m.creado_en)}`
      abierta[m.colaborador_id] = k
      turnos[k] = { ...turnos[k], abrio: turnos[k]?.abrio || horaDe(m.creado_en), cerro: null }
    } else if (abierta[m.colaborador_id]) turnos[abierta[m.colaborador_id]].cerro = horaDe(m.creado_en)
  }
  const filas = await Promise.all(tu.data.map(async f => {
    const t = turnos[`${f.usuario_id}|${f.fecha}`] || {}
    // Solo se vuelve a contar lo que sigue abierto; lo cerrado ya quedó guardado.
    const tareas = t.cerro || f.fecha < hoy ? f.tareas : await evaluar(supabase, { usuarioId: f.usuario_id, fecha: f.fecha, tareas: f.tareas })
    return {
      usuario_id: f.usuario_id, fecha: f.fecha, tareas, pidieron: f.pidieron, resumen: !!f.resumen_en, abrio: t.abrio || null, cerro: t.cerro || null,
      comentario: co.data.find(c => c.usuario_id === f.usuario_id && c.fecha === f.fecha) || null,
    }
  }))
  return { desde, hoy, equipo, turnos: filas.filter(f => equipo.some(g => g.id === f.usuario_id)) }
}
