'use client'
import { useEffect, useRef, useState } from 'react'
import { dinero } from './Piezas'

// Lo último que vio este cliente en este aparato: { cliente, tipo, cantidad }.
export const LLAVE_SALDO = 'denog-saldo'
const leer = () => { try { return JSON.parse(localStorage.getItem(LLAVE_SALDO)) } catch { return null } }

// Cifras por las que pasa cada número al bajar: de 8 a 3 son 8, 7, 6, 5, 4, 3.
function cifras(antes, ahora) {
  const final = dinero(ahora)
  const [, centavos] = final.split('.')
  const inicio = '$' + antes.toLocaleString('es-MX', { minimumFractionDigits: centavos ? 2 : 0, maximumFractionDigits: centavos ? 2 : 0 })
  return [...final].map((c, i) => {
    if (!/\d/.test(c)) return [c]
    const de = inicio[inicio.length - final.length + i]
    const baja = [/\d/.test(de) ? Number(de) : 0]
    while (baja.at(-1) !== Number(c)) baja.push((baja.at(-1) + 9) % 10)
    return baja
  })
}

// Lo que debe el cliente. Si bajó desde la última vez que lo vio, los números
// ruedan una sola vez hasta la cantidad nueva. Si subió o es igual, no se mueve.
export default function Saldo({ cliente, tipo, cantidad }) {
  const caja = useRef(null)
  const [antes] = useState(() => {
    const a = leer()
    // De "para pagar hoy" a "al llegar" no es un abono: son dos cuentas distintas.
    return a?.cliente === cliente && a.cantidad > cantidad && (a.tipo === tipo || cantidad === 0) ? a.cantidad : null
  })

  useEffect(() => {
    try { localStorage.setItem(LLAVE_SALDO, JSON.stringify({ cliente, tipo, cantidad })) } catch { /* sin espacio */ }
    if (antes == null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    caja.current.querySelectorAll('[data-pasos]').forEach((e) => {
      const alto = e.firstChild.getBoundingClientRect().height
      e.animate?.([{ transform: 'none' }, { transform: `translateY(${-alto * e.dataset.pasos}px)` }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' })
    })
  }, [antes, cliente, tipo, cantidad])

  if (antes == null) return <div className="num">{dinero(cantidad)}</div>
  return (
    <div className="num rueda" role="img" aria-label={dinero(cantidad)} ref={caja}>
      {cifras(antes, cantidad).map((l, i) => (
        <span key={i} data-pasos={l.length > 1 ? l.length - 1 : undefined} style={{ transform: `translateY(${-1.1 * (l.length - 1)}em)` }}>{l.map((c, k) => <i key={k}>{c}</i>)}</span>
      ))}
    </div>
  )
}
