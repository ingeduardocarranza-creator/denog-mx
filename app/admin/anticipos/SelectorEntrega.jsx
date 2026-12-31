'use client'
import { useState } from 'react'
import { CalendarDays, ChevronDown, ChevronUp } from 'lucide-react'
import './selector-entrega.css'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const partes = (f) => { const [a, m, d] = String(f || '').slice(0, 10).split('-').map(Number); return { a, m: m - 1, d, sem: DIAS[new Date(a, m - 1, d).getDay()] } }
const cuando = (f) => {
  const { a, m, d } = partes(f), h = new Date()
  const n = Math.round((new Date(a, m, d) - new Date(h.getFullYear(), h.getMonth(), h.getDate())) / 86400000)
  return n === 0 ? 'Es hoy' : n === 1 ? 'Es mañana' : n > 1 ? `Faltan ${n} días` : n === -1 ? 'Fue ayer' : `Hace ${-n} días`
}

// Elegir la entrega: la que se está viendo en grande y con año, las más
// recientes a un toque, y todas las demás guardadas por año y mes.
// `entregas` llega de la más nueva a la más vieja.
export default function SelectorEntrega({ entregas, entregaId, onElegir }) {
  const [abierto, setAbierto] = useState(false)
  const [anioElegido, setAnio] = useState(null)
  const conFecha = entregas.filter(e => e.fecha_entrega)
  const actual = conFecha.find(e => e.id === entregaId)
  if (!actual) return null

  const p = partes(actual.fecha_entrega)
  const rapidas = conFecha.filter(e => e.id !== entregaId).slice(0, 3)
  const anios = [...new Set(conFecha.map(e => partes(e.fecha_entrega).a))]
  const anio = anioElegido ?? p.a
  const delAnio = conFecha.filter(e => partes(e.fecha_entrega).a === anio)
  const meses = [...new Set(delAnio.map(e => partes(e.fecha_entrega).m))]
  const elegir = (id) => { onElegir(id); setAbierto(false); setAnio(null) }

  return (
    <section className="se" aria-label="Elegir entrega">
      <div className="se-barra">
        <div className="se-actual">
          <span className="se-hoja" aria-hidden><i>{MESES[p.m].slice(0, 3)}</i><b>{p.d}</b></span>
          <div>
            <small>Estás viendo la entrega del</small>
            <strong>{p.sem} {p.d} de {MESES[p.m]} <em>{p.a}</em></strong>
            <small className="se-cuando">{cuando(actual.fecha_entrega)}</small>
          </div>
        </div>
        <div className="se-rapidas">
          {rapidas.map(e => { const x = partes(e.fecha_entrega); return (
            <button key={e.id} type="button" className="se-rapida" onClick={() => elegir(e.id)}><b>{x.d} {MESES[x.m].slice(0, 3)}</b><span>{x.a}</span></button>
          ) })}
          <button type="button" className="se-todas" aria-expanded={abierto} onClick={() => { setAbierto(!abierto); setAnio(null) }}>
            <CalendarDays size={18} aria-hidden /> Todas {abierto ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
          </button>
        </div>
      </div>

      {abierto && (
        <div className="se-panel">
          <div className="se-anios" role="group" aria-label="Año">
            {anios.map(a => <button key={a} type="button" aria-pressed={a === anio} onClick={() => setAnio(a)}>{a} <span>{conFecha.filter(e => partes(e.fecha_entrega).a === a).length}</span></button>)}
          </div>
          <div key={anio} className="se-meses">
            {meses.map(m => (
              <div key={m} className="se-mes">
                <h4>{MESES[m]} {anio}</h4>
                <div>{delAnio.filter(e => partes(e.fecha_entrega).m === m).map(e => { const x = partes(e.fecha_entrega); return (
                  <button key={e.id} type="button" aria-pressed={e.id === entregaId} onClick={() => elegir(e.id)}><b>{x.d}</b><span>{x.sem.slice(0, 3)}</span></button>
                ) })}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
