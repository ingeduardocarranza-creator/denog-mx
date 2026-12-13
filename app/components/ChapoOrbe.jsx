'use client'

import { useId } from 'react'
import chapoSvg from './chapoSvg'

// Chapo, el perrito de Denog, dentro de un círculo naranja con volumen.
// Trae audífonos con micrófono y teclea en vivo: las patitas golpean el
// teclado a ritmos distintos y las teclas se prenden debajo, mueve la cabeza
// al ritmo de la música, parpadea, mira el teclado, mueve las orejas y le
// salen notitas de los audífonos. El círculo respira y tiene un brillo que gira.
//
// tamano = diámetro en px. trabajando = false lo deja quieto.
// Respeta "reducir movimiento" del teléfono.

const CSS = `
@keyframes chapo-respira { 0%,100% { transform: scale(1) } 50% { transform: scale(1.035) } }
@keyframes chapo-halo { 0%,100% { opacity: .45; transform: scale(1) } 50% { opacity: .85; transform: scale(1.12) } }
@keyframes chapo-cabeza { 0%,100% { transform: rotate(0) translateY(0) } 25% { transform: rotate(-2.2deg) translateY(1.2px) } 50% { transform: rotate(0) translateY(0) } 75% { transform: rotate(2.2deg) translateY(1.2px) } }
@keyframes chapo-oreja-d { 0%,86%,100% { transform: rotate(0) } 89% { transform: rotate(9deg) } 92% { transform: rotate(-4deg) } 95% { transform: rotate(2deg) } }
@keyframes chapo-oreja-i { 0%,86%,100% { transform: rotate(0) } 89% { transform: rotate(-9deg) } 92% { transform: rotate(4deg) } 95% { transform: rotate(-2deg) } }
@keyframes chapo-parpadea { 0%,92%,100% { transform: scaleY(1) } 95% { transform: scaleY(.08) } }
@keyframes chapo-mira { 0%,28%,100% { transform: translate(0,0) } 36%,60% { transform: translate(-1px,4px) } 68%,82% { transform: translate(1.5px,0) } }
@keyframes chapo-tecla-i { 0%,100% { transform: rotate(0) translateY(0) } 45% { transform: rotate(-4deg) translateY(-6px) } }
@keyframes chapo-tecla-d { 0%,100% { transform: rotate(0) translateY(0) } 45% { transform: rotate(4deg) translateY(-6px) } }
@keyframes chapo-pulsa { 0%,100% { opacity: .95 } 22%,78% { opacity: 0 } }
@keyframes chapo-chispa { 0%,100% { opacity: 0 } 6% { opacity: 1 } 20% { opacity: 0 } }
@keyframes chapo-parpadeo-luz { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
@keyframes chapo-lengua { 0%,100% { transform: rotate(0) } 50% { transform: rotate(-9deg) } }
@keyframes chapo-nota1 { 0% { opacity: 0; transform: translate(0,6px) scale(.7) } 15% { opacity: 1 } 70% { opacity: .9 } 100% { opacity: 0; transform: translate(12px,-26px) rotate(14deg) scale(1) } }
@keyframes chapo-nota2 { 0% { opacity: 0; transform: translate(0,6px) scale(.7) } 15% { opacity: 1 } 70% { opacity: .9 } 100% { opacity: 0; transform: translate(-10px,-24px) rotate(-14deg) scale(1) } }
@keyframes chapo-gira { to { transform: rotate(360deg) } }
@keyframes chapo-luz { 0% { opacity: .7 } 20% { opacity: 1 } 35% { opacity: .6 } 60% { opacity: .9 } 80% { opacity: .65 } 100% { opacity: .7 } }
.chapo-orbe, .chapo-orbe * { box-sizing: border-box }
.chapo-orbe svg { display: block; overflow: visible }
.chapo-orbe .cb { transform-box: view-box }
.chapo-orbe .cb-cabeza { transform-origin: 100px 132px; animation: chapo-cabeza 1.15s ease-in-out infinite }
.chapo-orbe .cb-oreja-d { transform-origin: 136px 74px; animation: chapo-oreja-d 4.6s ease-in-out infinite }
.chapo-orbe .cb-oreja-i { transform-origin: 64px 74px; animation: chapo-oreja-i 5.3s ease-in-out -2.4s infinite }
.chapo-orbe .cb-ojo { transform-box: fill-box; transform-origin: center; animation: chapo-parpadea 4.4s ease-in-out infinite }
.chapo-orbe .cb-iris { animation: chapo-mira 6.5s ease-in-out infinite }
.chapo-orbe .cb-pata-i { transform-origin: 64px 136px; animation: chapo-tecla-i .42s ease-in-out infinite }
.chapo-orbe .cb-pata-d { transform-origin: 136px 136px; animation: chapo-tecla-d .37s ease-in-out -.19s infinite }
.chapo-orbe .cb-k-i { animation: chapo-pulsa .42s linear infinite }
.chapo-orbe .cb-k-d { animation: chapo-pulsa .37s linear -.19s infinite }
.chapo-orbe .cb-k-a { opacity: 0; animation: chapo-chispa 1.3s linear infinite }
.chapo-orbe .cb-k-b { opacity: 0; animation: chapo-chispa .9s linear -.3s infinite }
.chapo-orbe .cb-k-c { opacity: 0; animation: chapo-chispa 1.7s linear -.8s infinite }
.chapo-orbe .cb-k-e { opacity: 0; animation: chapo-chispa 2.6s linear -1.1s infinite }
.chapo-orbe .cb-rgb, .chapo-orbe .cb-led { animation: chapo-parpadeo-luz 1.15s ease-in-out infinite }
.chapo-orbe .cb-lengua { transform-box: fill-box; transform-origin: 15% 10%; animation: chapo-lengua 2.3s ease-in-out infinite }
.chapo-orbe .cb-nota1 { transform-box: fill-box; transform-origin: center; opacity: 0; animation: chapo-nota1 3.2s ease-out infinite }
.chapo-orbe .cb-nota2 { transform-box: fill-box; transform-origin: center; opacity: 0; animation: chapo-nota2 3.2s ease-out -1.6s infinite }
.chapo-orbe .cb-gira { transform-origin: 100px 100px; animation: chapo-gira 10s linear infinite }
.chapo-orbe .cb-luz { animation: chapo-luz 2.7s ease-in-out infinite }
.chapo-orbe.quieto .cb, .chapo-orbe.quieto .ch-anim { animation: none !important }
.chapo-orbe.quieto .cb-nota1, .chapo-orbe.quieto .cb-nota2 { opacity: 0 }
@media (prefers-reduced-motion: reduce) {
  .chapo-orbe .cb, .chapo-orbe .ch-anim { animation: none !important }
  .chapo-orbe .cb-nota1, .chapo-orbe .cb-nota2 { opacity: 0 }
}
`

export default function ChapoOrbe({ tamano = 64, trabajando = true, style }) {
  const t = tamano
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <span
      className={`chapo-orbe${trabajando ? '' : ' quieto'}`}
      role="img"
      aria-label="Chapo trabajando"
      style={{ position: 'relative', display: 'inline-block', width: t, height: t, flexShrink: 0, ...style }}
    >
      <style>{CSS}</style>
      {/* halo suave alrededor */}
      <span className="ch-anim" style={{
        position: 'absolute', inset: -t * 0.08, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(255,150,0,.45) 0%, rgba(255,150,0,0) 70%)',
        animation: 'chapo-halo 2.4s ease-in-out infinite',
      }} />
      {/* el círculo con Chapo dibujado adentro */}
      <span
        className="ch-anim"
        style={{
          position: 'absolute', inset: 0, borderRadius: '50%',
          boxShadow: `0 ${t * 0.06}px ${t * 0.16}px rgba(200,80,0,.35)`,
          animation: 'chapo-respira 2.4s ease-in-out infinite',
        }}
        dangerouslySetInnerHTML={{ __html: chapoSvg(uid || 'c') }}
      />
    </span>
  )
}
