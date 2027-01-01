// Arma y descarga el Excel de lo que se está viendo. Clasifica cada pago igual
// que la pantalla, para que las sumas coincidan.
import { NOMBRE_CLASE, categoria, clase, cuenta, resumenEntrega, sumar } from './dinero'

const fecha = f => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '')
const hoja = (nombre, encabezado, filas) => ({ nombre, filas: [encabezado, ...filas] })
const quien = p => p.clientes?.nombre || (['tienda', 'otros'].includes(clase(p)) ? '(Tienda)' : '')
const hojaPagos = pagos => hoja('Pagos', ['Cliente', 'Fecha', 'Hora', 'Monto', 'Método', 'De qué fue', 'Entrega'],
  pagos.map(p => [quien(p), fecha(p.creado_en), p.creado_en.slice(11, 16), Number(p.monto) || 0, p.metodo || '', NOMBRE_CLASE[clase(p)], p.entrega_id || '']))

export function hojasPeriodo(g, pagos) {
  const de = k => sumar(pagos.filter(p => clase(p) === k), p => p.monto)
  const clientes = new Map()
  for (const v of g.visitas) {
    if (!(v.entregas > 0 || v.anticipos > 0 || v.envios > 0 || v.recogio.length)) continue
    const c = clientes.get(v.cliente_id) || { nombre: v.nombre, piezas: 0, metodos: new Set(), total: 0 }
    c.piezas += sumar(v.recogio, r => r.piezas)
    Object.keys(v.metodos).forEach(m => c.metodos.add(m))
    c.total += v.entregas + v.anticipos + v.envios
    clientes.set(v.cliente_id, c)
  }
  const metodos = [...new Set(pagos.map(p => p.metodo || 'Otro'))]
  return [
    hojaPagos(pagos),
    hoja('Ventas de tienda', ['Fecha', 'Hora', 'Artículo', 'Categoría', 'Piezas', 'Importe', 'Ganancia', 'Vendió', 'Método'],
      g.ventas.map(v => [fecha(v.fecha), v.fecha.slice(11, 16), v.nombre, v.categoria, v.piezas, v.importe, v.ganancia ?? '', v.quien, v.metodo])),
    hoja('Clientes de pedidos', ['Cliente', 'Artículos que recogió', 'Cómo pagó', 'Total pagado'],
      [...clientes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(c => [c.nombre, c.piezas, [...c.metodos].join(', '), Math.round(c.total * 100) / 100])),
    hoja('Totales', ['Concepto', 'Valor'], [
      ['Pedidos, al recoger', de('entregas')], ['Pedidos, anticipos', de('anticipos')], ['Pedidos, envíos', de('envios')], ['Tienda', de('tienda')],
      ...(de('otros') ? [['Sin clasificar', de('otros')]] : []), ['Total del periodo', sumar(pagos, p => p.monto)], [],
      ...metodos.map(m => [m, sumar(pagos.filter(p => (p.metodo || 'Otro') === m), p => p.monto)]),
    ]),
  ]
}

export function hojasEntrega({ pedidos, pagos }) {
  const r = resumenEntrega(pedidos, pagos)
  return [
    hoja('Pedidos', ['Cliente', 'Descripción', 'Categoría', 'Cantidad', 'Precio USD', 'Tipo de cambio', 'Impuesto %', 'Costo MXN', 'Precio venta', 'Ganancia', 'Estado', 'Fecha captura'],
      pedidos.filter(cuenta).map(p => [p.clientes?.nombre || '', p.descripcion || '', categoria(p.categoria), p.cantidad || 1, p.precio_usd ?? '', p.tc ?? '', p.impuesto ?? '',
        Number(p.costo_mxn) || 0, Number(p.precio_venta) || 0, Number(p.utilidad) || 0, p.estado || '', fecha(p.creado_en)])),
    hojaPagos(pagos),
    hoja('Clientes', ['Cliente', 'Compró', 'Pagó', 'Debe'], r.clientes.map(c => [c.nombre, c.venta, c.cobrado, c.debe])),
    hoja('Resumen', ['Concepto', 'Valor'], [
      ['Vendido', r.venta], ['Costo', r.costo], ['Ganancia', r.utilidad], ['Ganancia %', r.venta ? Math.round(r.utilidad / r.venta * 1000) / 10 : ''],
      ['Cobrado', r.cobrado], ['Anticipos', r.anticipos], ['Lo que deben', r.debe], ['Clientes que deben', r.deben],
    ]),
  ]
}

export async function descargar(hojas, nombre) {
  const { default: ExcelJS } = await import('exceljs')
  const libro = new ExcelJS.Workbook()
  for (const h of hojas) {
    const ws = libro.addWorksheet(h.nombre)
    ws.addRows(h.filas)
    ws.getRow(1).font = { bold: true }
    ws.views = [{ state: 'frozen', ySplit: 1 }]
    h.filas[0].forEach((t, i) => {
      ws.getColumn(i + 1).width = Math.min(44, Math.max(...h.filas.slice(0, 300).map(f => String(f[i] ?? '').length)) + 3)
    })
  }
  const url = URL.createObjectURL(new Blob([await libro.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombre}.xlsx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
