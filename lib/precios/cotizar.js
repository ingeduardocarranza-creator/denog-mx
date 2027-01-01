// Precio de venta a partir de dólares. La lista es la de Lalo (6 nov 2026) y
// manda sobre cualquier fórmula: si cambia, se cambia solo aquí.
import { costoDeUsd, precioSugerido } from '../catalogo/costo.js'

// El lugar es el precio en dólares: LISTA[13] es lo que se cobra por algo de $13.
export const LISTA = [0,
  50, 65, 95, 125, 165, 195, 215, 245, 275, 310,
  335, 365, 395, 435, 465, 485, 495, 535, 575, 595,
  635, 670, 695, 735, 760, 795, 825, 850, 875, 895,
  935, 975, 995, 1035, 1065, 1095, 1125, 1150, 1185, 1200,
  1245, 1280, 1310, 1340, 1365, 1400, 1430, 1460, 1490, 1520]
export const TOPE = LISTA.length - 1
// Sobre el costo. Con el dólar a 20 continúa la lista donde termina.
export const PORCENTAJE = 40

// "12,99", "1,299.50" y "$8" son números; lo demás vale 0.
export function aNumero(t) {
  let s = String(t ?? '').replace(/[^\d.,]/g, '')
  s = /,\d{1,2}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '')
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : 0
}

// `ajuste` son los pesos que se le suben o bajan a mano a cada pieza.
export function cotizar({ usd, piezas = 1, tc, pct = 0, modo = 'lista', porcentaje = PORCENTAJE, ajuste = 0 }) {
  const dolares = aNumero(usd)
  const entero = Math.ceil(dolares - 1e-9) // siempre al dólar de arriba: 14.50 cuenta como 15
  const costo = costoDeUsd(dolares, pct, tc)
  const deLista = modo === 'lista' && entero <= TOPE
  const original = !(dolares > 0) ? 0 : deLista ? LISTA[entero] : precioSugerido(costo, 1 + porcentaje / 100)
  const precio = original ? Math.max(5, original + ajuste) : 0
  const total = precio * piezas
  const costoTotal = Math.round(costo * piezas * 100) / 100
  const gana = total - costoTotal
  return { dolares, entero, deLista, original, precio, total, costo, costoTotal, gana, deCada100: total ? Math.round((gana / total) * 100) : 0 }
}

const pesos = (n) => `$${Math.round(n).toLocaleString('es-MX')}`

// Lo que se le manda al cliente: nunca lleva dólares, costo ni ganancia.
export function mensajePrecio({ nombre, piezas, precio, total }) {
  const n = String(nombre || '').trim()
  return `¡Hola! Te paso el precio${n ? ` de ${n}` : ''}:\n${pesos(precio)}${piezas > 1 ? ` cada pieza\n${piezas} piezas: ${pesos(total)}` : ''}\n¿Te lo pedimos?`
}
