// Cuentas de los envíos foráneos. Funciones puras: las usan las rutas y la
// pantalla, para que todas digan lo mismo.
//
// Los clientes casi siempre pagan el envío junto con su mercancía, en la misma
// transferencia. Ese dinero queda como anticipo de una entrega y ahí aparece
// como pagado de más. Aquí se reconoce: lo que sobra en sus entregas cubre sus
// envíos, del más viejo al más nuevo, y cada peso se usa una sola vez.

export const PAQUETERIAS = ['PaqueteExpress', 'DHL', 'Estafeta', 'FedEx', 'Tufesa']
export const METODOS = ['Transferencia', 'Efectivo', 'Terminal']
export const ACTIVOS = ['borrador', 'aprobado', 'notificado']
export const SALIO = ['aprobado', 'notificado']
export const r2 = n => Math.round((Number(n) || 0) * 100) / 100

// "PAQUETE EXPRESS", "PAQUETEXPRESS" y "PaqueteExpress" son la misma.
export const clavePaqueteria = t => String(t || '').toLowerCase().replace(/[^a-z]/g, '').replace('paqueteexpress', 'paquetexpress')
export const nombrePaqueteria = t => PAQUETERIAS.find(p => clavePaqueteria(p) === clavePaqueteria(t)) || String(t || '').trim()

const NO_CUENTA = ['cancelado', 'no_llego', 'descartado']
const DIAS_ATRAS = 75, DIAS_DESPUES = 45
const dias = (a, b) => Math.round((Date.parse(`${String(a).slice(0, 10)}T12:00:00Z`) - Date.parse(`${String(b).slice(0, 10)}T12:00:00Z`)) / 864e5)

// Mercancía y abonos de un cliente, por entrega. Lo pausado ('pendiente') no se
// cobra todavía, pero su dinero tampoco está libre para pagar un envío.
export function porEntrega(pedidos, pagos) {
  const g = {}
  const de = id => (g[id] ||= { mercancia: 0, apartado: 0, pagado: 0 })
  for (const p of pedidos) {
    const e = String(p.estado || '').toLowerCase()
    if (!p.entrega_id || p.pendiente_aprobacion || NO_CUENTA.includes(e)) continue
    de(p.entrega_id)[e === 'pendiente' ? 'apartado' : 'mercancia'] += Number(p.precio_venta) || 0
  }
  for (const p of pagos) {
    if (!p.entrega_id || p.apartado_id || ['Envío', 'Envío Foráneo'].includes(p.tipo)) continue
    de(p.entrega_id).pagado += Number(p.monto) || 0
  }
  for (const x of Object.values(g)) {
    x.mercancia = r2(x.mercancia); x.pagado = r2(x.pagado)
    x.sobra = Math.max(0, r2(x.pagado - x.mercancia - x.apartado))
  }
  return g
}

// Anticipos sin entrega: también sirven para pagar un envío.
export const esGeneral = p => p.tipo === 'Anticipo' && !p.entrega_id && !p.apartado_id && !p.pedido_mercadito_id

// Reparte lo que sobra entre los envíos de UN cliente. Devuelve
//   envios: { [id]: { costo, pagado, falta, de: [{ entrega_id, monto }] } }
//   libre:  { [entrega_id | 'general']: lo que quedó sin usar }
// `entregas` = { [id]: { fecha_entrega, estado } }.
export function repartir({ envios, pedidos, pagos, entregas }) {
  const libre = { general: r2(pagos.filter(esGeneral).reduce((s, p) => s + (Number(p.monto) || 0), 0)) }
  for (const [id, x] of Object.entries(porEntrega(pedidos, pagos))) libre[id] = x.sobra
  const res = {}
  const cuando = e => String(e.aprobado_en || e.creado_en || '')
  for (const e of envios.filter(x => SALIO.includes(x.estado)).sort((a, b) => cuando(a).localeCompare(cuando(b)))) {
    const costo = r2(e.costo_envio)
    const ligado = r2(pagos.filter(p => p.envio_foraneo_id === e.id).reduce((s, p) => s + (Number(p.monto) || 0), 0))
    let falta = Math.max(0, r2(costo - ligado))
    const de = []
    for (const id of fuentes({ libre, entregas, suyas: e.entrega_ids || [], dia: cuando(e) })) {
      if (falta <= 0) break
      const monto = Math.min(libre[id], falta)
      if (monto <= 0) continue
      libre[id] = r2(libre[id] - monto); falta = r2(falta - monto)
      de.push({ entrega_id: id, monto })
    }
    res[e.id] = { costo, pagado: r2(costo - falta), falta, de }
  }
  return { envios: res, libre }
}

// De dónde puede salir el dinero de un envío y en qué orden: anticipos sin
// entrega, las entregas que van en la caja y las demás de esas fechas. Las muy
// viejas no: traen registros incompletos y su "sobrante" no es dinero libre.
export function fuentes({ libre, entregas, suyas, dia }) {
  const otras = Object.keys(libre).filter(id => {
    const e = entregas[id]
    if (id === 'general' || suyas.includes(id) || !e || e.estado !== 'en_tienda') return false
    const d = dias(dia, e.fecha_entrega)
    return d <= DIAS_ATRAS && d >= -DIAS_DESPUES
  }).sort((a, b) => String(entregas[b].fecha_entrega).localeCompare(String(entregas[a].fecha_entrega)))
  return ['general', ...suyas, ...otras].filter(id => libre[id] > 0)
}

// La cuenta que se ve al armar la caja. `van` = [{ mercancia, pagado }] de las
// entregas que se mandan; `otros` = lo que tiene libre fuera de ellas.
export function cuentaCaja({ van, otros = 0, costo = 0 }) {
  const mercancia = r2(van.reduce((s, e) => s + e.mercancia, 0))
  const debe = r2(van.reduce((s, e) => s + Math.max(0, e.mercancia - e.pagado), 0))
  const sobra = r2(van.reduce((s, e) => s + (e.sobra ?? Math.max(0, e.pagado - e.mercancia)), 0) + otros)
  const envio = Math.max(0, r2(costo))
  const falta = r2(debe + Math.max(0, envio - sobra)), favor = Math.max(0, r2(sobra - envio))
  return { mercancia, envio, pagado: r2(mercancia + envio - falta + (falta ? 0 : favor)), falta, favor: falta ? 0 : favor }
}
