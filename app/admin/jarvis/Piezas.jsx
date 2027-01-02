'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

export const dinero = n => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`
export const pesos = n => `$${Math.round(n || 0).toLocaleString('es-MX')}`
export const sumar = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const poner = (f, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...o }).format(new Date(`${f}T12:00:00Z`))
export const diaLargo = f => poner(f, { day: 'numeric', month: 'long' })
export const diaChip = f => poner(f, { weekday: 'short', day: 'numeric' }).replace(/[.,]/g, '').replace(/^./, x => x.toUpperCase())
export const diaNombre = f => poner(f, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, x => x.toUpperCase())
export const hora12 = h => { const [a, b] = h.split(':').map(Number); return `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'am' : 'pm'}` }
export const momento = iso => new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Hermosillo' })

// Aviso corto abajo, con Deshacer cuando se puede.
export function useAviso() {
  const [aviso, setAviso] = useState(null)
  const reloj = useRef(null)
  const avisar = useCallback((texto, deshacer) => {
    clearTimeout(reloj.current)
    setAviso({ texto, deshacer })
    reloj.current = setTimeout(() => setAviso(null), 6000)
  }, [])
  useEffect(() => () => clearTimeout(reloj.current), [])
  return [aviso && (
    <div className="ch-tost" role="status">{aviso.texto}
      {aviso.deshacer && <button type="button" onClick={() => { setAviso(null); aviso.deshacer() }}>Deshacer</button>}
    </div>
  ), avisar]
}

export function MetaVenta({ venta, children }) {
  const { meta, hoy, mia, normal } = venta
  const falta = meta - hoy
  return (
    <section className="pv-vidrio ch-meta">
      <div className="ch-me1"><span className="cj-su">Venta de tienda hoy</span><div><b className="cj-gran cj-m">{pesos(hoy)}</b>{meta > 0 && <span>de {pesos(meta)}</span>}</div></div>
      <div className="ch-me2">
        {meta > 0 && <div className="ch-prog"><i className={falta <= 0 ? 'v' : ''} style={{ width: `${Math.min(100, hoy / meta * 100)}%` }} /></div>}
        <span className="cj-su">{[
          !meta ? 'Todavía no hay meta.' : falta > 0 ? `Faltan ${pesos(falta)}.` : 'Ya se llegó a la meta.',
          normal && `Un día normal deja ${pesos(normal)}.`, mia > 0 && `Tú llevas ${pesos(mia)}.`,
        ].filter(Boolean).join(' ')}</span>
      </div>
      {children}
    </section>
  )
}
