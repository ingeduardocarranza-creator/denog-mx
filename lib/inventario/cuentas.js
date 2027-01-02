// Cuentas del conteo físico. Un renglón guarda cuántas piezas decía el sistema
// cuando se empezó a contar ese artículo (stock_sistema) y cuántas se hallaron.
export const MOTIVOS = ['No aparece', 'Se vendió sin cobrar', 'Se dañó', 'Estaba mal registrado', 'Otro']
export const VOLVER = 'Volver a contar'   // nota de un renglón que el admin regresó
export const DE_NUEVO = 'Se contó otra vez' // su conteo ya no vale: hay uno más nuevo

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

// ¿El sistema espera encontrarlo? Si ya se contó, manda lo que decía al contar:
// una venta a medio conteo no lo saca de la cuenta.
export const esperado = (p, r) => (r ? r.stock_sistema : Number(p.stock) || 0) > 0

// Hubo una venta o entrada desde que se contó: la diferencia puede ser eso.
export const seMovio = (p, r) => (Number(p.stock) || 0) !== r.stock_sistema

export const diferencia = (contada, sistema) => ({ cantidad_contada: contada, diferencia: contada - sistema })

// Artículos que ya salieron del stock pero siguen en la tienda: apartados,
// domicilios externos que no han salido y pedidos del Mercadito sin entregar.
export function yaVendidas({ apartados = [], domicilios = [], pedidos = [] }) {
  const t = {}
  const suma = (id, n) => { if (id) t[id] = (t[id] || 0) + (Number(n) || 0) }
  for (const a of apartados) suma(a.producto_id, a.cantidad)
  for (const d of domicilios) for (const i of Array.isArray(d.items_tienda) ? d.items_tienda : []) if (i.stockDisponible != null) suma(i.productoId, i.cantidad)
  for (const p of pedidos) for (const i of Array.isArray(p.items) ? p.items : []) suma(i.producto_id, i.cantidad)
  return t
}

export const fecha = f => {
  const d = f && new Date(f)
  return d && !isNaN(d) ? d.toLocaleString('es-MX', { timeZone: 'America/Hermosillo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''
}
export const dia = f => {
  const d = f && new Date(f)
  return d && !isNaN(d) ? d.toLocaleDateString('es-MX', { timeZone: 'America/Hermosillo', day: 'numeric', month: 'short' }) : ''
}
