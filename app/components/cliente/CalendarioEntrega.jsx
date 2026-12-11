'use client'
import { useState } from 'react'

// Calendario del mes para elegir la fecha de entrega.
// dias: Date[] con los días disponibles; seleccionada: 'YYYY-MM-DD'; onSelect(iso)
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const CAB = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function CalendarioEntrega({ dias, seleccionada, onSelect }) {
  const disp = new Set(dias.map(iso))
  const primero = dias[0] || new Date()
  const ultimo = dias[dias.length - 1] || primero
  const inicioMes = primero.getFullYear() * 12 + primero.getMonth()
  const finMes = ultimo.getFullYear() * 12 + ultimo.getMonth()
  const selD = seleccionada ? new Date(seleccionada + 'T12:00:00') : null
  const [mes, setMes] = useState(() => (selD ? selD.getFullYear() * 12 + selD.getMonth() : inicioMes))

  const anio = Math.floor(mes / 12), m = mes % 12
  const hoyIso = iso(new Date())
  const vacios = (new Date(anio, m, 1).getDay() + 6) % 7   // semana empieza en lunes
  const total = new Date(anio, m + 1, 0).getDate()
  const celdas = []
  for (let i = 0; i < vacios; i++) celdas.push(null)
  for (let d = 1; d <= total; d++) celdas.push(new Date(anio, m, d))

  const flecha = (activo) => ({ width: 40, height: 40, borderRadius: 12, border: '1px solid #fff', background: 'rgba(255,255,255,0.85)', boxShadow: '0 4px 12px rgba(120,80,50,0.1)', fontSize: 18, fontWeight: 800, color: '#2a2118', cursor: activo ? 'pointer' : 'default', opacity: activo ? 1 : 0.3, fontFamily: 'inherit' })

  return (
    <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid #fff', borderRadius: 20, padding: 14, boxShadow: '0 10px 26px rgba(120,80,50,0.1)', marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <button type="button" aria-label="Mes anterior" onClick={() => mes > inicioMes && setMes(mes - 1)} style={flecha(mes > inicioMes)}>‹</button>
        <div style={{ color: '#2a2118', fontWeight: 800, fontSize: 17, textTransform: 'capitalize', fontFamily: 'var(--font-baloo2)' }}>{MESES[m]} {anio}</div>
        <button type="button" aria-label="Mes siguiente" onClick={() => mes < finMes && setMes(mes + 1)} style={flecha(mes < finMes)}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {CAB.map((c, i) => (
          <div key={i} style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: 'rgba(42,33,24,0.45)', padding: '2px 0' }}>{c}</div>
        ))}
        {celdas.map((d, i) => {
          if (!d) return <div key={`v${i}`} />
          const k = iso(d)
          const ok = disp.has(k)
          const on = seleccionada === k
          return (
            <button key={k} type="button" disabled={!ok} onClick={() => ok && onSelect(k)}
              style={{ position: 'relative', height: 46, borderRadius: 14, border: on ? '2px solid #c1553a' : '1px solid ' + (ok ? 'rgba(42,33,24,0.1)' : 'transparent'), background: on ? 'linear-gradient(135deg,#c1553a,#a3432b)' : ok ? '#fff' : 'transparent', color: on ? '#fff' : ok ? '#2a2118' : 'rgba(42,33,24,0.25)', fontSize: 16, fontWeight: ok ? 800 : 500, cursor: ok ? 'pointer' : 'default', boxShadow: on ? '0 8px 18px rgba(193,85,58,0.3)' : ok ? '0 3px 8px rgba(120,80,50,0.08)' : 'none', fontFamily: 'inherit', padding: 0, textDecoration: !ok && d.getDay() === 0 ? 'line-through' : 'none' }}>
              {d.getDate()}
              {k === hoyIso && !on && <span style={{ position: 'absolute', bottom: 5, left: '50%', transform: 'translateX(-50%)', width: 5, height: 5, borderRadius: 3, background: '#c1553a' }} />}
            </button>
          )
        })}
      </div>
      <div style={{ marginTop: 12, textAlign: 'center', fontSize: 14, fontWeight: 700, color: selD ? '#a3432b' : 'rgba(42,33,24,0.5)' }}>
        {selD ? `📅 ${DIAS_LARGO[selD.getDay()]} ${selD.getDate()} de ${MESES[selD.getMonth()]}` : 'Toca el día que quieres tu entrega'}
      </div>
      <div style={{ marginTop: 4, textAlign: 'center', fontSize: 12, color: 'rgba(42,33,24,0.5)' }}>Los domingos no hay entregas.</div>
    </div>
  )
}
