'use client'
import { useRef } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { fmt } from '@/app/components/pedidos/Piezas'

export const pesos = n => `${n < 0 ? '−' : ''}$${fmt(Math.abs(n || 0))}`
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const diaCorto = f => `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)}`
// La base guarda la hora de la tienda: se lee del texto, sin convertir zonas.
export const hora = f => { const h = Number(f.slice(11, 13)); return `${h % 12 || 12}:${f.slice(14, 16)} ${h < 12 ? 'am' : 'pm'}` }
export const nombreCorto = n => String(n || '').trim().toLowerCase().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')

const correr = (v, n, mes) => {
  const [a, m, d] = v.split('-').map(Number)
  return (mes ? new Date(Date.UTC(a, m - 1 + n, 1)) : new Date(Date.UTC(a, m - 1, d + n))).toISOString().slice(0, mes ? 7 : 10)
}

// Flechas para el día (o mes) de junto; tocando la fecha se abre el calendario.
// `futuro` deja pasar de hoy (Domicilios agenda para otros días).
export function Fecha({ valor, hoy, mes, futuro, onCambiar }) {
  const campo = useRef(null)
  const [a, m, d] = valor.split('-').map(Number)
  const texto = mes ? `${MESES[m - 1]} de ${a}` : `${valor === hoy ? 'Hoy, ' : valor === correr(hoy, -1) ? 'Ayer, ' : futuro && valor === correr(hoy, 1) ? 'Mañana, ' : ''}${d} de ${MESES[m - 1]}${valor.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${a}`}`
  const abrir = () => { try { campo.current.showPicker() } catch { campo.current.focus() } }
  return (
    <div className="cj-fecha">
      <button type="button" aria-label={mes ? 'Mes anterior' : 'Día anterior'} onClick={() => onCambiar(correr(valor, -1, mes))}><ChevronLeft size={21} aria-hidden /></button>
      <span>
        <button type="button" onClick={abrir} aria-label={`${texto}. Cambiar`}>{texto}</button>
        <input ref={campo} type={mes ? 'month' : 'date'} tabIndex={-1} aria-hidden value={valor} max={futuro ? undefined : hoy} onChange={e => { if (e.target.value && (futuro || e.target.value <= hoy)) onCambiar(e.target.value) }} />
      </span>
      <button type="button" aria-label={mes ? 'Mes siguiente' : 'Día siguiente'} disabled={!futuro && valor >= hoy} onClick={() => onCambiar(correr(valor, 1, mes))}><ChevronRight size={21} aria-hidden /></button>
    </div>
  )
}

// Mientras carga, o si falló: nunca un cero que parezca dato.
export function Espera({ error, onReintentar, texto = 'Cargando la caja…' }) {
  return (
    <section className="pv-vidrio cj-espera" role={error ? 'alert' : 'status'}>
      {error || texto}
      {error && <button type="button" className="pv-claro" onClick={onReintentar}><RefreshCw size={17} aria-hidden /> Reintentar</button>}
    </section>
  )
}
