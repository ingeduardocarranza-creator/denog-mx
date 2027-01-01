// Arma el reporte de un periodo con lo que ya se leyó de la base. No consulta
// nada: así se puede probar con datos inventados.
import { armarMes } from '@/lib/caja/lectura'
import { categoria, centavos, clase, horaTienda, negocio, sumar } from './dinero'

const JUNTOS = 5 * 60 * 1000
const ms = f => Date.parse(`${String(f).slice(0, 19).replace(' ', 'T')}Z`)
const cerca = (a, b) => Math.abs(ms(a) - ms(b)) <= JUNTOS
const dia = f => String(f).slice(0, 10)
const porLlave = (l, f) => l.reduce((m, x) => { const k = f(x); if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); return m }, new Map())
// Un domicilio se cobra por monto, pero no es mercancía sin identificar.
const esServicio = n => /domicilio|env[ií]o/i.test(n || '')

// Una persona que recoge y de paso compra algo deja varios renglones en `pagos`
// en el mismo momento. Aquí vuelven a ser una sola visita.
function armarVisitas(pagos, ventas, recogidas, nombre) {
  const deTienda = porLlave(ventas, v => v.pago_id)
  const visitas = []
  const ultima = new Map()
  const nueva = (cliente_id, f, extra) => {
    const v = {
      id: `${cliente_id || 'x'}-${f}-${visitas.length}`, cliente_id, nombre: nombre[cliente_id] || 'Cliente sin cuenta', desde: f, hasta: f,
      total: 0, metodos: {}, entregas: 0, anticipos: 0, envios: 0, tienda: 0, otros: 0, entregaIds: [], articulos: [], recogio: [], ...extra,
    }
    visitas.push(v)
    return v
  }
  for (const p of [...pagos].sort((a, b) => a.creado_en.localeCompare(b.creado_en))) {
    const quien = p.cliente_id || 'suelto'
    let v = ultima.get(quien)
    if (!v || !cerca(p.creado_en, v.hasta)) ultima.set(quien, v = nueva(p.cliente_id, p.creado_en))
    const monto = Number(p.monto) || 0, m = p.metodo || 'Otro', c = clase(p)
    v.hasta = p.creado_en
    v.total = centavos(v.total + monto)
    v.metodos[m] = centavos((v.metodos[m] || 0) + monto)
    v[c] = centavos(v[c] + monto)
    if (p.entrega_id && !v.entregaIds.includes(p.entrega_id)) v.entregaIds.push(p.entrega_id)
    for (const x of deTienda.get(p.id) || []) v.articulos.push({ nombre: x.nombre, piezas: x.piezas, importe: x.importe })
  }

  // Qué se llevó cada quien. Quien ya tenía todo pagado no deja ningún pago al
  // recoger: su visita sale aparte, para que quede constancia de la mercancía.
  const porCliente = porLlave(visitas, v => v.cliente_id)
  const sinCobro = new Map()
  for (const r of [...recogidas].sort((a, b) => a.entregado_en.localeCompare(b.entregado_en))) {
    const suyas = porCliente.get(r.cliente_id) || []
    let v = suyas.filter(x => cerca(r.entregado_en, x.desde) || cerca(r.entregado_en, x.hasta)
      || (x.entregas > 0 && dia(x.desde) === dia(r.entregado_en) && x.entregaIds.includes(r.entrega_id)))
      .sort((a, b) => Math.abs(ms(a.desde) - ms(r.entregado_en)) - Math.abs(ms(b.desde) - ms(r.entregado_en)))[0]
    if (!v) {
      v = sinCobro.get(r.cliente_id)
      if (!v || !cerca(r.entregado_en, v.hasta)) sinCobro.set(r.cliente_id, v = nueva(r.cliente_id, r.entregado_en, { sinCobro: true }))
      v.hasta = r.entregado_en
    }
    // precio_venta ya es el total del renglón, no por pieza.
    v.recogio.push({ nombre: r.descripcion, piezas: Number(r.cantidad) || 1, importe: centavos(r.precio_venta) })
  }
  return visitas.sort((a, b) => b.desde.localeCompare(a.desde))
}

// Cada corte contra los cobros en efectivo de su turno. Solo efectivo: es lo
// único que se cuenta en la caja. Las transferencias incluyen anticipos que
// entran desde otras pantallas, y compararlas marcaba cortes buenos como malos.
function revisarCortes(cortes, pagos, desdeCuando, nombre) {
  return cortes.filter(c => c.tipo === 'corte').map(c => {
    const base = { id: c.id, creado_en: c.creado_en, quien: nombre[c.colaborador_id] || 'Sin responsable', sinVerificar: c.totales_verificados === false }
    if (!c.desde || c.desde < desdeCuando) return { ...base, comparable: false }
    const fin = c.hasta || c.creado_en
    const hay = sumar(pagos.filter(p => String(p.metodo).toLowerCase() === 'efectivo' && p.creado_en >= c.desde && p.creado_en <= fin), p => p.monto)
    const anoto = centavos(c.total_efectivo)
    return { ...base, comparable: true, anoto, hay, diferencia: centavos(anoto - hay) }
  })
}

export function armarGeneral({ desde, hasta, pagos, pagosAntes, ventas: crudas, cortes, retiros, cancelados, recogidas, clientes, caja }) {
  const nombre = Object.fromEntries(clientes.map(c => [c.id, c.nombre]))
  const dentro = pagos.filter(p => dia(p.creado_en) >= desde && dia(p.creado_en) <= hasta)
  const metodoDe = Object.fromEntries(pagos.map(p => [p.id, p.metodo]))

  const ingresos = { entregas: 0, anticipos: 0, envios: 0, tienda: 0, otros: 0 }
  const porMetodo = {}
  for (const p of dentro) {
    ingresos[clase(p)] = centavos(ingresos[clase(p)] + Number(p.monto || 0))
    const m = p.metodo || 'Otro'
    porMetodo[m] = centavos((porMetodo[m] || 0) + Number(p.monto || 0))
  }
  const dias = {}
  for (const p of pagos) {
    const d = dias[dia(p.creado_en)] ||= { pedidos: 0, tienda: 0, otros: 0 }
    d[negocio(clase(p))] = centavos(d[negocio(clase(p))] + Number(p.monto || 0))
  }

  const ventas = crudas.map(v => {
    const importe = centavos(v.precio_unitario * v.cantidad)
    const metodos = [...new Set([metodoDe[v.pago_id], metodoDe[v.pago_id_2]].filter(Boolean))]
    const d = Number(v.descuento_valor) || 0
    return {
      id: v.id, ticket: v.pago_id || v.id, pago_id: v.pago_id, fecha: horaTienda(v.creado_en), nombre: v.nombre_producto || 'Sin nombre', categoria: categoria(v.categoria),
      piezas: Number(v.cantidad) || 0, importe, ganancia: v.costo_unitario == null ? null : centavos(importe - v.costo_unitario * v.cantidad),
      manual: !!v.origen && v.origen !== 'catalogo' && !esServicio(v.nombre_producto),
      quien: nombre[v.vendedor_id] || 'Sin nombre', metodo: metodos.join(' y '),
      descuento: !v.descuento_tipo ? 0 : v.descuento_tipo === 'amount' ? d : d < 100 ? centavos(importe * d / (100 - d)) : 0,
      stock: v.productos_tienda?.stock ?? null,
    }
  }).sort((a, b) => b.fecha.localeCompare(a.fecha))
  // Cobros de tienda que no traen artículos: anticipos de apartados, sobre todo.
  const ligados = new Set(crudas.flatMap(v => [v.pago_id, v.pago_id_2]))

  const mes = armarMes(caja, caja.ini)
  const revisados = revisarCortes(cortes, caja.pagos, caja.antes?.creado_en || caja.ini, nombre)
  return {
    total: sumar(dentro, p => p.monto), antes: pagosAntes && sumar(pagosAntes, p => p.monto),
    ingresos, porMetodo, dias, ventas,
    tiendaSinArticulos: sumar(dentro.filter(p => clase(p) === 'tienda' && !ligados.has(p.id)), p => p.monto),
    visitas: armarVisitas(dentro, ventas, recogidas, nombre),
    caja: { renglones: mes.renglones, sinExplicar: mes.sinExplicar },
    cortes: revisados,
    retiros: retiros.map(r => ({ id: r.id, monto: Number(r.monto), motivo: r.motivo, fecha: r.creado_en, quien: nombre[r.admin_id] || '' })).reverse(),
    cancelados: cancelados.map(c => ({ id: c.id, monto: Number(c.monto), motivo: c.cancelado_motivo, fecha: horaTienda(c.cancelado_en), quien: nombre[c.cancelado_por] || '', cliente: nombre[c.cliente_id] || '' })).reverse(),
  }
}
