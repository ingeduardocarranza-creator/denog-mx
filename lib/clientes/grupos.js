// Cómo compra cada cliente, contado por entregas. Cuentas puras, sin base: las
// usan la API y la pantalla de Clientes.
import { a10Digitos } from '@/lib/whatsapp/telefono'

export const ULTIMAS = 6
// Lo que no llegó, se canceló o sigue pausado no es compra (mismo criterio que
// lib/estadosCuenta/armar.js).
export const FUERA = ['no_llego', 'pendiente', 'Cancelado', 'descartado']

const dia = f => String(f).slice(0, 10)
const diasEntre = (a, b) => Math.round((new Date(`${dia(b)}T12:00:00Z`) - new Date(`${dia(a)}T12:00:00Z`)) / 86400000)

// Las entregas que ya llegaron, de la más nueva a la más vieja. Dos pegadas
// (17 y 19 de noviembre) son la misma compra repartida en dos viajes: cuentan
// como una, o parecería que casi todos se saltaron la segunda.
export function juntarEntregas(entregas) {
  const l = (entregas || []).filter(e => e.estado === 'en_tienda' && e.fecha_entrega)
    .sort((a, b) => dia(a.fecha_entrega).localeCompare(dia(b.fecha_entrega)))
  const juntas = []
  for (const e of l) {
    const u = juntas[juntas.length - 1]
    if (u && diasEntre(u.fecha, e.fecha_entrega) <= 3) u.ids.push(e.id)
    else juntas.push({ fecha: dia(e.fecha_entrega), ids: [e.id] })
  }
  return juntas.reverse()
}

// cliente → { co: lo que compró en cada una de las últimas seis, an: en cuántas
// anteriores compró, prox: ya pidió para la entrega que viene }
export function resumirCompras(pedidos, entregas) {
  const juntas = juntarEntregas(entregas)
  const lugar = new Map(juntas.flatMap((j, i) => j.ids.map(id => [id, i])))
  const futuras = new Set((entregas || []).filter(e => e.estado === 'futura').map(e => e.id))
  const por = {}
  for (const p of pedidos) {
    if (!p.cliente_id || FUERA.includes(p.estado)) continue
    const c = por[p.cliente_id] ||= { co: Array(ULTIMAS).fill(0), viejas: new Set(), prox: false }
    if (futuras.has(p.entrega_id)) { c.prox = true; continue }
    const i = lugar.get(p.entrega_id)
    if (i === undefined) continue
    if (i < ULTIMAS) c.co[i] += Number(p.precio_venta) || 0
    else c.viejas.add(i)
  }
  return {
    fechas: juntas.slice(0, ULTIMAS).map(j => j.fecha),
    compras: Object.fromEntries(Object.entries(por).map(([id, c]) => [id, { co: c.co, an: c.viejas.size, prox: c.prox }])),
  }
}

// ¿Pagó después de la fecha límite? Solo se juzga donde hubo fecha límite (se
// ponen desde septiembre de 2026). `saldo` es lo que falta de esa entrega.
export function puntualidad(grupos, hoy) {
  const con = grupos.filter(g => g.limite)
  const tarde = con.filter(g => (g.saldo > 0.5 ? hoy > dia(g.limite) : g.pagos.some(p => dia(p.creado_en) > dia(g.limite)))).length
  return { con: con.length, tarde }
}

export const SIN = { co: Array(ULTIMAS).fill(0), an: 0, prox: false }
export const telefonoMal = c => a10Digitos(c.telefono).length !== 10
const veces = c => c.co.filter(Boolean).length + c.an
export const ES = {
  todos: () => true,
  seguido: c => c.co.slice(0, 4).filter(Boolean).length >= 3,
  nuevos: c => veces(c) <= 2 && !!(c.prox || c.co[0] || c.co[1]),
  alejados: c => !c.prox && veces(c) >= 2 && !c.co.slice(0, 3).some(Boolean),
  sintel: telefonoMal,
}
// El color y la etiqueta con que sale: lo que hay que atender, primero.
export const grupoDe = c => ['sintel', 'seguido', 'alejados', 'nuevos'].find(k => ES[k](c)) || ''
