// Pantalla del cliente (tablet en el mostrador, mirando al cliente).
//
// El punto de venta arma un "estado" con lo que el cliente está viendo cobrar
// y lo manda por Supabase Realtime (broadcast) a la tablet. No pasa por
// nuestro servidor ni por Vercel: el canal se llama con un código al azar que
// la tablet inventa y muestra; el cajero lo escribe una vez en su punto de
// venta y queda vinculado en esa computadora.
//
// La cuenta es la misma que la del punto de venta (lib/pos/cuentaEntrega.js y
// calcularTotalesCarrito); el total que se manda es `totalGeneral` tal cual,
// para que lo que ve el cliente nunca difiera de lo que cobra el cajero.

import { calcularCuentaEntrega, indicePrimerBloqueCobrable } from '../pos/cuentaEntrega'
import { calcularTotalesCarrito } from '../pos/tiendaUtils'

export const CLAVE_CODIGO_CAJERO = 'pantallaClienteCodigo'
export const CLAVE_CODIGO_TABLET = 'pantallaClienteMiCodigo'

// Sin letras que se confundan (0/O, 1/I/L).
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function nuevoCodigo(largo = 6) {
  const arr = new Uint32Array(largo)
  crypto.getRandomValues(arr)
  return Array.from(arr, (n) => LETRAS[n % LETRAS.length]).join('')
}

export function limpiarCodigo(texto) {
  return String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
}

export const nombreCanal = (codigo) => `pantalla-cliente-${codigo}`

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const primerNombre = (nombre) => String(nombre || '').trim().split(/\s+/)[0] || ''

function lineasCarrito(carrito, descuento) {
  const t = calcularTotalesCarrito(carrito || [], descuento || { tipo: null, valor: 0 })
  const lineas = t.lineas.map((l) => ({
    nombre: l.linea.nombre,
    cantidad: Number(l.linea.cantidad) || 1,
    importe: r2(l.subtotal),
    foto: l.linea.imagenUrl || null,
  }))
  return { lineas, descuento: r2(t.descuentoVentaMonto), total: r2(t.total) }
}

// Devuelve null cuando no hay nada que enseñar (la tablet se va a reposo).
export function armarEstadoPantalla(s) {
  const e = armarVenta(s)
  if (e) return e
  // Recién cobrado y ya sin venta en pantalla: "¡Gracias!" (la tablet lo
  // enseña unos segundos y regresa sola a reposo).
  return s?.gracias ? { gracias: true } : null
}

function armarVenta(s) {
  const {
    modo, clienteSeleccionado, clienteTienda,
    bloquesEntregas = [], productosSeleccionados = {}, listaAnticipos = [],
    pedidosMercaditoCliente = [], mercaditoSeleccionado = {},
    carritoEncargoTienda = [], carritoVentaTienda = [], descuentoVentaTienda,
    totalGeneral = 0, cobrando = false, recibido = 0,
  } = s || {}

  if (modo !== 'modo1' && modo !== 'modo2') return null

  const articulos = []
  const ajustes = [] // { texto, monto } — negativo resta, positivo suma
  let cliente = ''

  if (modo === 'modo1') {
    if (!clienteSeleccionado) return null
    cliente = primerNombre(clienteSeleccionado.nombre)

    const iPrimero = indicePrimerBloqueCobrable(bloquesEntregas)
    let abonos = 0
    let saldoAnterior = 0
    bloquesEntregas.forEach((b, idx) => {
      let ahora = 0
      for (const p of b.pedidos || []) {
        if (!productosSeleccionados[p.id]) continue
        const precio = Number(p.precio_venta) || 0
        ahora += precio
        articulos.push({ nombre: p.descripcion || 'Artículo', cantidad: 1, importe: r2(precio), foto: p.imagen_url_firmada || null })
      }
      const generales = (!b.bloqueada && idx === iPrimero)
        ? listaAnticipos.filter((a) => !a.entrega_id).reduce((acc, a) => acc + Number(a.monto), 0)
        : 0
      const cuenta = calcularCuentaEntrega({ entrega: b.entrega, subtotalArticulos: ahora, generales })
      if (ahora > 0 || cuenta.descuentoAhora > 0) {
        if (cuenta.neto > ahora) saldoAnterior += cuenta.neto - ahora
        else abonos += ahora - cuenta.neto
      }
    })

    for (const pm of pedidosMercaditoCliente) {
      if (!mercaditoSeleccionado[pm.id]) continue
      for (const it of pm.items || []) {
        const cant = Number(it.cantidad) || 1
        articulos.push({ nombre: it.nombre || 'Artículo', cantidad: cant, importe: r2((Number(it.precio_unitario) || 0) * cant), foto: it.imagen_url || null })
      }
      abonos += Math.max(0, (Number(pm.total) || 0) - (Number(pm.saldo) || 0))
    }

    const tienda = lineasCarrito(carritoEncargoTienda, null)
    articulos.push(...tienda.lineas)

    if (saldoAnterior > 0.009) ajustes.push({ texto: 'Pendiente de entregas anteriores', monto: r2(saldoAnterior) })
    if (abonos > 0.009) ajustes.push({ texto: 'Ya pagado (anticipos y abonos)', monto: -r2(abonos) })
  } else {
    cliente = primerNombre(clienteTienda?.nombre)
    const tienda = lineasCarrito(carritoVentaTienda, descuentoVentaTienda)
    articulos.push(...tienda.lineas)
    if (tienda.descuento > 0.009) ajustes.push({ texto: 'Descuento', monto: -tienda.descuento })
  }

  if (articulos.length === 0 && !(totalGeneral > 0)) return null

  const total = r2(totalGeneral)
  const subtotal = r2(articulos.reduce((s2, a) => s2 + a.importe, 0))
  const rec = r2(recibido)
  return {
    cliente,
    articulos: articulos.slice(0, 60),
    cuantos: articulos.reduce((n, a) => n + a.cantidad, 0),
    subtotal,
    ajustes,
    total,
    cobrando: !!cobrando,
    recibido: cobrando && rec > 0 ? rec : 0,
    cambio: cobrando && rec >= total && total > 0 ? r2(rec - total) : 0,
  }
}
