// Avisos de cobranza automáticos.
//
// Regla (pedida por Lalo, 12 dic 2026):
//  · Arranca con la entrega del 5 de diciembre: las entregas anteriores no
//    entran a lo automático (se siguen recordando a mano desde Cobranza).
//  · Por cada entrega con saldo salen hasta 3 avisos:
//      1º el mismo día de la fecha límite,
//      2º 3 días después,
//      3º 5 días después (así no choca con el día de la siguiente entrega).
//    Si el día cae en domingo, sale el lunes. El 1 de enero no sale nada:
//    el 2º o 3º aviso que caiga ese día se quita (pedido de Lalo para la
//    entrega del 21 dic: quedan 29 dic y lunes 4 ene). Si fuera el 1º aviso,
//    sale el siguiente día con tienda abierta.
//  · Qué mensaje va (por vencer / vencido) sigue la regla de calcular.js,
//    pero el saldo y la imagen solo incluyen entregas desde el 5 dic: las
//    anteriores todavía tienen pedidos por limpiar (pedido de Lalo).
//  · No sale si: está en pausa, prometió pasar y la fecha de su promesa no ha
//    llegado, pagó de más en otra entrega y no se ha revisado, no tiene teléfono, o ya se le mandó un recordatorio (a mano o
//    automático) hoy o ayer.
//  · Solo corre si COBRANZA_AVISOS_AUTOMATICOS=si en Vercel. Sin eso, el cron
//    solo arma la lista y no manda nada.

import { porRevisar, PRIMERA_ENTREGA } from './estado'
export { PRIMERA_ENTREGA }                    // entregas desde aquí entran a lo automático

export const DIAS_AVISOS = [0, 3, 5]          // días después de la fecha límite
const ESPERA_DIAS = 2                         // no repetir si hubo recordatorio hoy o ayer

export function avisosEncendidos() {
  return String(process.env.COBRANZA_AVISOS_AUTOMATICOS || '').toLowerCase() === 'si'
}

export function sumarDias(iso, n) {
  const d = new Date(String(iso).slice(0, 10) + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const esDomingo = (iso) => new Date(String(iso).slice(0, 10) + 'T12:00:00').getDay() === 0

const SIN_AVISOS = ['01-01']                    // días (mes-día) en que no sale nada
const esDiaSinAvisos = (iso) => esDomingo(iso) || SIN_AVISOS.includes(String(iso).slice(5, 10))

// Día en que sale el aviso n (0, 3 o 5 días después del límite).
// null si ese aviso no sale (2º o 3º que cae el 1 de enero).
export function diaDelAviso(fechaLimite, n) {
  let d = sumarDias(fechaLimite, n)
  if (n > 0 && SIN_AVISOS.includes(d.slice(5, 10))) return null
  while (esDiaSinAvisos(d)) d = sumarDias(d, 1)
  return d
}

// Qué mensaje le toca en un día dado. Misma regla que calcular.js.
export function avisoParaDia(grupos, dia) {
  const conLimite = grupos.filter(g => g.fechaLimite)
  const enPlazo = conLimite.filter(g => g.fechaLimite >= dia)
  if (enPlazo.length > 0) return { aviso: 'por_vencer', fechaAviso: enPlazo.map(g => g.fechaLimite).sort()[0] }
  const venc = conLimite.map(g => g.fechaLimite).sort().reverse()[0] || null
  return { aviso: 'vencido', fechaAviso: venc }
}

// ¿Qué aviso automático (1, 2 o 3) le toca hoy a este cliente? null si ninguno.
export function numeroDeAvisoHoy(c, dia) {
  let numero = null
  for (const g of c.grupos || []) {
    if (!g.fechaLimite || g.limiteEstimado) continue
    if (String(g.fechaEntrega).slice(0, 10) < PRIMERA_ENTREGA) continue
    DIAS_AVISOS.forEach((n, i) => {
      if (diaDelAviso(g.fechaLimite, n) === dia) numero = Math.max(numero || 0, i + 1)
    })
  }
  return numero
}

// Motivo para no mandarlo, o null si sí sale.
export function motivoParaNoMandar(c, dia, ultimoDia) {
  if (c.pausa && c.pausa.hasta >= dia) return `en pausa hasta el ${c.pausa.hasta}`
  if (c.promesa && c.promesa.fecha >= dia) return `prometió pasar el ${c.promesa.fecha}`
  if (porRevisar(c)) return 'pagó de más en otra entrega, falta revisarlo'
  if (String(c.telefono || '').length !== 10) return 'sin teléfono'
  if (ultimoDia && ultimoDia > sumarDias(dia, -ESPERA_DIAS)) return 'ya tuvo recordatorio hoy o ayer'
  return null
}

// Lista de hoy: a quién le toca y a quién no (con el motivo).
// ultimoDiaDe(c) -> 'YYYY-MM-DD' del último recordatorio, o null.
export function avisosDelDia(clientes, dia, ultimoDiaDe) {
  const mandar = []
  const omitir = []
  for (const c of clientes) {
    const numero = numeroDeAvisoHoy(c, dia)
    if (!numero) continue
    // Solo lo de las entregas desde PRIMERA_ENTREGA (pedido de Lalo: las
    // anteriores todavía tienen datos por limpiar).
    const grupos = c.grupos.filter(g => String(g.fechaEntrega).slice(0, 10) >= PRIMERA_ENTREGA)
    const { aviso, fechaAviso } = avisoParaDia(grupos, dia)
    const saldo = grupos.reduce((t, g) => t + g.saldo, 0)
    const fila = { clienteId: c.clienteId, nombre: c.nombre, telefono: c.telefono, saldo, numero, aviso, fechaAviso }
    const motivo = motivoParaNoMandar(c, dia, ultimoDiaDe(c))
    if (motivo) omitir.push({ ...fila, motivo })
    else mandar.push(fila)
  }
  return { mandar, omitir }
}

// Vista previa de los próximos días, suponiendo que nadie paga mientras tanto.
export function calendarioDeAvisos(clientes, desde, dias = 21) {
  const ultimo = {}
  for (const c of clientes) {
    const u = c.recordatorios?.ultimoEn
    ultimo[c.clienteId] = u ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Hermosillo' }).format(new Date(u)) : null
  }
  const salida = []
  for (let i = 0; i < dias; i++) {
    const dia = sumarDias(desde, i)
    if (esDomingo(dia)) continue
    const { mandar, omitir } = avisosDelDia(clientes, dia, c => ultimo[c.clienteId])
    for (const m of mandar) ultimo[m.clienteId] = dia
    if (mandar.length || omitir.length) salida.push({ dia, mandar, omitir })
  }
  return salida
}
