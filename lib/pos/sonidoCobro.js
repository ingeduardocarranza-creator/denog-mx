// Sonido al completar un cobro: gota de agua y acorde suave. Se genera en el
// navegador, así que no hay archivo que descargar.
const LLAVE = 'pos_sonido_cobro'
let ctx = null

export const sonidoEncendido = () => {
  try { return localStorage.getItem(LLAVE) !== 'no' } catch { return true }
}
export const guardarSonido = (si) => {
  try { localStorage.setItem(LLAVE, si ? 'si' : 'no') } catch {}
}

// Los navegadores solo dejan sonar si el audio se abre dentro de un clic, y la
// respuesta del cobro llega después: por eso se prepara al confirmar.
export function prepararSonido() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)()
    ctx.resume()
  } catch {}
}

function mesa() {
  const t0 = ctx.currentTime + 0.03
  const salida = ctx.createGain()
  salida.gain.value = 0.55
  salida.connect(ctx.destination)

  return (desde, hasta, t, dura, volumen) => {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.setValueAtTime(desde, t0 + t)
    if (hasta !== desde) o.frequency.exponentialRampToValueAtTime(hasta, t0 + t + dura * 0.6)
    g.gain.setValueAtTime(0.0001, t0 + t)
    g.gain.exponentialRampToValueAtTime(volumen, t0 + t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + dura)
    o.connect(g).connect(salida)
    o.start(t0 + t)
    o.stop(t0 + t + dura + 0.05)
  }
}

// Un cliente avisó que viene: dos campanadas, distintas a las del cobro.
export function sonarAviso() {
  if (!ctx) return
  const tono = mesa()
  ;[0, 0.28, 0.9, 1.18].forEach((t, i) => tono(i % 2 ? 659.25 : 880, i % 2 ? 659.25 : 880, t, 0.7, 0.5))
}

export function sonarCobro() {
  if (!ctx || !sonidoEncendido()) return
  const tono = mesa()

  tono(320, 1150, 0, 0.22, 0.42)
  tono(520, 1500, 0.16, 0.18, 0.22)
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const t = 0.55 + i * 0.07
    tono(f, f, t, 1.5, 0.18)
    tono(f * 2.01, f * 2.01, t, 0.9, 0.054)
    tono(f * 3.98, f * 3.98, t, 0.38, 0.022)
  })
}
