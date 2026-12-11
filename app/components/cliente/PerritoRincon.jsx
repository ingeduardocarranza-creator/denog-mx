'use client'
import { useEffect, useState } from 'react'

// El perrito de Denog se asoma desde abajo, hace UNA gracia y se esconde.
// Cada vez hace una distinta (nunca la misma dos veces seguidas).
// Discreto a propósito: no tapa nada, no se puede tocar y respeta "reducir movimiento".
// dur = lo que dura su animación (ms); ancho = tamaño en pantalla; alto = ancho ÷ proporción del clip
const GRACIAS = [
  { id: 'saludar', src: '/assets/portada/saludar.webp', dur: 10000, ancho: 120, prop: 300 / 298 },
  { id: 'senalar', src: '/assets/portada/senalar.webp', dur: 10000, ancho: 124, prop: 300 / 282 },
  { id: 'jalar', src: '/assets/portada/jalar.webp', dur: 8050, ancho: 170, prop: 460 / 358 },
  { id: 'estampar', src: '/assets/portada/estampar.webp', dur: 6900, ancho: 180, prop: 600 / 398 },
]
const PRIMERA_VEZ = 4000 // cuánto espera la primera vez
const ENTRE = 18000 // descanso entre una gracia y otra
const MAX_VECES = 12 // por visita, para no cansar

export default function PerritoRincon() {
  const [g, setG] = useState(null)
  const [arriba, setArriba] = useState(false)
  const [vez, setVez] = useState(0)

  useEffect(() => {
    try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return } catch {}
    let n = 0
    let ultima = -1
    let vivo = true
    const timers = []
    const esperar = (ms, fn) => { const t = setTimeout(() => { if (vivo) fn() }, ms); timers.push(t) }
    const asomar = () => {
      if (document.hidden) { esperar(4000, asomar); return }
      let i
      do { i = Math.floor(Math.random() * GRACIAS.length) } while (i === ultima)
      ultima = i
      n += 1
      setVez(n)
      setG(GRACIAS[i])
      esperar(60, () => setArriba(true))
      esperar(GRACIAS[i].dur + 400, () => {
        setArriba(false)
        if (n < MAX_VECES) esperar(ENTRE, asomar)
      })
    }
    esperar(PRIMERA_VEZ, asomar)
    return () => { vivo = false; timers.forEach(clearTimeout) }
  }, [])

  if (!g) return null
  const alto = Math.round(g.ancho / g.prop)
  return (
    <div aria-hidden="true" style={{ position: 'fixed', left: 14, bottom: 0, width: g.ancho, height: alto, overflow: 'hidden', pointerEvents: 'none', zIndex: 40 }}>
      <img
        key={vez}
        src={`${g.src}?v=${vez}`}
        alt=""
        width={g.ancho}
        height={alto}
        style={{ position: 'absolute', left: 0, bottom: 0, width: g.ancho, height: alto, transform: arriba ? 'translateY(6%)' : 'translateY(105%)', transition: 'transform .6s cubic-bezier(.2,.9,.3,1.2)', filter: 'drop-shadow(0 4px 8px rgba(120,80,50,.25))' }}
      />
    </div>
  )
}
