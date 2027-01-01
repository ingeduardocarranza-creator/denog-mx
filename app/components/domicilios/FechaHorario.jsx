'use client'
import './domicilios.css'
import { Sun, Sunset } from 'lucide-react'
import { horariosDelDia } from '../../../lib/domicilios/horarios'

// Fecha y horario del domicilio con botones: los próximos días (sin domingos,
// que no hay servicio) y los horarios del día elegido. Compartido por admin y
// POS. `form` es el formNuevo; `onChange` recibe un parche { campo: valor }.
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const sumar = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return new Intl.DateTimeFormat('sv-SE').format(d) }
export const hoyHermosillo = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Hermosillo' }).format(new Date())
export const proximosDias = (cuantos = 6) => {
  const base = hoyHermosillo()
  const dias = []
  for (let i = 0; dias.length < cuantos; i++) {
    const f = sumar(base, i)
    const dia = new Date(f + 'T12:00:00').getDay()
    if (dia !== 0) dias.push({ f, texto: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : `${DIAS[dia]} ${Number(f.slice(8))}` })
  }
  return dias
}

export default function FechaHorario({ form, onChange }) {
  const dias = proximosDias()
  const fecha = form.fecha_preferida
  const horarios = horariosDelDia(fecha)
  const enBotones = dias.some(d => d.f === fecha)
  const poner = f => onChange({ fecha_preferida: f, horario: '' })
  return (
    <div className="dm-grupo">
      <div className="dm-chips">
        {dias.map(d => <button key={d.f} type="button" className="dm-chip" aria-pressed={fecha === d.f} onClick={() => poner(d.f)}>{d.texto}</button>)}
        <label className={`dm-chip dm-otra ${!enBotones && fecha ? 'on' : ''}`}>Otro día<input type="date" value={enBotones ? '' : (fecha || '')} aria-label="Otro día" onChange={e => poner(e.target.value)} /></label>
      </div>
      {fecha && !horarios.length && <p className="dm-msg mal">Los domingos no hay servicio de domicilio</p>}
      {horarios.length > 0 && (
        <div className="dm-ops">
          {horarios.map((h, i) => <button key={h} type="button" className="dm-op" aria-pressed={form.horario === h} onClick={() => onChange({ horario: h })}>{i ? <Sunset size={22} aria-hidden /> : <Sun size={22} aria-hidden />}<b>{i ? 'Tarde' : 'Mañana'}</b>{h}</button>)}
        </div>
      )}
    </div>
  )
}
