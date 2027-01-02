'use client'
// Las tareas del equipo en columnas: una por persona y otra para todos.
import { useCallback, useEffect, useState } from 'react'
import { Camera, Check, ChevronDown, ChevronUp, Pencil, Plus, Tag, Trash2, Users } from 'lucide-react'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { Falla, pedir } from '@/app/components/turno/Piezas'
import { MetaVenta, diaChip, diaLargo, diaNombre, hora12, sumar, useAviso } from './Piezas'

const RUTA = '/api/jarvis/equipo-lista'
const IDEAS = [['Recibir y acomodar la paquetería'], ['Avisar a 5 clientes que ya llegó su pedido', 1], ['Ofrecer algo extra en caja', 1], ['Acomodar al frente lo que más se vende', 1], ['Etiquetar y acomodar la mercancía nueva']]
const cuando = (t, hoy) => !t.editable ? 'La eligió por su cuenta' : !t.puntual ? `Diario, ${hora12(t.hora)}` : t.dia_unico ? (t.dia_unico === hoy ? 'Solo hoy' : diaNombre(t.dia_unico)) : t.fecha_limite ? `Vence el ${diaLargo(t.fecha_limite)}` : 'Hasta que la haga'

function Fila({ t, hoy, onEditar, onMover, arriba, abajo }) {
  const notas = [
    t.hecha ? 'Hecha' : cuando(t, hoy), t.para === null && !t.ya && 'para todos',
    !t.hecha && t.lleva > 1 && `lleva ${t.actual} de ${t.lleva}`,
    !t.hecha && t.pasada > 0 && `pendiente desde hace ${t.pasada === 1 ? '1 turno' : `${t.pasada} turnos`}`,
    !t.hecha && t.ya?.length > 0 && `ya la hizo ${t.ya.join(' y ')}`,
  ].filter(Boolean).join(', ')
  const cuerpo = <><b>{t.titulo}</b><span className="cj-su">{notas}</span>
    {!t.hecha && (t.prioridad !== 2 || t.es_venta || t.requiere_foto) && <span className="ch-sellos">
      {t.prioridad === 1 && <span className="cj-sello mal">Urgente</span>}{t.prioridad === 3 && <span className="cj-sello">Puede esperar</span>}
      {t.es_venta && <span className="cj-sello ok"><Tag size={14} aria-hidden />Venta</span>}{t.requiere_foto && <span className="cj-sello az"><Camera size={14} aria-hidden />Con foto</span>}
    </span>}</>
  return (
    <div className={`ch-tk${t.hecha ? ' ok' : ''}${t.prioridad === 1 ? ' p1' : ''}`}>
      {t.editable && !(t.hecha && t.puntual) ? <button type="button" className="ch-tkb" aria-label={`Cambiar: ${t.titulo}`} onClick={() => onEditar(t)}>{cuerpo}</button> : <div className="ch-tkb">{cuerpo}</div>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {t.foto_url && <a className="ch-foto" href={t.foto_url} target="_blank" rel="noreferrer"><img src={t.foto_url} alt={`Foto: ${t.titulo}`} loading="lazy" /></a>}
      {t.hecha ? <span className="ch-pal"><Check size={20} aria-hidden /></span> : onMover && (arriba || abajo) ? (
        <span className="ch-mv"><button type="button" disabled={!arriba} aria-label={`Subir: ${t.titulo}`} onClick={() => onMover(t, arriba)}><ChevronUp size={20} aria-hidden /></button>
          <button type="button" disabled={!abajo} aria-label={`Bajar: ${t.titulo}`} onClick={() => onMover(t, abajo)}><ChevronDown size={20} aria-hidden /></button></span>
      ) : null}
    </div>
  )
}

function Persona({ p, hoy, onEditar, onMover, onNueva }) {
  const todas = [...p.hoy, ...p.despues]
  const hechas = p.hoy.filter(t => t.hecha).length
  const estado = p.cerro ? `Cerró a las ${hora12(p.cerro)}` : p.abrio ? `En turno desde las ${hora12(p.abrio)}` : p.entra ? `Entra a las ${hora12(p.entra)}` : 'Hoy no le toca turno'
  const fila = t => {
    const i = todas.indexOf(t), junto = n => { const o = todas[i + n]; return t.grupo && t.grupo !== 'pendiente' && o?.grupo === t.grupo ? o : null }
    return <Fila key={t.id} t={t} hoy={hoy} onEditar={onEditar} onMover={onMover} arriba={junto(-1)} abajo={junto(1)} />
  }
  return (
    <section className="pv-vidrio cj-ta">
      <div className="cj-quien"><span className="cj-ini">{p.nombre[0]}</span><div><b>{p.nombre}</b><span className="cj-su">{estado}</span></div>
        {p.abrio && p.hoy.length > 0 && <span className={`cj-sello ${hechas === p.hoy.length ? 'ok' : 'ojo'}`}>{hechas} de {p.hoy.length}</span>}</div>
      {p.hoy.map(fila)}
      {!todas.length && <p className="cj-su">No tiene tareas.</p>}
      {p.despues.length > 0 && <><h3>En sus siguientes turnos</h3>{p.despues.map(fila)}</>}
      <button type="button" className="ch-agr" onClick={onNueva}><Plus size={20} aria-hidden />Agregar a {p.nombre}</button>
    </section>
  )
}

export default function Tareas() {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [ed, setEd] = useState(null)
  const [aviso, avisar] = useAviso()
  const cargar = useCallback(async () => {
    const r = await pedir(RUTA, null, 20000)
    if (r.ok) { setD(r); setError('') } else setError(r.mensaje || 'No se pudo cargar')
  }, [])
  useEffect(() => {
    const ver = () => { if (!document.hidden) cargar() }
    ver()
    const t = setInterval(ver, 60000)
    return () => clearInterval(t)
  }, [cargar])
  if (!d) return error ? <Falla>{error}</Falla> : <div className="pv-vidrio cj-espera">Cargando las tareas…</div>

  const mandar = async (cuerpo, listo, deshacer) => {
    const r = await pedir(RUTA, cuerpo, 15000)
    if (!r.ok) { setError(r.mensaje || 'No se pudo guardar'); return r }
    await cargar()
    if (listo) avisar(listo, deshacer)
    return r
  }
  // Se cambia de lugar con la de junto, y se guarda la fila completa.
  const mover = p => (t, o) => {
    const fila = p.orden.filter(id => id !== t.id)
    fila.splice(fila.indexOf(o.id) + (p.orden.indexOf(o.id) > p.orden.indexOf(t.id) ? 1 : 0), 0, t.id)
    const puesto = l => [...l].sort((a, b) => fila.indexOf(a.id) - fila.indexOf(b.id))
    setD(x => ({ ...x, personas: x.personas.map(q => {
      if (q.id !== p.id) return q
      // Sin turno abierto, las primeras de la fila son las de hoy.
      const todas = q.abrio ? null : puesto([...q.hoy, ...q.despues])
      return { ...q, orden: fila, hoy: todas ? todas.slice(0, q.hoy.length) : q.hoy, despues: todas ? todas.slice(q.hoy.length) : puesto(q.despues) }
    }) }))
    mandar({ accion: 'orden', listas: [{ usuario_id: p.id, items: fila }] })
  }
  const nueva = (para, p) => setEd({ titulo: '', detalle: '', para, cuando: !p || p.abierto || (p.entra && !p.cerro) ? d.hoy : 'siempre', prioridad: 2, es_venta: false, requiere_foto: false, puntual: true })
  const editar = t => setEd({ ...t, cuando: t.dia_unico || (t.fecha_limite ? 'limite' : 'siempre') })
  const quitar = async t => {
    setEd(null)
    await mandar({ accion: 'quitar', id: t.id }, 'Tarea quitada', () => mandar({ accion: 'reponer', id: t.id }, 'Tarea de regreso'))
  }
  return (
    <>
      <Falla>{error}</Falla>
      <Meta venta={d.venta} onListo={async t => { await cargar(); avisar(t) }} />
      <div className="ch-cols">
        {d.personas.map(p => <Persona key={p.id} p={p} hoy={d.hoy} onEditar={editar} onMover={mover(p)} onNueva={() => nueva(p.id, p)} />)}
        <section className="pv-vidrio cj-ta">
          <div className="cj-quien"><span className="cj-ini t"><Users size={20} aria-hidden /></span><div><b>Todos</b><span className="cj-su">Le salen a cada quien</span></div></div>
          {d.todos.map(t => <Fila key={t.id} t={t} hoy={d.hoy} onEditar={editar} />)}
          <button type="button" className="ch-agr" onClick={() => nueva(null)}><Plus size={20} aria-hidden />Agregar para todos</button>
        </section>
      </div>
      {d.adelante.length > 0 && (
        <section className="pv-vidrio cj-ta"><h2>Más adelante</h2>
          <div className="ch-cols">{d.adelante.map(t => (
            <button key={t.id} type="button" className={`ch-mini${t.prioridad === 1 ? ' p1' : ''}`} onClick={() => editar(t)}>
              <span className="cj-su">{diaNombre(t.dia_unico)}, {d.personas.find(p => p.id === t.para)?.nombre || 'Todos'}</span>{t.titulo}
            </button>
          ))}</div>
        </section>
      )}
      {ed && <Editar inicial={ed} d={d} onCerrar={() => setEd(null)} onQuitar={() => quitar(ed)} onGuardar={async (cuerpo, listo) => { const r = await mandar(cuerpo, listo); if (r.ok) setEd(null); return r }} />}
      {aviso}
    </>
  )
}

function Meta({ venta, onListo }) {
  const [monto, setMonto] = useState(null) // null = sin abrir
  const [error, setError] = useState('')
  const guardar = async e => {
    e.preventDefault()
    const r = await pedir('/api/jarvis/tareas', { accion: 'meta_venta', monto: Number(monto) || 0 })
    if (!r.ok) return setError(r.mensaje || 'No se pudo guardar')
    setMonto(null); setError('')
    onListo(Number(monto) ? 'Meta guardada' : 'Meta quitada')
  }
  return (
    <>
      <MetaVenta venta={venta}>
        {monto === null ? <button type="button" className="pv-claro" onClick={() => setMonto(String(venta.meta || ''))}><Pencil size={17} aria-hidden />{venta.meta ? 'Cambiar meta' : 'Poner meta'}</button> : (
          <form onSubmit={guardar}><input className="tn-tx" autoFocus inputMode="numeric" aria-label="Meta del día" placeholder="3000" value={monto} onChange={e => setMonto(e.target.value.replace(/\D/g, ''))} /><button className="pv-btn">Guardar</button></form>
        )}
      </MetaVenta>
      <Falla>{error}</Falla>
    </>
  )
}

function Editar({ inicial, d, onCerrar, onGuardar, onQuitar }) {
  const [e, setE] = useState(inicial)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const pon = x => setE(v => ({ ...v, ...x }))
  const op = (k, v, texto) => <button key={String(v)} type="button" className="tn-ch" aria-pressed={e[k] === v} onClick={() => pon({ [k]: v })}>{texto}</button>
  const quien = d.personas.find(p => p.id === e.para)
  const noHoy = e.puntual && e.cuando === d.hoy && quien && !quien.abierto && (quien.cerro || !quien.entra)
  const guardar = async ev => {
    ev.preventDefault()
    setOcupado(true); setError('')
    const r = await onGuardar({ accion: 'guardar', id: e.id, titulo: e.titulo, detalle: e.detalle, para: e.para, cuando: e.cuando === 'limite' ? undefined : e.cuando, prioridad: e.prioridad, es_venta: e.es_venta, requiere_foto: e.requiere_foto, hora: e.hora, meta: e.meta },
      e.id ? 'Cambio guardado' : `Tarea enviada a ${quien?.nombre || 'todos'}`)
    if (!r.ok) { setError(r.mensaje || 'No se pudo guardar'); setOcupado(false) }
  }
  return (
    <Ventana titulo={e.id ? 'Cambiar tarea' : 'Nueva tarea'} onCerrar={onCerrar}>
      <form className="ct-ficha tn ch-ven" onSubmit={guardar}>
        <div className="cj-pie"><h2>{e.id ? 'Cambiar tarea' : 'Nueva tarea'}</h2><Cerrar onClick={onCerrar} /></div>
        <input className="tn-tx" autoFocus={!e.id} aria-label="Qué hay que hacer" placeholder="¿Qué hay que hacer?" maxLength={120} value={e.titulo} onChange={x => pon({ titulo: x.target.value })} />
        <input className="tn-tx" aria-label="Detalle" placeholder="Detalle, si hace falta" maxLength={300} value={e.detalle} onChange={x => pon({ detalle: x.target.value })} />
        {!e.id && <div className="tn-chs ch-ideas">{IDEAS.map(([t, v]) => <button key={t} type="button" className="tn-ch" onClick={() => pon({ titulo: t, es_venta: !!v })}>{t}</button>)}</div>}
        {e.puntual ? <>
          <div><h3>¿Para quién?</h3><div className="tn-chs">{d.personas.map(p => op('para', p.id, p.nombre))}{op('para', null, 'Todos')}</div></div>
          <div><h3>¿Cuándo?</h3><div className="tn-chs">
            {e.fecha_limite && op('cuando', 'limite', `Vence el ${diaLargo(e.fecha_limite)}`)}
            {op('cuando', d.hoy, 'Solo hoy')}{op('cuando', 'siempre', 'Hasta que la haga')}
            {[1, 2, 3, 4, 5, 6].map(n => sumar(d.hoy, n)).map(f => op('cuando', f, diaChip(f)))}
            {e.dia_unico > sumar(d.hoy, 6) && op('cuando', e.dia_unico, diaChip(e.dia_unico))}
          </div></div>
          {noHoy && <div className="ch-ojo">{quien.cerro ? `${quien.nombre} ya cerró su turno de hoy.` : `Hoy no le toca turno a ${quien.nombre}.`} Si no abre la caja, no la verá.</div>}
          <div><h3>Importancia</h3><div className="tn-chs">{op('prioridad', 1, 'Urgente')}{op('prioridad', 2, 'Normal')}{op('prioridad', 3, 'Puede esperar')}</div></div>
          <div className="tn-chs">
            <button type="button" className="tn-ch" aria-pressed={e.requiere_foto} onClick={() => pon({ requiere_foto: !e.requiere_foto })}><Camera size={17} aria-hidden />Pedir foto</button>
            <button type="button" className="tn-ch" aria-pressed={e.es_venta} onClick={() => pon({ es_venta: !e.es_venta })}><Tag size={17} aria-hidden />Es de venta</button>
          </div>
        </> : <>
          <div className="ch-dos">
            {e.meta != null && <label><h3>¿Cuántos?</h3><input className="tn-tx" type="number" required min={1} max={50} value={e.meta} onChange={x => { const v = x.target.value; pon({ meta: v, titulo: v ? e.titulo.replace(/\d+/, v) : e.titulo }) }} /></label>}
            <label><h3>¿A qué hora?</h3><input className="tn-tx" type="time" required value={e.hora} onChange={x => pon({ hora: x.target.value })} /></label>
          </div>
          <p className="cj-su">Es una tarea fija: el cambio queda para todos los días que toca y para quien tenga ese turno.</p>
        </>}
        <Falla>{error}</Falla>
        <button className="pv-btn pv-cobrar" disabled={ocupado || !e.titulo.trim()}>{ocupado ? 'Guardando…' : e.id ? 'Guardar' : `Mandar a ${quien?.nombre || 'todos'}`}</button>
        {e.id && <button type="button" className="pv-claro" onClick={onQuitar}><Trash2 size={17} aria-hidden />Quitar tarea</button>}
      </form>
    </Ventana>
  )
}
