'use client'
import './domicilios.css'
import { Sun, Sunset } from 'lucide-react'
import { horariosDelDia, parsearVentana } from '../../../lib/domicilios/horarios'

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

// Lo que el cliente puede pedir solo: hasta 14 días de servicio, hoy nada más
// antes de las 4:15 pm y sin los horarios que ya terminaron.
const minutosHermosillo = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Hermosillo', hour: '2-digit', minute: '2-digit' }).format(new Date()).split(':').map(Number); return h * 60 + m }
export const horariosCliente = f => {
  const hoy = hoyHermosillo(), ahora = minutosHermosillo()
  if (!f || f < hoy || f > diasCliente().at(-1).f || (f === hoy && ahora >= 16 * 60 + 15)) return []
  return horariosDelDia(f).filter(h => f !== hoy || (parsearVentana(h)?.finMin ?? 1440) > ahora)
}
export const diasCliente = () => proximosDias(15).slice(minutosHermosillo() >= 16 * 60 + 15 && proximosDias(1)[0].f === hoyHermosillo() ? 1 : 0).slice(0, 14)

export default function FechaHorario({ form, onChange, cliente = false }) {
  const dias = cliente ? diasCliente().filter(d => horariosCliente(d.f).length).slice(0, 6) : proximosDias()
  const fecha = form.fecha_preferida
  const horarios = cliente ? horariosCliente(fecha) : horariosDelDia(fecha)
  const enBotones = dias.some(d => d.f === fecha)
  const poner = f => onChange({ fecha_preferida: f, horario: '' })
  return (
    <div className="dm-grupo">
      <div className="dm-chips">
        {dias.map(d => <button key={d.f} type="button" className="dm-chip" aria-pressed={fecha === d.f} onClick={() => poner(d.f)}>{d.texto}</button>)}
        <label className={`dm-chip dm-otra ${!enBotones && fecha ? 'on' : ''}`}>Otro día<input type="date" value={enBotones ? '' : (fecha || '')} aria-label="Otro día" {...(cliente ? { min: dias[0].f, max: diasCliente().at(-1).f } : {})} onChange={e => poner(e.target.value)} /></label>
      </div>
      {fecha && !horarios.length && <p className="dm-msg mal">{cliente ? 'Ese día no hay entregas. Elige otro.' : 'Los domingos no hay servicio de domicilio'}</p>}
      {horarios.length > 0 && (
        <div className="dm-ops">
          {horarios.map((h) => { const i = horariosDelDia(fecha).indexOf(h); return <button key={h} type="button" className="dm-op" aria-pressed={form.horario === h} onClick={() => onChange({ horario: h })}>{i ? <Sunset size={22} aria-hidden /> : <Sun size={22} aria-hidden />}<b>{i ? 'Tarde' : 'Mañana'}</b>{h}</button> })}
        </div>
      )}
    </div>
  )
}
