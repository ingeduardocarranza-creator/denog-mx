// Cuentas de Empacado, sin pantalla: quién lleva qué, en qué va cada cliente y
// cómo se reparte la lista entre equipos.
import { normalizar, ordenarPorZona } from '../zonas'

export const BOLSAS = [['chico', 'Chica', 'Blanca o cartón', 26], ['mediano', 'Mediana', 'Blanca', 33], ['grande', 'Grande', 'TJ Maxx', 42]]
export const piezasDe = it => it.cantidad || 1
export const sumar = l => l.reduce((s, it) => s + piezasDe(it), 0)
export const hechoEstado = it => it.estado === 'empacado' || it.estado === 'Entregado'
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
// En el servidor cada aparato se guarda como "Nombre · 1e" (equipo 1, empaca).
export const quien = e => String(e?.nombre || '').replace(/ · \d[er]$/, '')

// Un cliente está:
//  pendiente  le falta algo por empacar (también lo frágil, que va aparte)
//  empacado   todo lo que llegó ya está; lo que quedó en Pendientes no lo detiene
//  entregado  ya se llevó todo lo que llegó
//  nada       no hay qué empacar: no llegó o está pendiente
// Lo entregado NO se quita de la lista, para poder consultar sus pendientes.
export function agruparClientes(pedidos) {
  const por = new Map()
  for (const p of pedidos) {
    if (['Cancelado', 'descartado'].includes(p.estado) || !p.cliente_id) continue
    if (!por.has(p.cliente_id)) por.set(p.cliente_id, { cliente_id: p.cliente_id, nombre: p.clientes?.nombre || 'Sin nombre', telefono: p.clientes?.telefono || '', todos: [] })
    por.get(p.cliente_id).todos.push(p)
  }
  return [...por.values()].map(c => {
    const noLlegoItems = c.todos.filter(it => it.estado === 'no_llego')
    const pendienteItems = c.todos.filter(it => it.estado === 'pendiente')
    const van = c.todos.filter(it => it.estado !== 'no_llego' && it.estado !== 'pendiente')
    const items = ordenarPorZona(van.filter(it => !it.apartado_fragil))
    const fragilItems = van.filter(it => it.apartado_fragil)
    const status = !van.length ? 'nada' : van.every(it => it.estado === 'Entregado') ? 'entregado' : van.every(hechoEstado) ? 'empacado' : 'pendiente'
    return { ...c, items, fragilItems, van: [...items, ...fragilItems], noLlegoItems, pendienteItems, status, tipoEmpaque: items.find(it => it.tipo_empaque)?.tipo_empaque || null }
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

// La lista se parte en pedazos iguales, en orden: el equipo k de n.
export const tramoDe = (k, n, total) => ({ desde: Math.floor((k - 1) * total / n) + 1, hasta: Math.floor(k * total / n) })

// Un artículo ya empacado cuenta completo.
export const contadasDe = (it, conteo) => (hechoEstado(it) ? piezasDe(it) : Math.min(piezasDe(it), conteo[it.id] || 0))

// El que sigue por empacar: primero hacia adelante y, si ya no hay, los que se
// quedaron atrás. `sirve` descarta los de otro tramo y los que otro trae.
export function siguienteIndice(clientes, desde, sirve) {
  for (let k = 1; k < clientes.length; k++) {
    const i = (desde + k) % clientes.length
    if (clientes[i].status === 'pendiente' && sirve(clientes[i])) return i
  }
  return -1
}

// Busca clientes (nombre o teléfono) y artículos, sin importar los acentos.
export function buscar(clientes, texto) {
  const q = normalizar(texto).trim()
  if (q.length < 2) return null
  const palabras = q.split(/\s+/)
  const tiene = t => { const n = normalizar(t); return palabras.every(w => n.includes(w)) }
  const numeros = q.replace(/\D/g, '')
  return {
    clientes: clientes.filter(c => tiene(c.nombre) || (numeros.length > 1 && c.telefono.replace(/\D/g, '').includes(numeros))).slice(0, 12),
    articulos: clientes.flatMap(c => c.todos.filter(it => tiene(`${it.descripcion || ''} ${it.notas || ''}`)).map(it => ({ it, cliente: c }))).slice(0, 20),
  }
}
