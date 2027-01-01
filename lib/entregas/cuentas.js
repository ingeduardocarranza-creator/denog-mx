// Cuentas de la sección Entregas, sin pantalla.
import { normalizar } from '../zonas'

// Lo que no llegó, quedó pendiente o se canceló no se cobra: no suma en la
// venta de la entrega (igual que en Anticipos, Reportes y el punto de venta).
const FUERA = { no_llego: 'fuera', pendiente: 'fuera', Cancelado: 'cancelado', descartado: 'cancelado', Entregado: 'entregado' }
export const grupoDe = p => FUERA[p.estado] || 'falta'
export const FILTROS = [['todos', 'Todos'], ['falta', 'Por entregar'], ['entregado', 'Entregados'], ['fuera', 'Sin llegar o pendientes'], ['cancelado', 'Cancelados']]
export const sumaVenta = l => l.reduce((s, p) => s + (['falta', 'entregado'].includes(grupoDe(p)) ? Number(p.precio_venta) || 0 : 0), 0)
export const plural = (n, uno, varios) => `${n.toLocaleString('es-MX')} ${n === 1 ? uno : varios}`

export function resumen(pedidos) {
  const n = Object.fromEntries(FILTROS.map(([k]) => [k, 0]))
  n.todos = pedidos.length
  for (const p of pedidos) n[grupoDe(p)]++
  const vivos = n.falta + n.entregado
  return { ...n, vivos, clientes: new Set(pedidos.filter(p => grupoDe(p) !== 'cancelado').map(p => p.cliente_id)).size, venta: sumaVenta(pedidos), avance: vivos ? n.entregado / vivos * 100 : 0 }
}

// Artículos en grupos, por cliente o por el día en que se capturaron.
export function agrupar(pedidos, { por, filtro, texto }) {
  const palabras = normalizar(texto).trim().split(/\s+/).filter(Boolean)
  const grupos = new Map()
  for (const p of pedidos) {
    if (filtro !== 'todos' && grupoDe(p) !== filtro) continue
    if (palabras.length) {
      const t = normalizar(`${p.clientes?.nombre || ''} ${p.descripcion || ''} ${p.lugar_compra || ''} ${p.notas || ''}`)
      if (!palabras.every(w => t.includes(w))) continue
    }
    const clave = por === 'cliente' ? p.cliente_id || 'sin' : (p.creado_en || '').slice(0, 10) || 'sin'
    if (!grupos.has(clave)) grupos.set(clave, { clave, nombre: p.clientes?.nombre || 'Sin cliente', items: [] })
    grupos.get(clave).items.push(p)
  }
  const l = [...grupos.values()]
  return por === 'cliente' ? l.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) : l.sort((a, b) => b.clave.localeCompare(a.clave))
}
