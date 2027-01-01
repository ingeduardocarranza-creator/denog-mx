// Motivos de las salidas de efectivo. Se guardan como texto en la justificación
// del corte (o en el motivo del retiro), igual que siempre: los botones solo
// ahorran escribir y hacen que "El mes" los acomode sin adivinar.
export const MOTIVOS_RETIRO = ['Retiro de Lalo', 'Nómina', 'Pago a repartidor', 'Depósito al banco', 'Gasto de la tienda']
export const MOTIVOS_FALTA = ['Retiro de Lalo', 'Nómina', 'Domicilio cobrado aparte', 'Pago a repartidor', 'Faltó de verdad']

// Lo que conviene dejar en la caja para dar cambio.
export const CAMBIO = 500

const sinAcentos = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// El orden importa: "lalo cobros domicilios" es un domicilio, no un retiro.
const REGLAS = [
  ['nomina', /nomina|sueldo|pago (de |a )?miguel|pagarle/],
  ['gasto', /repartidor|deposito|gasto|insumo|compra|\brenta\b/],
  ['domicilio', /domicilio|\breparto|\bentregas\b/],
  ['retiro', /retir|\blalo\b|eduardo/],
  ['falta', /faltante|\bfalto\b/],
]

// A qué renglón de "A dónde se fue el efectivo" va una salida, según lo que
// escribieron. Lo que no se entiende se dice: 'duda'.
export function clasificar(texto) {
  const t = sinAcentos(texto)
  return REGLAS.find(([, r]) => r.test(t))?.[0] || 'duda'
}
