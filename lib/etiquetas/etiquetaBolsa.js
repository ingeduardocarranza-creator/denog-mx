// Etiquetas para las bolsas de entrega (impresora térmica).
//
// Hardware de Denog: impresora JADENS JD-268BT (203 dpi, Bluetooth) con
// etiquetas Munbyn de 2.25 x 1.25 pulgadas (57 x 32 mm). Se imprime desde el
// iPhone con la app "Shipping Printer", que abre PDF.
//
// Cada etiqueta se dibuja en un <canvas> al doble de la resolución de la
// impresora (para que el texto salga suave), se reduce a exactamente los
// puntos de la impresora (456 × 256 = 57 × 32 mm a 203 dpi), se pasa a blanco
// y negro puro (la térmica no tiene grises) y se mete como imagen de 1 bit en
// un PDF de UNA página por etiqueta. Así la app imprime todas de un jalón,
// cada una del tamaño exacto del papel, sin escalar ni recortar.
//
// Sin dependencias: el PDF se arma a mano (es un formato de texto con unos
// cuantos objetos) y se comprime con CompressionStream, que ya traen Safari
// iOS 16.4+ y Chrome. Si no existe, va sin comprimir.

export const ETIQUETA_MM = { ancho: 57, alto: 32 }
const DPI_IMPRESORA = 203
// Tamaño final en puntos de la impresora: 1 pixel = 1 punto térmico.
export const SALIDA = {
  ancho: Math.round(ETIQUETA_MM.ancho * DPI_IMPRESORA / 25.4), // 456
  alto: Math.round(ETIQUETA_MM.alto * DPI_IMPRESORA / 25.4),   // 256
}
// Lienzo de trabajo al doble, para dibujar con más detalle antes de reducir.
const DPI = 2 * DPI_IMPRESORA
const MM = DPI / 25.4
const W = SALIDA.ancho * 2 // 912
const H = SALIDA.alto * 2  // 512

const FUENTE = "-apple-system, 'SF Pro Rounded', 'Helvetica Neue', Arial, sans-serif"
export const GRACIAS = '¡Gracias por tu Happy Shopping!'

let logoPromesa = null
function cargarLogo(src = '/assets/wordmark-v2.png') {
  if (!logoPromesa) {
    logoPromesa = new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        // El logo es azul sobre transparente: lo volvemos negro sólido.
        const c = document.createElement('canvas')
        c.width = img.naturalWidth; c.height = img.naturalHeight
        const x = c.getContext('2d')
        x.drawImage(img, 0, 0)
        x.globalCompositeOperation = 'source-in'
        x.fillStyle = '#000'
        x.fillRect(0, 0, c.width, c.height)
        resolve(c)
      }
      img.onerror = () => { logoPromesa = null; reject(new Error('No se pudo cargar el logo')) }
      img.src = src
    })
  }
  return logoPromesa
}

export function limpiarNombre(nombre) {
  return String(nombre || '').replace(/\s+/g, ' ').trim() || 'Sin nombre'
}

// Todas las formas de partir las palabras en k renglones (nombres cortos: pocas)
function cortes(palabras, k) {
  if (k === 1) return [[palabras.join(' ')]]
  const out = []
  for (let i = 1; i <= palabras.length - k + 1; i++) {
    for (const resto of cortes(palabras.slice(i), k - 1)) out.push([palabras.slice(0, i).join(' '), ...resto])
  }
  return out
}

// Acomoda el nombre en 1, 2 o 3 renglones con la letra más grande que quepa.
function acomodarNombre(ctx, nombre, anchoMax, altoMax) {
  const palabras = nombre.split(' ').slice(0, 8)
  const maxRenglones = Math.min(3, palabras.length)
  for (let size = Math.floor(altoMax * 0.6); size >= 34; size -= 2) {
    ctx.font = `900 ${size}px ${FUENTE}`
    const linea = size * 1.04
    for (let k = 1; k <= maxRenglones; k++) {
      if (linea * k > altoMax) break
      let mejor = null
      for (const lineas of cortes(palabras, k)) {
        const ancho = Math.max(...lineas.map(l => ctx.measureText(l).width))
        if (!mejor || ancho < mejor.ancho) mejor = { ancho, lineas }
      }
      if (mejor.ancho <= anchoMax) return { size, lineas: mejor.lineas, linea }
    }
  }
  // Nombre larguísimo: letra mínima, 3 renglones y lo que sobre se recorta con "…"
  const size = 34
  ctx.font = `900 ${size}px ${FUENTE}`
  const lineas = []
  let actual = ''
  for (const p of palabras) {
    const prueba = actual ? actual + ' ' + p : p
    if (ctx.measureText(prueba).width <= anchoMax || !actual) actual = prueba
    else { lineas.push(actual); actual = p }
  }
  if (actual) lineas.push(actual)
  const finales = lineas.slice(0, 3)
  finales.forEach((l, i) => {
    let t = l
    const cortar = i === 2 && lineas.length > 3
    while (t.length > 1 && ctx.measureText(t + (cortar ? '…' : '')).width > anchoMax) t = t.slice(0, -1)
    finales[i] = t + (cortar || t !== l ? '…' : '')
  })
  return { size, lineas: finales, linea: size * 1.04 }
}

function rectRedondo(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// Dibuja una etiqueta y devuelve el canvas de 456 × 256 (ya en blanco y
// negro puro, 1 pixel = 1 punto de la impresora).
export async function dibujarEtiqueta(nombre, { canvas } = {}) {
  const logo = await cargarLogo()
  const t = document.createElement('canvas')
  t.width = W; t.height = H
  const ctx = t.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)

  const m = Math.round(2.2 * MM) // margen: la térmica no imprime pegado al borde
  const banda = Math.round(7.4 * MM)
  const bandaY = H - m - banda

  // Logo a la izquierda
  const logoAlto = bandaY - m - Math.round(3.4 * MM)
  const logoAncho = Math.round(logoAlto * (logo.width / logo.height))
  ctx.drawImage(logo, m, m + Math.round((bandaY - m - logoAlto) / 2) - Math.round(0.8 * MM), logoAncho, logoAlto)

  // Nombre a la derecha del logo
  const nx = m + logoAncho + Math.round(2 * MM)
  const anchoNombre = W - m - nx
  const altoNombre = bandaY - m - Math.round(1.2 * MM)
  const nombreLimpio = limpiarNombre(nombre)
  const { size, lineas, linea } = acomodarNombre(ctx, nombreLimpio, anchoNombre, altoNombre)
  ctx.font = `900 ${size}px ${FUENTE}`
  ctx.fillStyle = '#000'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cx = nx + anchoNombre / 2
  const cy = m + (bandaY - Math.round(1.2 * MM) - m) / 2
  lineas.forEach((l, i) => ctx.fillText(l, cx, cy + (i - (lineas.length - 1) / 2) * linea))

  // Banda negra con el "gracias" en blanco
  ctx.fillStyle = '#000'
  rectRedondo(ctx, m, bandaY, W - 2 * m, banda, banda / 2)
  ctx.fill()
  let gs = Math.round(banda * 0.56)
  ctx.font = `800 ${gs}px ${FUENTE}`
  while (gs > 14 && ctx.measureText(GRACIAS + '  ♥').width > W - 2 * m - banda) {
    gs -= 1; ctx.font = `800 ${gs}px ${FUENTE}`
  }
  ctx.fillStyle = '#fff'
  ctx.fillText(GRACIAS + ' ♥', W / 2, bandaY + banda / 2 + 1)

  // Reducir al tamaño exacto de la impresora y pasar a blanco/negro puro
  const c = canvas || document.createElement('canvas')
  c.width = SALIDA.ancho; c.height = SALIDA.alto
  const out = c.getContext('2d', { willReadFrequently: true })
  out.imageSmoothingEnabled = true
  out.imageSmoothingQuality = 'high'
  out.drawImage(t, 0, 0, SALIDA.ancho, SALIDA.alto)
  const img = out.getImageData(0, 0, SALIDA.ancho, SALIDA.alto)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) < 150 ? 0 : 255
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255
  }
  out.putImageData(img, 0, 0)
  return c
}

// ── PDF ────────────────────────────────────────────────────────────────

function aBits(canvas) {
  const { ancho: w, alto: h } = SALIDA
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data
  const fila = Math.ceil(w / 8)
  const out = new Uint8Array(fila * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // DeviceGray de 1 bit: 1 = blanco, 0 = negro
      if (d[(y * w + x) * 4] > 127) out[y * fila + (x >> 3)] |= 0x80 >> (x & 7)
    }
  }
  return out
}

async function comprimir(bytes) {
  if (typeof CompressionStream === 'undefined') return null
  try {
    const cs = new CompressionStream('deflate') // zlib = lo que FlateDecode espera
    const stream = new Blob([bytes]).stream().pipeThrough(cs)
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch { return null }
}

export async function generarPdfEtiquetas(nombres, { onProgreso } = {}) {
  const enc = new TextEncoder()
  const partes = []
  let largo = 0
  const offsets = []
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); largo += b.length }
  const obj = (n, cuerpo) => { offsets[n] = largo; push(`${n} 0 obj\n`); cuerpo(); push('\nendobj\n') }

  // Shipping Printer convierte cada página del PDF en imagen a 2 pixeles por
  // punto y manda cada pixel como un punto térmico, SIN reducirla (solo
  // amplía si es más chica que el papel). Lo medimos en la prueba del 19 dic:
  // con página de 911 × 511 pt la etiqueta salió al doble y cortada.
  // Por eso la página mide la mitad de la imagen: 228 × 128 pt → la app la
  // convierte en 456 × 256 px = exactamente 57 × 32 mm a 203 dpi.
  const pw = SALIDA.ancho / 2
  const ph = SALIDA.alto / 2
  const n = nombres.length
  // Objetos: 1 catálogo, 2 páginas, luego por etiqueta: página, contenido, imagen
  const pagina = (i) => 3 + i * 3

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'))
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${nombres.map((_, i) => `${pagina(i)} 0 R`).join(' ')}] >>`))

  const canvas = document.createElement('canvas')
  for (let i = 0; i < n; i++) {
    await dibujarEtiqueta(nombres[i], { canvas })
    const crudo = aBits(canvas)
    const zip = await comprimir(crudo)
    const datos = zip || crudo
    const p = pagina(i)
    const dibujo = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`
    obj(p, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`))
    obj(p + 1, () => push(`<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`))
    obj(p + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${SALIDA.ancho} /Height ${SALIDA.alto} /ColorSpace /DeviceGray /BitsPerComponent 1${zip ? ' /Filter /FlateDecode' : ''} /Length ${datos.length} >>\nstream\n`)
      push(datos)
      push('\nendstream')
    })
    onProgreso?.(i + 1, n)
  }

  const total = 3 + n * 3
  const xref = largo
  let tabla = `xref\n0 ${total}\n0000000000 65535 f \n`
  for (let k = 1; k < total; k++) tabla += `${String(offsets[k]).padStart(10, '0')} 00000 n \n`
  push(tabla)
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(partes, { type: 'application/pdf' })
}

// Una imagen PNG por etiqueta, para quien prefiera mandarlas como fotos.
export async function generarPngsEtiquetas(nombres, { onProgreso } = {}) {
  const archivos = []
  const canvas = document.createElement('canvas')
  for (let i = 0; i < nombres.length; i++) {
    await dibujarEtiqueta(nombres[i], { canvas })
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'))
    const base = limpiarNombre(nombres[i]).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    archivos.push(new File([blob], `${String(i + 1).padStart(3, '0')}-${base || 'cliente'}.png`, { type: 'image/png' }))
    onProgreso?.(i + 1, nombres.length)
  }
  return archivos
}

export async function compartirArchivos(archivos) {
  if (navigator.canShare?.({ files: archivos })) {
    try { await navigator.share({ files: archivos }); return 'compartido' }
    catch (e) { if (e?.name === 'AbortError') return 'cancelado' }
  }
  for (const f of archivos) {
    const url = URL.createObjectURL(f)
    const a = document.createElement('a')
    a.href = url; a.download = f.name
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  return 'descargado'
}

// Comparte el PDF (en iPhone abre la hoja de "Compartir" donde aparece
// Shipping Printer) o, si el navegador no puede, lo descarga.
export async function compartirPdf(blob, nombreArchivo) {
  const archivo = new File([blob], nombreArchivo, { type: 'application/pdf' })
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: nombreArchivo })
      return 'compartido'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nombreArchivo
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'descargado'
}
