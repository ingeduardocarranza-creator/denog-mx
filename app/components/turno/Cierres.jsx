'use client'
// Para el admin: cómo cerró cada colaborador, la semana y por qué no se hizo.
import { useCallback, useEffect, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Circle, Lightbulb, ShoppingBag, X } from 'lucide-react'
import { MOTIVOS, motivoDe } from '@/lib/jarvis/motivos'
import { Falla, pedir, textoComentario } from './Piezas'

const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const sumar = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const largo = f => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${f}T12:00:00Z`))
const corto = f => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${f}T12:00:00Z`))
const hora = h => { const [a, b] = h.split(':').map(Number); return `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'am' : 'pm'}` }
const hechasDe = t => t.tareas.filter(x => x.hecha).length
const color = t => { const p = t.tareas.length ? hechasDe(t) / t.tareas.length : 0; return p >= 1 ? 'c3' : p >= .6 ? 'c2' : p >= .4 ? 'c1' : 'c0' }
const RESPUESTAS = [[3, 'Buen trabajo'], [2, 'Mañana lo vemos juntos'], [1, 'Esto urge']]

function Cierre({ c, nombre, hoy, onListo }) {
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const contestar = async (valoracion, comentario) => {
    setOcupado(true); setError('')
    const r = await pedir('/api/jarvis/revision', { accion: 'comentar', usuario_id: c.usuario_id, fecha: c.fecha, valoracion, comentario })
    if (r.ok) { setTexto(''); await onListo() } else setError(r.mensaje || 'No se pudo enviar')
    setOcupado(false)
  }
  const n = hechasDe(c)
  const enTurno = !c.cerro && c.fecha === hoy
  const estado = c.cerro ? `Cerró a las ${hora(c.cerro)}${c.resumen ? '' : ', sin revisar su resumen'}` : enTurno ? `En turno${c.abrio ? ` desde las ${hora(c.abrio)}` : ''}` : 'No ha cerrado su caja'
  return (
    <section className="pv-vidrio cj-ta">
      <div className="cj-quien"><span className="cj-ini">{nombre[0]}</span><div><b>{nombre}</b><span className="cj-su">{estado}</span></div>
        <span className={`cj-sello ${n === c.tareas.length ? 'ok' : 'ojo'}`}>{n} de {c.tareas.length}</span></div>
      {c.tareas.map(t => (
        <div key={t.id} className={`tn-li${t.hecha ? ' tn-ok' : enTurno ? ' tn-va' : ''}`}>
          {t.hecha ? <Check size={21} aria-hidden /> : enTurno ? <Circle size={21} aria-hidden /> : <X size={21} aria-hidden />}
          <div>{t.titulo}
            {(!t.hecha || t.elegida) && <small>{[
              t.elegida && 'La eligió por su cuenta',
              !t.hecha && t.meta > 1 && `${enTurno ? 'Lleva' : 'Hizo'} ${t.actual} de ${t.meta}`,
              !t.hecha && t.motivo && `Dijo: ${motivoDe(t.motivo)?.t.toLowerCase()}`,
              !t.hecha && t.pasada > 0 && `Pendiente desde hace ${t.pasada === 1 ? '1 turno' : `${t.pasada} turnos`}`,
            ].filter(Boolean).join('. ')}</small>}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {t.foto_url && <a href={t.foto_url} target="_blank" rel="noreferrer"><img src={t.foto_url} alt={`Foto: ${t.titulo}`} loading="lazy" /></a>}
        </div>
      ))}
      {c.pidieron && <div className="tn-no"><ShoppingBag size={22} aria-hidden /><div><small>Le pidieron y no había</small>{c.pidieron}</div></div>}
      {c.comentario && <div className="cj-bien"><Check size={21} aria-hidden /> <span>Le contestaste: {textoComentario(c.comentario)}{c.comentario.leido_en ? ' (ya lo vio)' : ''}</span></div>}
      <div className="tn-chs">{RESPUESTAS.map(([v, t]) => <button key={v} type="button" className="tn-ch" disabled={ocupado} onClick={() => contestar(v, t)}>{t}</button>)}</div>
      <form className="tn-chs" style={{ flexWrap: 'nowrap' }} onSubmit={e => { e.preventDefault(); contestar(null, texto) }}>
        <input className="tn-tx" aria-label={`Escribirle a ${nombre}`} placeholder={`O escríbele a ${nombre}`} maxLength={400} value={texto} onChange={e => setTexto(e.target.value)} />
        <button type="submit" className="pv-claro" disabled={ocupado || !texto.trim()}>Enviar</button>
      </form>
      <Falla>{error}</Falla>
    </section>
  )
}

export default function Cierres() {
  const [d, setD] = useState(null)
  const [semana, setSemana] = useState('')
  const [dia, setDia] = useState(null)
  const [error, setError] = useState('')
  const cargar = useCallback(async () => {
    const r = await pedir(`/api/jarvis/turno?equipo=1${semana ? `&semana=${semana}` : ''}`, null, 20000)
    if (r.ok) { setD(r); setError('') } else setError(r.mensaje || 'No se pudo cargar')
  }, [semana])
  useEffect(() => {
    const ver = () => { if (!document.hidden) cargar() }
    ver()
    const t = setInterval(ver, 60000)
    return () => clearInterval(t)
  }, [cargar])

  if (!d) return error ? <Falla>{error}</Falla> : <div className="pv-vidrio cj-espera">Cargando los cierres…</div>

  const dias = Array.from({ length: 7 }, (_, i) => sumar(d.desde, i))
  // Sin elegir día: el último que tenga algo.
  const ver = dias.includes(dia) ? dia : d.turnos[0]?.fecha || (dias.includes(d.hoy) ? d.hoy : d.desde)
  const delDia = d.turnos.filter(t => t.fecha === ver)
  const nombre = id => d.equipo.find(g => g.id === id)?.nombre || 'Sin nombre'
  const faltas = d.turnos.flatMap(t => t.tareas.filter(x => !x.hecha && x.motivo))
  const razones = MOTIVOS.map(m => ({ ...m, n: faltas.filter(f => f.motivo === m.v).length })).filter(m => m.n).sort((a, b) => b.n - a.n)
  const repite = razones.find(r => r.n >= 3)
  const mueve = n => { setDia(null); setSemana(sumar(d.desde, n)) }
  return (
    <>
      <Falla>{error}</Falla>
      <div className="tn-dos">
        <div className="tn-col">
          <section className="pv-vidrio cj-ta">
            <div className="cj-pie"><h2>Semana del {corto(d.desde)}</h2>
              <div className="cj-fecha"><button type="button" aria-label="Semana anterior" onClick={() => mueve(-7)}><ChevronLeft size={21} /></button><button type="button" aria-label="Semana siguiente" disabled={dias.includes(d.hoy)} onClick={() => mueve(7)}><ChevronRight size={21} /></button></div></div>
            {d.equipo.length ? (
              <div className="tn-sem"><span />{dias.map((f, i) => <span key={f}>{LETRAS[i]}</span>)}
                {d.equipo.map(g => [<b key={g.id}>{g.nombre}</b>, ...dias.map(f => {
                  const t = d.turnos.find(x => x.usuario_id === g.id && x.fecha === f)
                  return t ? <button key={g.id + f} type="button" className={color(t)} aria-pressed={f === ver} aria-label={`${g.nombre}, ${largo(f)}: ${hechasDe(t)} de ${t.tareas.length}`} onClick={() => setDia(f)}>{hechasDe(t)}/{t.tareas.length}</button> : <i key={g.id + f}>-</i>
                })])}
              </div>
            ) : <p className="cj-su">Nadie del equipo ha abierto caja esta semana.</p>}
          </section>
          <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: -.5 }}>{ver === d.hoy ? 'Hoy' : largo(ver).replace(/^./, x => x.toUpperCase())}</h2>
          {delDia.map(c => <Cierre key={c.usuario_id + c.fecha} c={c} nombre={nombre(c.usuario_id)} hoy={d.hoy} onListo={cargar} />)}
          {!delDia.length && <section className="pv-vidrio cj-espera">Aquí sale el cierre de cada colaborador. Su lista empieza cuando abre la caja.</section>}
        </div>
        <section className="pv-vidrio cj-ta">
          <h2>Por qué no se hizo</h2>
          {razones.length ? <div className="tn-ra">{razones.map(r => [<span key={r.v}>{r.t}</span>, <b key={r.v + 'n'}>{r.n}</b>, <i key={r.v + 'b'} style={{ width: `${(r.n / razones[0].n) * 100}%` }} />])}</div> : <p className="cj-su">Sin pendientes explicados esta semana.</p>}
          {repite && <div className="tn-no"><Lightbulb size={22} aria-hidden /><div>&quot;{repite.t}&quot; salió {repite.n} veces.<small>{repite.consejo}</small></div></div>}
        </section>
      </div>
    </>
  )
}
