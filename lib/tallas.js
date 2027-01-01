// La talla de un artículo vive al final de la descripción: "Suéter … — talla XL".
//
// Un artículo puede traer DOS tallas: la que la IA leyó de la foto ("… Talla S")
// y la que la clienta dijo por WhatsApp ("— talla M"). Manda la de WhatsApp:
// es lo que la clienta pidió, y la foto solo enseña lo que la tienda tiene.
// Estas funciones evitan que se dupliquen y que la de la foto le gane a la de
// WhatsApp.

// "Talla S", "talla 10", "Talla: M", "- Talla L", "— talla S(6)", "Talla S-XL".
// Algunas llevan dos palabras: "talla 5 años", "talla 12 m", "talla 11 US",
// "talla L 10-12". Lo demás que siga ya es parte del nombre.
const TALLA = /\s*(?:[—–-]\s*)?\btalla\b\s*:?\s*[^\s—–]+(?:\s+(?:años?|meses|mes|m|us|\d+[-/]\d+)(?![\p{L}\d]))?/giu

function limpiar(txt) {
  return String(txt || '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[—–-]\s*$/, '')
    .replace(/^\s*[—–-]\s*/, '')
    .trim()
}

// La descripción sin ninguna talla.
export function quitarTalla(desc) {
  return limpiar(String(desc || '').replace(TALLA, ''))
}

// Separa nombre y talla. Si hay varias tallas, gana la última: la que se agrega
// al final es la de WhatsApp.
export function separarTalla(desc) {
  const texto = String(desc || '')
  const tallas = [...texto.matchAll(TALLA)].map(m =>
    m[0].replace(/^\s*(?:[—–-]\s*)?\btalla\b\s*:?\s*/i, '').trim())
  return { nombre: quitarTalla(texto), talla: tallas.length ? tallas[tallas.length - 1] : null }
}

// Pone la talla de WhatsApp. Reemplaza cualquier otra que ya trajera la
// descripción (la de la foto, o la misma ya escrita) en vez de sumarse.
export function conTalla(desc, talla) {
  const t = String(talla || '').trim()
  if (!t) return desc
  const base = quitarTalla(desc)
  return base ? `${base} — talla ${t}` : `— talla ${t}`
}
