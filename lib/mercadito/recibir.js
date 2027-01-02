// Cómo quiere recibir su pedido del Mercadito. El texto se guarda en el
// historial del pedido: así lo lee el equipo y de ahí lo lee su cuenta.
export const RECIBIR = {
  tienda: 'Lo recoge en la tienda',
  entrega: 'Lo quiere con su próxima entrega',
  domicilio: 'Lo quiere a domicilio',
}

export function comoRecibe(historial) {
  const texto = (historial || [])[0]?.label || ''
  return Object.keys(RECIBIR).find((k) => texto.endsWith(RECIBIR[k])) || null
}
