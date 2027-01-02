'use client'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

// Calendario del mes para elegir la fecha de entrega.
// dias: Date[] con los días disponibles; seleccionada: 'YYYY-MM-DD'; onSelect(iso)
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const CAB = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const numMes = (d) => d.getFullYear() * 12 + d.getMonth()

export default function CalendarioEntrega({ dias, seleccionada, onSelect }) {
  const disp = new Set(dias.map(iso))
  const inicio = numMes(dias[0] || new Date())
  const fin = numMes(dias[dias.length - 1] || new Date())
  const [mes, setMes] = useState(() => (seleccionada ? numMes(new Date(seleccionada + 'T12:00:00')) : inicio))
  const anio = Math.floor(mes / 12), m = mes % 12
  const vacios = (new Date(anio, m, 1).getDay() + 6) % 7 // la semana empieza en lunes
  const total = new Date(anio, m + 1, 0).getDate()

  return (
    <div className="cal">
      <div className="mes">
        <button type="button" aria-label="Mes anterior" disabled={mes <= inicio} onClick={() => setMes(mes - 1)}><ChevronLeft size={22} /></button>
        {MESES[m]} {anio}
        <button type="button" aria-label="Mes siguiente" disabled={mes >= fin} onClick={() => setMes(mes + 1)}><ChevronRight size={22} /></button>
      </div>
      <div className="gr">
        {CAB.map((c, i) => <span key={`c${i}`}>{c}</span>)}
        {Array.from({ length: vacios }, (_, i) => <i key={`v${i}`} />)}
        {Array.from({ length: total }, (_, i) => {
          const k = iso(new Date(anio, m, i + 1))
          return <button key={k} type="button" disabled={!disp.has(k)} className={seleccionada === k ? 'on' : ''} aria-pressed={seleccionada === k} onClick={() => onSelect(k)}>{i + 1}</button>
        })}
      </div>
    </div>
  )
}
