'use client'
import { useEffect, useState } from 'react'

// El perrito de Denog llega caminando por la orilla de abajo, se para en la esquina,
// hace UNA gracia y se va caminando. Cada vez hace una distinta (nunca la misma dos veces seguidas).
// Discreto a propósito: no tapa nada, no se puede tocar y respeta "reducir movimiento".
// dur = lo que dura su animación (ms); ancho = tamaño en pantalla; prop = ancho ÷ alto del clip
// x = dónde se para (fracción del ancho de la pantalla, 0 = pegado a la izquierda)
const GRACIAS = [
  { id: 'saludar', src: '/assets/portada/saludar.webp', dur: 9900, ancho: 120, prop: 300 / 298, x: 0 },
  { id: 'senalar', src: '/assets/portada/senalar.webp', dur: 9900, ancho: 124, prop: 300 / 282, x: 0.2 },
  // "jalar" termina caminando en su lugar: lo cortamos antes para que no parezca que se detiene
  { id: 'jalar', src: '/assets/portada/jalar.webp', dur: 4900, ancho: 170, prop: 460 / 358, x: 0.08 },
  // se estrella contra la pantalla: lejos de la esquina, hacia el centro
  { id: 'estampar', src: '/assets/portada/estampar.webp', dur: 6800, ancho: 180, prop: 600 / 398, x: 0.5 },
]
// Su ciclo de caminar (sacado del final de "jalar"): mira a la izquierda.
const CAMINA = { src: '/assets/portada/caminar.webp', ancho: 112, alto: 129 }
const MARGEN = 14 // mínimo desde el borde izquierdo
const VELOCIDAD = 190 // px por segundo al caminar
const FUERA = -(CAMINA.ancho + 30)
const PRIMERA_VEZ = 4000
const ENTRE = 16000 // descanso entre una vez y otra
const MAX_VECES = 12 // por visita, para no cansar

export default function PerritoRincon() {
  const [g, setG] = useState(null)
  const [fase, setFase] = useState(null) // 'entra' | 'gracia' | 'sale'
  const [x, setX] = useState(FUERA)
  const [destino, setDestino] = useState(MARGEN)
  const [recorrido, setRecorrido] = useState(1600)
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
      const gr = GRACIAS[i]
      const vw = window.innerWidth
      // donde se para (en celular nunca pasa de la mitad para no tapar)
      const px = Math.max(MARGEN, Math.min(gr.x * vw, vw - gr.ancho - 90))
      const dist = px - FUERA
      const rec = Math.round(Math.max(1400, Math.min(5000, (dist / VELOCIDAD) * 1000)))
      setVez(n)
      setG(gr)
      setDestino(px)
      setRecorrido(rec)
      setX(FUERA)
      setFase('entra')
      esperar(80, () => setX(px)) // arranca a caminar hacia su lugar
      esperar(80 + rec, () => setFase('gracia'))
      esperar(80 + rec + gr.dur, () => {
        setFase('sale')
        setX(px)
        esperar(80, () => setX(FUERA)) // se va caminando
        esperar(80 + rec + 100, () => {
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
        style={{ ...base, left: 0, width: CAMINA.ancho, height: CAMINA.alto, transform: `translateX(${x}px) scaleX(${fase === 'entra' ? -1 : 1})`, transition: `transform ${recorrido}ms linear` }}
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
      style={{ ...base, left: Math.round(destino + (CAMINA.ancho - g.ancho) / 2), width: g.ancho, height: alto }}
    />
  )
}
