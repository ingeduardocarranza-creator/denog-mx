// Imagen del aviso "tu domicilio quedó agendado" (WhatsApp).
//
// Lalo pidió (21 dic 2026) que en vez de puro texto el cliente reciba una
// imagen con Chapo y los colores de Denog: a qué dirección, qué día y en qué
// horario, sus artículos con precio, el envío y el total. El texto del
// mensaje queda corto ("Hola, tu domicilio quedó agendado").
//
// Mismo patrón que lib/estadosCuenta/dibujar.js: quien llama pasa el
// "entorno" (crear canvas, fuente, imágenes ya cargadas). Colores en hex a
// propósito: en canvas var(--token) no existe.

export const COLORES_AGENDADO = {
  rosa:      '#ea6592',   // el rosa del "¡Estamos cerca!"
  marino:    '#2b4a8b',   // el azul de "Happy Shopping!"
  marinoOsc: '#1d3566',
  azul:      '#8aacdd',   // azul del logo
  cielo:     '#dcf0fa',
  cieloSuave:'#eef8fd',
  fondo:     '#f4fbff',
  blanco:    '#ffffff',
  tinta:     '#16283b',
  texto:     '#2a415a',
  suave:     '#5b7591',
  linea:     '#dcebf5',
  verde:     '#2c7a5d',
}

const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// "2026-12-21" -> "Lunes 21 de diciembre"
export function diaConNombre(fecha) {
  if (!fecha) return ''
  const d = new Date(String(fecha).slice(0, 10) + 'T12:00:00')
  if (isNaN(d.getTime())) return ''
  const dia = DIAS[d.getDay()]
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d.getDate()} de ${MESES[d.getMonth()]}`
}

// "10:00am - 1:30pm" -> "10:00 am a 1:30 pm"
export function horarioLegible(horario) {
  if (!horario) return ''
  return String(horario)
    .replace(/\s*[-–—]\s*/, ' a ')
    .replace(/(\d)\s*([ap])\.?m\.?/gi, (_, n, ap) => `${n} ${ap.toLowerCase()}m`)
}

function redondeado(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// Parte un texto en renglones que quepan en `ancho`; si pasa de `maxLineas`
// el último termina en "…".
function partir(ctx, texto, ancho, maxLineas) {
  const palabras = String(texto || '').split(/\s+/).filter(Boolean)
  const lineas = []
  let actual = ''
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p
    if (ctx.measureText(prueba).width <= ancho || !actual) actual = prueba
    else { lineas.push(actual); actual = p }
  }
  if (actual) lineas.push(actual)
  if (lineas.length <= maxLineas) return lineas
  const cortadas = lineas.slice(0, maxLineas)
  let ultima = cortadas[maxLineas - 1]
  while (ultima.length > 1 && ctx.measureText(ultima + '…').width > ancho) ultima = ultima.slice(0, -1)
  cortadas[maxLineas - 1] = ultima.trimEnd() + '…'
  return cortadas
}

// "2026-12-05" -> "5 de diciembre"
function fechaCorta(fecha) {
  if (!fecha) return ''
  const d = new Date(String(fecha).slice(0, 10) + 'T12:00:00')
  if (isNaN(d.getTime())) return ''
  return `${d.getDate()} de ${MESES[d.getMonth()]}`
}

// datos: { nombre, direccion, colonia, fecha, horario, horaExacta,
//          entregas: [{ fecha, subtotal, articulos: [{ cantidad, precio }] }],
//          subtotal, anticipos, envio, total }
//   (también acepta `articulos` sueltos, sin agrupar)
// entorno: { crearCanvas, fuente, banner, logo }
//   banner: imagen de Chapo en la moto (public/assets/aviso1-cerca-moto.jpg)
//   logo:   wordmark de Denog (public/assets/wordmark-v2.png), opcional
export function dibujarDomicilioAgendado(datos, entorno) {
  const C = COLORES_AGENDADO
  const F = entorno.fuente
  const W = 1080
  const M = 48                      // margen exterior
  const IN = 40                     // margen dentro de las tarjetas
  const anchoTarjeta = W - M * 2

  const entregas = (datos.entregas && datos.entregas.length)
    ? datos.entregas
    : [{ fecha: null, articulos: datos.articulos || [] }]

  // Lalo (21 dic): sin lista de artículos, se hace muy larga. Lo que importa
  // es que el cliente sepa QUÉ entrega(s) le llevan y cuánto es cada una.
  const prueba = entorno.crearCanvas(10, 10).getContext('2d')
  const bloques = entregas.map(e => {
    const arts = e.articulos || []
    return {
      fecha: e.fecha,
      cuantos: arts.reduce((s, a) => s + Number(a.cantidad || 1), 0),
      subtotal: e.subtotal != null ? Number(e.subtotal) : arts.reduce((s, a) => s + Number(a.precio || 0), 0),
    }
  })
  const ALTO_RENGLON_ENTREGA = 104

  const altoBanner = 565
  const direccion = [datos.direccion, datos.colonia].filter(Boolean).join(', ')
  prueba.font = `600 36px ${F}`
  const lineasDir = partir(prueba, direccion || 'Dirección por confirmar', anchoTarjeta - IN * 2 - 70, 3)

  const altoDatos = 70 + 74 + lineasDir.length * 46 + 34 + 54 + 46 + 34 + 54 + 46 + 36
  const altoLista = 70 + 24 + bloques.length * ALTO_RENGLON_ENTREGA + 16
  const renglonesTotales = 2 + (datos.anticipos > 0 ? 1 : 0)
  const altoTotales = 30 + renglonesTotales * 54 + 20 + 120 + 30
  const altoPie = 170

  const H = altoBanner + 40 + altoDatos + 32 + altoLista + 32 + altoTotales + altoPie

  const canvas = entorno.crearCanvas(W, H)
  const ctx = canvas.getContext('2d')
  ctx.textBaseline = 'alphabetic'

  // ── Fondo ────────────────────────────────────────────────────────────
  ctx.fillStyle = C.fondo
  ctx.fillRect(0, 0, W, H)

  // ── Encabezado: Chapo en la moto + título ────────────────────────────
  if (entorno.banner) {
    const b = entorno.banner
    // A todo lo ancho. Chapo en la moto queda a la derecha; el texto que
    // trae la foto ("¡Estamos cerca!") queda tapado por la tarjeta blanca.
    ctx.drawImage(b, 0, 0, W, b.height * (W / b.width))
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, altoBanner)
    g.addColorStop(0, '#c9e7f1'); g.addColorStop(1, '#ebf6f8')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, altoBanner)
  }
  // Tarjeta del título sobre el cielo (tapa el texto que trae la foto).
  ctx.save()
  ctx.shadowColor = 'rgba(22,40,59,0.12)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6
  redondeado(ctx, 36, 84, 540, 440, 36)
  ctx.fillStyle = C.blanco
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = C.marino
  ctx.font = `600 32px ${F}`
  const saludo = `Hola, ${tituloNombre(datos.nombre)}`
  ctx.fillText(recortar(ctx, saludo, 470), M + 40, 168)

  ctx.fillStyle = C.rosa
  ctx.font = `700 64px ${F}`
  ctx.fillText('¡Tu domicilio', M + 40, 256)
  ctx.fillText('quedó', M + 40, 328)
  ctx.fillText('agendado!', M + 40, 400)

  redondeado(ctx, M + 40, 436, 300, 48, 24)
  ctx.fillStyle = C.marino
  ctx.fill()
  ctx.fillStyle = C.blanco
  ctx.font = `600 24px ${F}`
  ctx.fillText('Denog USA Compras', M + 64, 469)

  let y = altoBanner + 40

  // ── Tarjeta: dirección, día, horario ─────────────────────────────────
  tarjeta(ctx, M, y, anchoTarjeta, altoDatos, C)
  let yy = y + 70
  ctx.fillStyle = C.marino
  ctx.font = `700 30px ${F}`
  ctx.fillText('Tu entrega', M + IN, yy)
  yy += 74

  const campo = (icono, etiqueta, lineas) => {
    ctx.fillStyle = C.suave
    ctx.font = `500 24px ${F}`
    ctx.fillText(etiqueta.toUpperCase(), M + IN + 70, yy - 14)
    circuloIcono(ctx, M + IN + 24, yy + 8, icono, C, F)
    ctx.fillStyle = C.tinta
    ctx.font = `600 36px ${F}`
    for (const l of lineas) { yy += 46; ctx.fillText(l, M + IN + 70, yy) }
    yy += 34 + 54
  }
  campo('📍', 'Dirección', lineasDir)
  campo('📅', 'Día', [diaConNombre(datos.fecha) || 'Por confirmar'])
  campo('🕒', 'Hora aproximada de llegada', [textoLlegada(datos)])

  y += altoDatos + 32

  // ── Tarjeta: artículos ───────────────────────────────────────────────
  tarjeta(ctx, M, y, anchoTarjeta, altoLista, C)
  yy = y + 70
  ctx.fillStyle = C.marino
  ctx.font = `700 30px ${F}`
  ctx.fillText(bloques.length === 1 ? 'Tu pedido' : `Tus pedidos (${bloques.length} entregas)`, M + IN, yy)
  yy += 24
  const derecha = (texto, x, yTexto, font, color) => {
    ctx.save(); ctx.textAlign = 'right'; ctx.font = font; ctx.fillStyle = color
    ctx.fillText(texto, x, yTexto); ctx.restore()
  }
  bloques.forEach((b, i) => {
    if (i > 0) {
      ctx.strokeStyle = C.linea; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(M + IN, yy); ctx.lineTo(W - M - IN, yy); ctx.stroke()
    }
    circuloIcono(ctx, M + IN + 24, yy + 52, '📦', C, F)
    ctx.fillStyle = C.tinta
    ctx.font = `600 34px ${F}`
    ctx.fillText(b.fecha ? `Entrega del ${fechaCorta(b.fecha)}` : 'Tus artículos', M + IN + 70, yy + 48)
    ctx.fillStyle = C.suave
    ctx.font = `500 26px ${F}`
    ctx.fillText(`${b.cuantos} artículo${b.cuantos === 1 ? '' : 's'}`, M + IN + 70, yy + 84)
    derecha(fmt(b.subtotal), W - M - IN, yy + 64, `700 34px ${F}`, C.tinta)
    yy += ALTO_RENGLON_ENTREGA
  })

  y += altoLista + 32

  // ── Totales ──────────────────────────────────────────────────────────
  tarjeta(ctx, M, y, anchoTarjeta, altoTotales, C)
  yy = y + 30
  const renglon = (etiqueta, monto, color) => {
    yy += 54
    ctx.fillStyle = C.texto
    ctx.font = `500 30px ${F}`
    ctx.fillText(etiqueta, M + IN, yy)
    ctx.save(); ctx.textAlign = 'right'
    ctx.fillStyle = color || C.tinta
    ctx.font = `600 32px ${F}`
    ctx.fillText(monto, W - M - IN, yy)
    ctx.restore()
  }
  renglon(bloques.length > 1 ? 'Total de tus entregas' : 'Mercancía', fmt(datos.subtotal))
  if (datos.anticipos > 0) renglon('Anticipo ya pagado', `−${fmt(datos.anticipos)}`, C.verde)
  renglon('Envío a domicilio', fmt(datos.envio))
  yy += 20
  redondeado(ctx, M + 20, yy, anchoTarjeta - 40, 120, 26)
  ctx.fillStyle = C.marino
  ctx.fill()
  ctx.fillStyle = C.blanco
  ctx.font = `600 32px ${F}`
  ctx.fillText('Total a pagar', M + IN + 10, yy + 74)
  ctx.save(); ctx.textAlign = 'right'
  ctx.font = `700 56px ${F}`
  ctx.fillText(fmt(datos.total), W - M - IN - 10, yy + 80)
  ctx.restore()

  y += altoTotales

  // ── Pie ──────────────────────────────────────────────────────────────
  const yPie = y + 40
  if (entorno.logo) {
    const l = entorno.logo
    const alto = 96
    const ancho = l.width * (alto / l.height)
    ctx.drawImage(l, M, yPie, ancho, alto)
  }
  ctx.save(); ctx.textAlign = 'right'
  ctx.fillStyle = C.marino
  ctx.font = `600 28px ${F}`
  ctx.fillText('¡Gracias por tu compra!', W - M, yPie + 42)
  ctx.fillStyle = C.suave
  ctx.font = `500 24px ${F}`
  ctx.fillText('Cualquier duda, escríbenos por aquí.', W - M, yPie + 82)
  ctx.restore()

  return canvas
}

// Lo que el cliente lee como hora de llegada: la hora exacta si la pidió
// (con su tolerancia), si no la ventana del día: "Entre 10:00 am y 1:30 pm".
export function textoLlegada({ horario, horaExacta }) {
  if (horaExacta) {
    const [h, m] = String(horaExacta).split(':').map(n => parseInt(n, 10))
    if (!isNaN(h)) {
      const ap = h >= 12 ? 'pm' : 'am'
      const h12 = h % 12 === 0 ? 12 : h % 12
      return `Cerca de las ${h12}:${String(m || 0).padStart(2, '0')} ${ap}`
    }
  }
  const v = horarioLegible(horario)
  return v ? `Entre ${v.replace(' a ', ' y ')}` : 'Por confirmar'
}

function tituloNombre(nombre) {
  const n = String(nombre || '').trim()
  if (!n) return ''
  // Los nombres vienen en MAYÚSCULAS desde el panel; en el saludo se ven
  // mejor como "Marla Castro".
  return n.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, s, l) => s + l.toUpperCase())
}

function recortar(ctx, texto, ancho) {
  let t = texto
  while (t.length > 1 && ctx.measureText(t).width > ancho) t = t.slice(0, -1)
  return t === texto ? t : t.trimEnd() + '…'
}

function tarjeta(ctx, x, y, w, h, C) {
  ctx.save()
  ctx.shadowColor = 'rgba(22,40,59,0.08)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 4
  redondeado(ctx, x, y, w, h, 32)
  ctx.fillStyle = C.blanco
  ctx.fill()
  ctx.restore()
  // filete rosa arriba, como acento de marca
  ctx.save()
  redondeado(ctx, x, y, w, h, 32)
  ctx.clip()
  ctx.fillStyle = C.rosa
  ctx.fillRect(x, y, w, 8)
  ctx.restore()
}

function circuloIcono(ctx, cx, cy, icono, C, F) {
  ctx.beginPath()
  ctx.arc(cx, cy, 26, 0, Math.PI * 2)
  ctx.fillStyle = C.cieloSuave
  ctx.fill()
  ctx.save()
  ctx.textAlign = 'center'
  ctx.font = `28px ${F}`
  ctx.fillText(icono, cx, cy + 10)
  ctx.restore()
}
