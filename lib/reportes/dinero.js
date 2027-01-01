// Reglas de dinero de Reportes. Las usan la API, la pantalla y el Excel, para
// que los tres digan lo mismo.
import { TIPO_ANTICIPO_TIENDA } from '@/lib/pos/apartadosUtils'

export const centavos = n => Math.round((Number(n) || 0) * 100) / 100
export const sumar = (lista, f) => centavos(lista.reduce((t, x) => t + (Number(f(x)) || 0), 0))
export const porciento = (a, b) => (b ? Math.round(a / b * 100) : 0)

// De qué negocio es un pago. Lo de la tienda nunca lleva entrega; lo de los
// pedidos siempre. Tener o no cliente no dice nada: también en el mostrador se
// cobra a nombre de un cliente.
//   otros = algo que no conocemos. No se esconde: la pantalla lo muestra aparte.
export function clase(p) {
  const tipo = String(p.tipo || '').toLowerCase()
  if (tipo === TIPO_ANTICIPO_TIENDA.toLowerCase()) return 'tienda'
  if (tipo.startsWith('envío') || tipo.startsWith('envio')) return 'envios'
  if (tipo === 'anticipo') return 'anticipos'
  if (p.entrega_id) return 'entregas'
  return tipo === 'venta liquidación' ? 'tienda' : 'otros'
}
export const negocio = c => (c === 'tienda' || c === 'otros' ? c : 'pedidos')
export const NOMBRE_CLASE = { entregas: 'Cobro al recoger', anticipos: 'Anticipo', envios: 'Envío', tienda: 'Tienda', otros: 'Otro cobro' }

// La base guarda la hora de la tienda sin zona, menos en ventas_tienda. Aquí
// todo queda como texto en hora de la tienda (Hermosillo no cambia de horario).
export function horaTienda(f) {
  const t = String(f || '')
  if (!/(Z|[+-]\d\d(:?\d\d)?)$/.test(t.slice(10))) return t
  return new Date(Date.parse(t.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')) - 7 * 3600e3).toISOString().slice(0, 23)
}

// "TAZAS Y TERMOS" y "Tazas y Termos" son la misma categoría.
export function categoria(c, vacio = 'Sin categoría') {
  const t = String(c || '').trim().replace(/\s+/g, ' ').toLowerCase()
  return t ? t[0].toUpperCase() + t.slice(1) : vacio
}

// Agrupa y ordena de mayor a menor. `medir` devuelve { total, ...más sumas }.
export function agrupar(lista, llave, medir) {
  const g = new Map()
  for (const x of lista) {
    const k = llave(x)
    const a = g.get(k) || { nombre: k, n: 0 }
    a.n += 1
    for (const [c, v] of Object.entries(medir(x))) a[c] = centavos((a[c] || 0) + (Number(v) || 0))
    g.set(k, a)
  }
  return [...g.values()].sort((a, b) => b.total - a.total)
}

// Lo que no llegó, se canceló o está pausado no cuenta como venta ni por cobrar.
// Es el mismo filtro del estado de cuenta y de Anticipos.
const NO_CUENTA = ['no_llego', 'cancelado', 'pendiente', 'descartado']
export const cuenta = p => !NO_CUENTA.includes(String(p.estado || '').toLowerCase())

// Cómo va una entrega: lo vendido, lo cobrado y quién debe. El envío no abona a
// los pedidos.
export function resumenEntrega(todos, pagos) {
  const pedidos = todos.filter(cuenta)
  const clientes = new Map()
  for (const p of pedidos) {
    const c = clientes.get(p.cliente_id) || { id: p.cliente_id, nombre: p.clientes?.nombre || 'Sin nombre', venta: 0, cobrado: 0, pedidos: 0 }
    c.venta += Number(p.precio_venta) || 0
    c.pedidos += 1
    clientes.set(p.cliente_id, c)
  }
  const abonos = pagos.filter(p => ['anticipos', 'entregas'].includes(clase(p)))
  for (const p of abonos) { const c = clientes.get(p.cliente_id); if (c) c.cobrado += Number(p.monto) || 0 }
  const lista = [...clientes.values()].map(c => ({ ...c, venta: centavos(c.venta), cobrado: centavos(c.cobrado), debe: Math.max(0, centavos(c.venta - c.cobrado)) }))
    .map(c => (c.debe < 0.5 ? { ...c, debe: 0 } : c))
    .sort((a, b) => b.debe - a.debe || a.nombre.localeCompare(b.nombre, 'es'))
  return {
    venta: sumar(pedidos, p => p.precio_venta), costo: sumar(pedidos, p => p.costo_mxn), utilidad: sumar(pedidos, p => p.utilidad),
    cobrado: sumar(abonos, p => p.monto), anticipos: sumar(abonos.filter(p => clase(p) === 'anticipos'), p => p.monto),
    pedidos: pedidos.length, clientes: lista,
    deben: lista.filter(c => c.debe).length, debe: sumar(lista, c => c.debe),
  }
}
