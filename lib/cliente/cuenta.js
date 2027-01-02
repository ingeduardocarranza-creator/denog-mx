// La cuenta que ve el cliente en denog.mx. Misma regla que el punto de venta
// (lib/pos/cuentaEntrega.js) y el estado de cuenta:
//
//   falta = toda la mercancía de la entrega - TODO lo que ya abonó a ella
//
// No basta con restar los anticipos: quien recogió una parte y la pagó en el
// mostrador veía esa parte como si todavía la debiera. El envío se paga aparte,
// en la puerta, así que no entra ni en lo que debe ni en lo que pagó.
const num = n => Number(n) || 0

export const sumaArticulos = items => (items || []).reduce((s, p) => s + num(p.precio_venta), 0)
export const pagadoDeEntrega = (pagos, entregaId) =>
  entregaId ? (pagos || []).filter(p => p.entrega_id === entregaId).reduce((s, p) => s + num(p.monto), 0) : 0
export const faltaDeEntrega = (items, pagos, entregaId) =>
  Math.max(0, sumaArticulos(items) - pagadoDeEntrega(pagos, entregaId))

// Un pedido del Mercadito no se debe hasta que Denog confirma que lo tiene,
// pero el cliente lo ve en su cuenta desde que lo manda.
export const POR_CONFIRMAR = ['nuevo', 'confirmado', 'esperando_anticipo']
export const CONFIRMADOS = ['aprobado', 'agregado']
export const totalPedidoMercadito = p => (p.items || []).reduce((s, it) => s + num(it.precio_unitario) * num(it.cantidad), 0)
export const saldoMercadito = p => Math.max(0, totalPedidoMercadito(p) - num(p.pagado))

// Apartados de tienda: se cobran y se recogen en el punto de venta.
export const saldoApartados = l => (l || []).reduce((s, a) => s + num(a.saldo), 0)
