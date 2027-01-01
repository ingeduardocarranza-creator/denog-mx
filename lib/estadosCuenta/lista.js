// Cómo va cada cliente en la pantalla de Estados de cuenta: a quién falta
// mandarle, a quién ya y a quién hay que atender. Cuentas puras, sin base.
import { netoDeGrupo, saldoDeGrupos } from './dibujar'
import { a10Digitos } from '@/lib/whatsapp/telefono'

const suma = (l, f) => l.reduce((s, x) => s + (Number(f(x)) || 0), 0)
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

// Lo que no está en la mano no se cobra (mismo criterio que armar.js).
const FUERA = ['no_llego', 'pendiente', 'Cancelado', 'descartado']
const DINERO = ['precio_venta', 'cantidad', 'entrega_id', 'cliente_id', 'pendiente_aprobacion']

// ¿Este renglón de la bitácora cambia lo que dice el estado de cuenta? Empacar
// o entregar no; el precio, las piezas o que algo no haya llegado, sí.
export function cambiaLaCuenta(b) {
  if (b.operacion === 'DELETE') return true
  const c = b.cambios || []
  if (c.some(k => DINERO.includes(k))) return true
  return c.includes('estado') && FUERA.includes(b.estado_antes) !== FUERA.includes(b.estado_despues)
}

// Lo que pasó después de mandárselo. Las horas son comparables como texto:
// la base guarda todas en hora de Hermosillo; `desde` viene igual.
export function cambiosDespues({ desde, pedidos, pagos, bitacora }) {
  const abonos = suma(pagos.filter(p => p.creado_en > desde), p => p.monto)
  const nuevos = pedidos.filter(p => p.creado_en > desde && !FUERA.includes(p.estado)).length
  const tocados = new Set(bitacora.filter(b => b.ocurrio_en > desde && cambiaLaCuenta(b)).map(b => b.registro_id)).size
  if (!abonos && !nuevos && !tocados) return null
  return { abonos, nuevos, tocados }
}

export function textoCambio({ abonos, nuevos, tocados }) {
  const t = [
    abonos > 0 && `abonó $${abonos.toLocaleString('es-MX', { maximumFractionDigits: 2 })}`,
    abonos < 0 && 'se le regresó dinero',
    nuevos > 0 && `se ${nuevos === 1 ? 'agregó' : 'agregaron'} ${plural(nuevos, 'artículo', 'artículos')}`,
    tocados > 0 && `${nuevos || abonos ? '' : 'se '}${tocados === 1 ? 'corrigió' : 'corrigieron'} ${plural(tocados, 'artículo', 'artículos')}`,
  ].filter(Boolean).join(' y ')
  return `${t.charAt(0).toUpperCase()}${t.slice(1)} después de mandárselo`
}

// Lo que contesta WhatsApp viene en inglés y con número.
export function textoFallo(t) {
  const f = String(t || '')
  if (/131026|undeliverable/i.test(f)) return 'WhatsApp no puede entregarle a ese número'
  if (/131049|131048|healthy ecosystem/i.test(f)) return 'WhatsApp pide esperar antes de escribirle otra vez'
  if (/temporar|unavailable|try again|ETIMEDOUT|ECONNRESET|fetch failed|contestó 5\d\d/i.test(f)) return 'WhatsApp falló un momento'
  return f || 'No salió'
}

// { entregaId, cliente, grupos } + su envío → lo que pinta la lista
export function ponerAlDia(d, { envio = null, cambio = null } = {}) {
  const pedidos = d.grupos.flatMap(g => g.pedidos)
  const saldo = saldoDeGrupos(d.grupos)
  const espera = (d.cliente.sinLlegar || []).some(a => a.tipo === 'pendiente')
  // Quien ya se llevó todo no necesita que se le mande nada.
  const recogido = pedidos.length > 0 && !espera && pedidos.every(p => p.estado === 'Entregado')
  // Ya se llevó lo de la entrega que se consulta, aunque deba otra.
  const avisos = (d.cliente.sinLlegar || []).length > 0
  const suyos = d.grupos.filter(g => g.entrega && g.entrega.id === d.entregaId).flatMap(g => g.pedidos)
  const recogioEsta = recogido || (!!d.entregaId && !avisos && suyos.length > 0 && suyos.every(p => p.estado === 'Entregado'))
  const telefono = a10Digitos(d.cliente.telefono)
  const conTel = telefono.length === 10
  const enviado = envio?.en || null
  const fallo = envio?.fallo || null
  const cambioVivo = enviado && !recogioEsta ? cambio : null
  return {
    ...d, id: d.cliente.id, saldo, recogido, recogioEsta, conTel, enviado, fallo, cambio: cambioVivo,
    piezas: suma(pedidos, p => p.cantidad || 1),
    pagado: saldo <= 0 && pedidos.length > 0,
    sinMercancia: pedidos.length === 0,
    otra: d.grupos.length > 1 && d.grupos.slice(0, -1).some(g => !g.esApartados && netoDeGrupo(g).neto > 0),
    falta: !recogioEsta && conTel && !enviado && !fallo,
    atender: !recogioEsta && (!conTel || !!fallo || !!cambioVivo),
  }
}

const nor = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const coincide = (q, nombre, telefono) => {
  const t = nor(q).trim()
  if (!t) return true
  const n = t.replace(/\D/g, '')
  return t.split(/\s+/).every(p => nor(nombre).includes(p)) || (n.length > 2 && String(telefono || '').replace(/\D/g, '').includes(n))
}

export const EN = { por: x => x.falta, env: x => !!x.enviado, ate: x => x.atender }
export const avance = l => {
  const vivos = l.filter(x => !x.recogioEsta || x.enviado)
  return { enviados: vivos.filter(x => x.enviado).length, total: vivos.length, cobrar: suma(l, x => x.saldo) }
}

// La entrega con la que abre la pantalla: la de fecha más cercana a hoy.
export const masCercana = (entregas, hoy) => {
  const dias = e => Math.abs(new Date(`${String(e.fecha_entrega).slice(0, 10)}T12:00:00`) - new Date(`${hoy}T12:00:00`))
  return entregas.filter(e => e.fecha_entrega).reduce((m, e) => (!m || dias(e) < dias(m) ? e : m), null)
}

// "hoy, 10:42 am", "21 dic, 4:05 pm". Siempre en la hora de la tienda.
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const local = f => new Date(f).toLocaleString('sv-SE', { timeZone: 'America/Hermosillo' })
export function cuando(f, ahora = Date.now()) {
  const t = local(f), h = Number(t.slice(11, 13))
  const dia = t.slice(0, 10) === local(ahora).slice(0, 10) ? 'hoy' : `${Number(t.slice(8, 10))} ${MES[Number(t.slice(5, 7)) - 1]}`
  return `${dia}, ${h % 12 || 12}:${t.slice(14, 16)} ${h < 12 ? 'am' : 'pm'}`
}
