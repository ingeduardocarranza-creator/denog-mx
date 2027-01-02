// El Cotizador deja aquí lo cotizado y Pedidos lo recoge al abrir, una sola vez.
const LLAVE = 'pedido_cotizado'

export function dejarPedido(datos) {
  try { sessionStorage.setItem(LLAVE, JSON.stringify(datos)); return true } catch { return false }
}

export function recogerPedido() {
  try {
    const d = JSON.parse(sessionStorage.getItem(LLAVE))
    sessionStorage.removeItem(LLAVE)
    return d && Number(d.precio_usd) > 0 ? d : null
  } catch { return null }
}
