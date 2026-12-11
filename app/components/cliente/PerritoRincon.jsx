'use client'
import { useEffect, useState } from 'react'

// El perrito de Denog: sale chiquito desde abajo, saluda y se vuelve a esconder.
// Discreto a propósito: no tapa nada, no se puede tocar y respeta "reducir movimiento".
const DURACION = 5200 // lo que dura su saludo
const PRIMERA_VEZ = 5000 // cuánto espera la primera vez
const CADA = 55000 // cada cuánto vuelve a asomarse
const MAX_VECES = 3 // para no cansar

export default function PerritoRincon() {
  const [visible, setVisible] = useState(false)
  const [vez, setVez] = useState(0)

  useEffect(() => {
    try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return } catch {}
    let n = 0
    let t1, t2
    const asomar = () => {
      if (document.hidden) { t1 = setTimeout(asomar, 4000); return }
      n += 1
      setVez(n)
      setVisible(true)
      t2 = setTimeout(() => {
        setVisible(false)
        if (n < MAX_VECES) t1 = setTimeout(asomar, CADA)
      }, DURACION)
    }
    t1 = setTimeout(asomar, PRIMERA_VEZ)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [])

  return (
    <div aria-hidden="true" style={{ position: 'fixed', left: 14, bottom: 0, width: 84, height: 84, overflow: 'hidden', pointerEvents: 'none', zIndex: 40 }}>
      <img
        key={vez}
        src={visible ? `/assets/portada/saludar.webp?v=${vez}` : undefined}
        alt=""
        width={84}
        height={84}
        style={{ position: 'absolute', left: 0, bottom: 0, width: 84, height: 'auto', transform: visible ? 'translateY(8%)' : 'translateY(105%)', transition: 'transform .6s cubic-bezier(.2,.9,.3,1.2)', filter: 'drop-shadow(0 4px 8px rgba(120,80,50,.25))' }}
      />
    </div>
  )
}
