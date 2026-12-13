'use client'

// Chapo, el perrito de Denog, dentro de un círculo naranja con volumen
// (como el círculo de "escuchando" de las apps de voz). Está tecleando en
// su laptop: la cara sube y baja un poquito, las patitas golpean el teclado
// por turnos y el círculo "respira". Antes se llamaba Jarvis.
//
// tamano = diámetro en px. trabajando = false lo deja quieto.
// Respeta "reducir movimiento" del teléfono.

const CSS = `
@keyframes chapo-respira { 0%,100% { transform: scale(1) } 50% { transform: scale(1.04) } }
@keyframes chapo-halo { 0%,100% { opacity: .45; transform: scale(1) } 50% { opacity: .8; transform: scale(1.12) } }
@keyframes chapo-cabeza { 0%,100% { transform: translateY(0) rotate(0deg) } 25% { transform: translateY(1.5%) rotate(-1.5deg) } 75% { transform: translateY(1.5%) rotate(1.5deg) } }
@keyframes chapo-pata { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-38%) } }
@keyframes chapo-tecla { 0%,100% { opacity: .15 } 50% { opacity: 1 } }
.chapo-orbe, .chapo-orbe * { box-sizing: border-box }
.chapo-orbe .ch-anim { animation-play-state: running }
.chapo-orbe.quieto .ch-anim { animation: none !important }
@media (prefers-reduced-motion: reduce) { .chapo-orbe .ch-anim { animation: none !important } }
`

export default function ChapoOrbe({ tamano = 64, trabajando = true, style }) {
  const t = tamano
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
      {/* el círculo con volumen */}
      <span className="ch-anim" style={{
        position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden',
        background: 'radial-gradient(circle at 32% 26%, #ffd9a0 0%, #ffb347 28%, #ff8a1e 62%, #e0600a 100%)',
        boxShadow: `inset ${-t * 0.06}px ${-t * 0.08}px ${t * 0.16}px rgba(150,50,0,.45), inset ${t * 0.04}px ${t * 0.05}px ${t * 0.1}px rgba(255,255,255,.45), 0 ${t * 0.06}px ${t * 0.16}px rgba(200,80,0,.35)`,
        animation: 'chapo-respira 2.4s ease-in-out infinite',
      }}>
        {/* Chapo */}
        <img
          className="ch-anim"
          src="/assets/chapo/chapo-cara.png"
          alt=""
          draggable={false}
          style={{
            position: 'absolute', left: '14%', top: '10%', width: '74%', height: 'auto',
            transformOrigin: '50% 90%',
            animation: 'chapo-cabeza .9s ease-in-out infinite',
            userSelect: 'none', pointerEvents: 'none',
          }}
        />
        {/* la laptop: tapa de atrás y teclado */}
        <span style={{
          position: 'absolute', left: '16%', right: '16%', bottom: '17%', height: '20%',
          borderRadius: `${t * 0.04}px ${t * 0.04}px ${t * 0.015}px ${t * 0.015}px`,
          background: 'linear-gradient(180deg, #3b5f8f 0%, #2b4a74 100%)',
          boxShadow: `0 ${t * 0.015}px 0 rgba(0,0,0,.2)`,
        }}>
          {/* luz de la pantalla y teclitas que se prenden */}
          <span style={{ position: 'absolute', left: '42%', top: '30%', width: '16%', height: '16%', borderRadius: '50%', background: '#fff', opacity: .85 }} />
          {[0, 1, 2].map(i => (
            <span key={i} className="ch-anim" style={{
              position: 'absolute', bottom: '14%', left: `${22 + i * 22}%`, width: '12%', height: '12%', borderRadius: 2,
              background: '#bfe3ff', animation: `chapo-tecla .45s ${i * 0.15}s ease-in-out infinite`,
            }} />
          ))}
        </span>
        <span style={{
          position: 'absolute', left: '8%', right: '8%', bottom: '11%', height: '7%', borderRadius: t * 0.02,
          background: 'linear-gradient(180deg, #d9e2ec 0%, #aab8c8 100%)', boxShadow: '0 1px 0 rgba(0,0,0,.25)',
        }} />
        {/* patitas tecleando, una y una */}
        {[0, 1].map(i => (
          <span key={i} className="ch-anim" style={{
            position: 'absolute', bottom: '15%', left: i === 0 ? '27%' : '57%', width: '16%', height: '10%',
            borderRadius: '50%', background: '#debca6', border: `${Math.max(1, t * 0.02)}px solid #3b5f8f`,
            animation: `chapo-pata .3s ${i * 0.15}s ease-in-out infinite`,
          }} />
        ))}
        {/* brillo de arriba, para el volumen */}
        <span style={{
          position: 'absolute', left: '16%', top: '7%', width: '42%', height: '24%', borderRadius: '50%',
          background: 'radial-gradient(ellipse, rgba(255,255,255,.55) 0%, rgba(255,255,255,0) 70%)',
          pointerEvents: 'none',
        }} />
      </span>
    </span>
  )
}
