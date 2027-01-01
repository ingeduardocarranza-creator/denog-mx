// Cuentas de "Editar pedido", sin pantalla.
//
// En la tabla `pedidos`, precio_venta, precio_usd, costo_mxn y utilidad son
// SIEMPRE el total del renglón (ya por `cantidad`). Aquí se escriben POR PIEZA
// y se multiplican al final: antes se cambiaba la cantidad y los totales se
// quedaban como estaban, así que 2 piezas seguían valiendo lo de una.
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null }
const centavos = n => Math.round(n * 100) / 100
const nulo = v => (v === '' || v === undefined ? null : v)
const igual = (a, b) => { const x = nulo(a), y = nulo(b); return x === y || (x != null && y != null && String(x) === String(y)) }

const TEXTOS = ['cliente_id', 'entrega_id', 'descripcion', 'lugar_compra', 'fecha_compra', 'notas', 'estado', 'vendedor_id', 'categoria', 'tipo_cambio', 'impuesto_pct']
const DEVOLUCION = ['devuelto', 'devuelto_motivo', 'reembolso_usd', 'reembolso_en']

const inicialDevolucion = p => ({ devuelto: !!p.devuelto, devuelto_motivo: p.devuelto_motivo || '', reembolso_usd: p.reembolso_usd ?? '', reembolso_en: p.reembolso_en ? String(p.reembolso_en).slice(0, 10) : '' })

// `venta` y `usd` van por pieza y vacíos significan "no lo he tocado" cuando
// son undefined: así un total que no se divide exacto no pierde centavos.
export const inicial = p => ({
  ...Object.fromEntries(TEXTOS.map(k => [k, p[k] ?? ''])),
  ...inicialDevolucion(p),
  cantidad: String(p.cantidad || 1),
  apartado_fragil: !!p.apartado_fragil,
  venta: undefined,
  usd: undefined,
})

export function cuentas(p, f) {
  const antes = Math.max(1, p.cantidad || 1)
  const cantidad = Number(f.cantidad)
  const valida = Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= 999
  const n = valida ? cantidad : antes
  const unidad = t => (t == null ? null : Number(t) / antes)
  const ventaU = f.venta === undefined ? unidad(p.precio_venta) : num(f.venta)
  const usdU = f.usd === undefined ? unidad(p.precio_usd) : num(f.usd)
  const tc = num(f.tipo_cambio), imp = num(f.impuesto_pct) || 0
  const recotiza = f.usd !== undefined || !igual(num(f.tipo_cambio), num(p.tipo_cambio)) || !igual(num(f.impuesto_pct), num(p.impuesto_pct))
  // Si no se tocó la cotización, el costo es el que ya se había guardado.
  let costoU = unidad(p.costo_mxn)
  if (recotiza) {
    if (usdU > 0 && tc > 0) costoU = usdU * (1 + imp / 100) * tc
    else if (f.usd !== undefined && !(usdU > 0)) costoU = null // se borró el precio en dólares
  }
  const venta = ventaU == null ? null : centavos(ventaU * n)
  const usd = usdU == null ? null : centavos(usdU * n)
  const costo = costoU == null ? null : centavos(costoU * n)
  return { antes, n, valida, ventaU, usdU, costoU, venta, usd, costo, utilidad: venta != null && costo != null ? centavos(venta - costo) : null }
}

// Solo lo que cambió. Mandar el renglón completo regresaba lo que otra
// pantalla hubiera cambiado mientras ésta estaba abierta.
export function cambiosDe(p, f) {
  const c = cuentas(p, f), de = {}
  for (const k of TEXTOS) if (!igual(f[k], p[k])) de[k] = nulo(f[k])
  if (f.apartado_fragil !== !!p.apartado_fragil) de.apartado_fragil = f.apartado_fragil
  const d = inicialDevolucion(p)
  if (DEVOLUCION.some(k => !igual(f[k], d[k]))) for (const k of DEVOLUCION) de[k] = nulo(f[k])
  const otraCantidad = c.n !== c.antes
  if (otraCantidad) de.cantidad = c.n
  const cotiza = otraCantidad || f.usd !== undefined || 'tipo_cambio' in de || 'impuesto_pct' in de
  if (otraCantidad || f.venta !== undefined) de.precio_venta = c.venta
  if (otraCantidad || f.usd !== undefined) de.precio_usd = c.usd
  if (cotiza) de.costo_mxn = c.costo
  if (cotiza || f.venta !== undefined) de.utilidad = c.utilidad
  for (const k of ['precio_venta', 'precio_usd', 'costo_mxn', 'utilidad']) if (k in de && p[k] != null && de[k] != null && Number(p[k]) === de[k]) delete de[k]
  return de
}

// Lo que se vio al abrir: si en la base ya es otra cosa, el servidor avisa en
// lugar de encimar las cuentas de dos personas.
export const visto = p => Object.fromEntries(['cantidad', 'precio_venta', 'precio_usd', 'costo_mxn'].map(k => [k, p[k] ?? null]))
