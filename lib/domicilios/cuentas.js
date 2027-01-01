// Cuánto se cobra en la puerta y qué lleva cada domicilio. Un solo lugar para
// la lista, la ventana de cobro y el registro del pago.
export const anticiposDe = d => (d.anticipos_detalle || []).reduce((s, a) => s + (a.monto || 0), 0)
export const totalAPagar = d => (d.es_externo
  ? Math.max(0, (d.total || 0) - (d.pago_anticipado_ext || 0))
  : Math.max(0, (d.total || 0) - anticiposDe(d)))
// Mientras no se elige el envío el total está vacío: se enseña lo de la
// mercancía, para no decir "Pagado" por error.
export const sinEnvio = d => d.estado === 'pendiente'
export const porCobrar = d => (sinEnvio(d) && !d.es_externo ? Math.max(0, (d.subtotal || 0) - anticiposDe(d)) : totalAPagar(d))
// Externo que pagó todo al comprar: se entrega sin pasar por la caja.
export const pagoAnticipado = d => d.es_externo && d.forma_pago_ext === 'anticipado'

export const nombreDe = d => (d.es_externo ? d.nombre_externo : d.clientes?.nombre) || 'Cliente'
export const primerNombre = d => nombreDe(d).trim().split(/\s+/)[0]
export const abierto = d => ['pendiente', 'confirmado', 'en_camino'].includes(d.estado)

// Ya se pasó con el cliente pero su pago no ha llegado: sigue abierto (en
// camino) y sale de la ruta hasta que pague. La marca vive en carga_ok junto a
// las de la lista de carga, así no hace falta otra columna.
export const MARCA_PAGO = 'pago:pendiente'
export const esperaPago = d => d.estado === 'en_camino' && Array.isArray(d.carga_ok) && d.carga_ok.includes(MARCA_PAGO)

export const contar = l => l.reduce((s, i) => s + (i.cantidad || 1), 0)
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

const TITULOS = { tienda: 'Compras de la tienda', mercadito: 'Pedido del Mercadito', apartado: 'Apartados de tienda' }
// Las piezas por entrega, la más antigua primero; lo que no viene de un estado
// de cuenta va al final. Lo frágil siempre arriba de su grupo.
export function agrupar(items) {
  const mapa = new Map()
  for (const it of items) {
    const k = it.entrega_fecha || it.origen || 'otras'
    if (!mapa.has(k)) mapa.set(k, { k, fecha: it.entrega_fecha || null, titulo: TITULOS[it.origen] || 'Otras piezas', items: [] })
    mapa.get(k).items.push(it)
  }
  return [...mapa.values()]
    .map(g => ({ ...g, items: [...g.items.filter(i => i.fragil), ...g.items.filter(i => !i.fragil)] }))
    .sort((a, b) => (a.fecha && b.fecha ? a.fecha.localeCompare(b.fecha) : a.fecha ? -1 : b.fecha ? 1 : 0))
}
