'use client'

import { useId } from 'react'
import chapoSvg from './chapoSvg'

// Chapo, el perrito de Denog, dentro de un círculo naranja con volumen.
// Usa el dibujo original de la mascota, con audífonos y un teclado de verdad.
//
// estado = 'escuchando' (default): patitas quietas, ladea la cabeza, parpadea
//          y salen ondas suaves, como cuando te está escuchando.
//          'tecleando': teclea (se prenden las teclas) y mueve la boca, como
//          cuando te está contestando.
// tamano = diámetro en px. trabajando = false lo deja quieto.
// Respeta "reducir movimiento" del teléfono.

const CSS = `
@keyframes chapo-respira { 0%,100% { transform: scale(1) } 50% { transform: scale(1.03) } }
@keyframes chapo-halo { 0%,100% { opacity: .45; transform: scale(1) } 50% { opacity: .8; transform: scale(1.1) } }
@keyframes chapo-ladea { 0%,100% { transform: rotate(-2.5deg) } 50% { transform: rotate(2deg) translateY(.8px) } }
@keyframes chapo-asiente { 0%,100% { transform: translateY(0) } 50% { transform: translateY(1.4px) rotate(.6deg) } }
@keyframes chapo-parpadea { 0%,92%,100% { transform: translateY(-92px) } 95% { transform: translateY(0) } }
@keyframes chapo-boca { 0% { opacity: 1 } 11% { opacity: 0 } 20% { opacity: 1 } 29% { opacity: 0 } 41% { opacity: 1 } 50% { opacity: 0 } 63% { opacity: 1 } 74% { opacity: 0 } 100% { opacity: 0 } }
@keyframes chapo-tecla-i { 0%,100% { transform: translateY(0) } 45% { transform: translate(-.6px,-5px) } }
@keyframes chapo-tecla-d { 0%,100% { transform: translateY(0) } 45% { transform: translate(.6px,-5px) } }
@keyframes chapo-pulsa { 0%,100% { opacity: .95 } 22%,78% { opacity: 0 } }
@keyframes chapo-chispa { 0%,100% { opacity: 0 } 6% { opacity: .9 } 20% { opacity: 0 } }
@keyframes chapo-onda { 0% { opacity: .75; transform: scale(1) } 100% { opacity: 0; transform: scale(1.6) } }
@keyframes chapo-led { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
@keyframes chapo-gira { to { transform: rotate(360deg) } }
.chapo-orbe, .chapo-orbe * { box-sizing: border-box }
.chapo-orbe svg { display: block }
.chapo-orbe .cb { transform-box: view-box }
.chapo-orbe .cb-gira { transform-origin: 100px 100px; animation: chapo-gira 12s linear infinite }
.chapo-orbe .cb-cabeza { transform-origin: 100px 150px; animation: chapo-ladea 3.4s ease-in-out infinite }
.chapo-orbe .cb-parpado { transform: translateY(-92px); animation: chapo-parpadea 4.6s ease-in-out infinite }
.chapo-orbe .cb-habla { opacity: 0 }
.chapo-orbe .cb-teclea { opacity: 0; transition: opacity .3s }
.chapo-orbe .cb-onda1, .chapo-orbe .cb-onda2, .chapo-orbe .cb-onda3 { transform-origin: 100px 92px; opacity: 0; animation: chapo-onda 2.7s ease-out infinite }
.chapo-orbe .cb-onda2 { animation-delay: -.9s }
.chapo-orbe .cb-onda3 { animation-delay: -1.8s }
.chapo-orbe .cb-led { animation: chapo-led 2.6s ease-in-out infinite }
.chapo-orbe.tecleando .cb-cabeza { animation: chapo-asiente .55s ease-in-out infinite }
.chapo-orbe.tecleando .cb-habla { animation: chapo-boca 1.7s step-end infinite }
.chapo-orbe.tecleando .cb-teclea { opacity: 1 }
.chapo-orbe.tecleando .cb-escucha { display: none }
.chapo-orbe.tecleando .cb-pata-i { animation: chapo-tecla-i .42s ease-in-out infinite }
.chapo-orbe.tecleando .cb-pata-d { animation: chapo-tecla-d .37s ease-in-out -.19s infinite }
.chapo-orbe.tecleando .cb-k-i { animation: chapo-pulsa .42s linear infinite }
.chapo-orbe.tecleando .cb-k-d { animation: chapo-pulsa .37s linear -.19s infinite }
.chapo-orbe .cb-k-a, .chapo-orbe .cb-k-b, .chapo-orbe .cb-k-c, .chapo-orbe .cb-k-e { opacity: 0 }
.chapo-orbe.tecleando .cb-k-a { animation: chapo-chispa 1.3s linear infinite }
.chapo-orbe.tecleando .cb-k-b { animation: chapo-chispa .9s linear -.3s infinite }
.chapo-orbe.tecleando .cb-k-c { animation: chapo-chispa 1.7s linear -.8s infinite }
.chapo-orbe.tecleando .cb-k-e { animation: chapo-chispa 2.6s linear -1.1s infinite }
.chapo-orbe.tecleando .cb-led { animation-duration: .55s }
.chapo-orbe.quieto .cb, .chapo-orbe.quieto .ch-anim { animation: none !important }
@media (prefers-reduced-motion: reduce) {
  .chapo-orbe .cb, .chapo-orbe .ch-anim { animation: none !important }
}
`

export default function ChapoOrbe({ tamano = 64, estado = 'escuchando', trabajando = true, style }) {
  const t = tamano
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const teclea = estado === 'tecleando'
  return (
    <span
      className={`chapo-orbe ${teclea ? 'tecleando' : 'escuchando'}${trabajando ? '' : ' quieto'}`}
      role="img"
      aria-label={teclea ? 'Chapo contestando' : 'Chapo escuchando'}
      style={{ position: 'relative', display: 'inline-block', width: t, height: t, flexShrink: 0, ...style }}
    >
      <style>{CSS}</style>
      {/* halo suave alrededor */}
      <span className="ch-anim" style={{
        position: 'absolute', inset: -t * 0.08, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(255,150,0,.45) 0%, rgba(255,150,0,0) 70%)',
        animation: 'chapo-halo 2.6s ease-in-out infinite',
      }} />
      {/* el círculo con Chapo adentro */}
      <span
        className="ch-anim"
        style={{
          position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden',
          boxShadow: `0 ${t * 0.06}px ${t * 0.16}px rgba(200,80,0,.35)`,
          animation: 'chapo-respira 2.6s ease-in-out infinite',
        }}
        dangerouslySetInnerHTML={{ __html: chapoSvg(uid || 'c') }}
      />
    </span>
  )
}
