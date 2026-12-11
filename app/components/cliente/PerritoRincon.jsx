'use client'
import { useEffect, useState } from 'react'

// El perrito de Denog llega caminando por la orilla de abajo, se para en la esquina,
// hace UNA gracia y se va caminando. Cada vez hace una distinta (nunca la misma dos veces seguidas).
// Discreto a propósito: no tapa nada, no se puede tocar y respeta "reducir movimiento".
// dur = lo que dura su animación (ms); ancho = tamaño en pantalla; prop = ancho ÷ alto del clip
const GRACIAS = [
  { id: 'saludar', src: '/assets/portada/saludar.webp', dur: 10000, ancho: 120, prop: 300 / 298 },
  { id: 'senalar', src: '/assets/portada/senalar.webp', dur: 10000, ancho: 124, prop: 300 / 282 },
  { id: 'jalar', src: '/assets/portada/jalar.webp', dur: 8050, ancho: 170, prop: 460 / 358 },
  { id: 'estampar', src: '/assets/portada/estampar.webp', dur: 6900, ancho: 180, prop: 600 / 398 },
]
// Su ciclo de caminar (sacado del final de "jalar"): mira a la izquierda.
const CAMINA = { src: '/assets/portada/caminar.webp', ancho: 112, alto: 129 }
const MARGEN = 14 // dónde se para, desde el borde izquierdo
const RECORRIDO = 1600 // lo que tarda en cruzar (ms)
const FUERA = -(CAMINA.ancho + 30)
const PRIMERA_VEZ = 4000
const ENTRE = 16000 // descanso entre una vez y otra
const MAX_VECES = 12 // por visita, para no cansar

export default function PerritoRincon() {
  const [g, setG] = useState(null)
  const [fase, setFase] = useState(null) // 'entra' | 'gracia' | 'sale'
  const [x, setX] = useState(FUERA)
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
      setX(FUERA)
      setFase('entra')
      esperar(80, () => setX(MARGEN)) // arranca a caminar hacia su lugar
      esperar(80 + RECORRIDO, () => setFase('gracia'))
      esperar(80 + RECORRIDO + GRACIAS[i].dur + 200, () => {
        setFase('sale')
        setX(MARGEN)
        esperar(80, () => setX(FUERA)) // se va caminando
        esperar(80 + RECORRIDO + 100, () => {
          setFase(null)
          if (n < MAX_VECES) esperar(ENTRE, asomar)
        })
      })
    }
    esperar(PRIMERA_VEZ, asomar)
    return () => { vivo = false; timers.forEach(clearTimeout) }
  }, [])

  if (!g || !fase) return null
  const caminando = fase === 'entra' || fase === 'sale'
  const alto = Math.round(g.ancho / g.prop)
  const base = { position: 'fixed', bottom: 0, pointerEvents: 'none', zIndex: 40, filter: 'drop-shadow(0 4px 8px rgba(120,80,50,.25))' }
  if (caminando) {
    return (
      <img
        key={`c-${vez}-${fase}`}
        aria-hidden="true"
        alt=""
        src={`${CAMINA.src}`}
        width={CAMINA.ancho}
        height={CAMINA.alto}
        style={{ ...base, left: 0, width: CAMINA.ancho, height: CAMINA.alto, transform: `translateX(${x}px) scaleX(${fase === 'entra' ? -1 : 1})`, transition: `transform ${RECORRIDO}ms linear` }}
      />
    )
  }
  return (
    <img
      key={`g-${vez}`}
      aria-hidden="true"
      alt=""
      src={`${g.src}?v=${vez}`}
      width={g.ancho}
      height={alto}
      style={{ ...base, left: MARGEN, width: g.ancho, height: alto }}
    />
  )
}
