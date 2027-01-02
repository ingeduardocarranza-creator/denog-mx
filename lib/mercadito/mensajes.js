// Lo que se le escribe al cliente por WhatsApp sobre su pedido del Mercadito.
// No dice "comprobante" ni "pago": la IA que lee ese WhatsApp lo registraría.
import { paraWaMe } from '../whatsapp/telefono'
import { presentar } from './nombres'
import { DIAS_PARA_LIBERAR } from '../pos/apartadosUtils'

export const nombreCorto = (n) => { const p = presentar(n); return [p.marca, p.nombre].filter(Boolean).join(' ') }
export const primerNombre = (n) => String(n || '').trim().split(/\s+/)[0] || 'Hola'
export const hace = (iso, ahora = Date.now()) => {
  const m = Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / 60000))
  return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : m < 2880 ? 'hace 1 día' : `hace ${Math.floor(m / 1440)} días`
}
export const guardadoHasta = (desde) => new Date(new Date(desde).getTime() + DIAS_PARA_LIBERAR * 86400000)
  .toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Hermosillo' })

const lista = (items) => {
  const l = items.map((i) => `${i.cantidad > 1 ? `${i.cantidad} de ` : ''}${nombreCorto(i.nombre)}`)
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] || ''
}
const pesos = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })
export const sumar = (items) => (items || []).reduce((s, i) => s + (Number(i.precio_unitario) || 0) * (Number(i.cantidad) || 0), 0)

export function avisoDelPedido({ nombre, items = [], faltantes = [], desde, domicilio }) {
  const partes = [`Hola, ${primerNombre(nombre)}.`]
  if (items.length) partes.push(`Ya te apartamos ${lista(items)}. Son ${pesos(sumar(items))}${domicilio ? ' y va en tu domicilio.' : ` y te lo guardamos hasta el ${guardadoHasta(desde || Date.now())}.`}`)
  // De lo mismo había menos de lo que pidió, o no había nada.
  const parcial = (f) => items.find((i) => String(i.producto_id) === String(f.producto_id))
  const nada = faltantes.filter((f) => !parcial(f))
  for (const f of faltantes.filter(parcial)) partes.push(`Solo había ${parcial(f).cantidad} de ${parcial(f).cantidad + f.cantidad}${items.length > 1 ? ` de ${nombreCorto(f.nombre)}` : ''}.`)
  if (nada.length) partes.push(`${items.length ? 'Lo que ya no alcanzó' : 'Se vendió en la tienda antes de poder apartarlo'}: ${lista(nada)}. No se te cobra.`)
  return partes.join(' ')
}
export const avisoLiberado = (nombre, producto) => `Hola, ${primerNombre(nombre)}. Ya no pudimos guardarte ${nombreCorto(producto)}. No se te cobra.`
export const ligaWa = (telefono, texto) => {
  const t = paraWaMe(telefono)
  return t ? `https://wa.me/${t}?text=${encodeURIComponent(texto)}` : null
}
