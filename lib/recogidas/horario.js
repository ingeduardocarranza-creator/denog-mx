// Horas a las que se puede avisar "voy por mi pedido". Todo en hora de
// Hermosillo (UTC-7 todo el año). Mismo horario que lib/cobranza/calcular.js.
const ABRE = 10 * 60
const cierraEn = (dia) => (dia === 0 ? 0 : dia === 6 ? 17 * 60 : 19 * 60)
const local = (d) => new Date(d.getTime() - 7 * 3600e3)
const minutosDe = (d) => local(d).getUTCHours() * 60 + local(d).getUTCMinutes()

export const fechaLocal = (d = new Date()) => local(d).toISOString().slice(0, 10)
export const aInstante = (fecha, minutos) => new Date(`${fecha}T${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}:00-07:00`)
const texto = (m) => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`
export const horaTexto = (iso) => texto(minutosDe(new Date(iso)))
// "a la 1:20 pm", "a las 3:00 pm"
export const aLas = (iso) => { const h = horaTexto(iso); return `a la${h.startsWith('1:') ? '' : 's'} ${h}` }

// Lo que se ofrece hoy: [{ valor: ISO, texto }]. Vacío si ya cerró o es domingo.
export function horasDeHoy(ahora = new Date()) {
  const fecha = fechaLocal(ahora), cierra = cierraEn(local(ahora).getUTCDay()), m = minutosDe(ahora)
  const opcion = (min, t) => ({ valor: aInstante(fecha, min).toISOString(), texto: t || texto(min) })
  const abierto = m >= ABRE && m < cierra
  const prontas = abierto ? [[15, 'En 15 min'], [30, 'En 30 min'], [60, 'En 1 hora']].filter(([x]) => m + x < cierra).map(([x, t]) => opcion(m + x, t)) : []
  const enteras = []
  for (let h = ABRE; h < cierra; h += 60) if (h > m + (abierto ? 75 : 0)) enteras.push(opcion(h))
  if (abierto && !prontas.length) prontas.push(opcion(Math.min(m + 5, cierra - 1), 'Ya voy llegando'))
  return [...prontas, ...enteras]
}
export const cierreDeHoy = (ahora = new Date()) => { const c = cierraEn(local(ahora).getUTCDay()); return c ? texto(c) : null }
export function proximaApertura(ahora = new Date()) {
  const dia = local(ahora).getUTCDay()
  return dia === 6 ? 'el lunes a las 10:00 am' : 'mañana a las 10:00 am'
}
// El servidor no acepta una hora con la tienda cerrada ni de otro día.
export function horaValida(iso, ahora = new Date()) {
  const d = new Date(iso)
  if (isNaN(d) || fechaLocal(d) !== fechaLocal(ahora) || d < ahora.getTime() - 5 * 60e3) return false
  const m = minutosDe(d)
  return m >= ABRE && m < cierraEn(local(d).getUTCDay())
}
