// Zonas de la bodega para empacar: se junta lo que está en el mismo lugar para
// ir por cada zona una sola vez, sin andar de un lado a otro.
// El orden de abajo es el orden en que se muestran.
import { separarTalla } from './tallas'

export const ZONAS = [
  { clave: 'ropa_adulto', nombre: 'Ropa de adulto',     emoji: '👕' },
  { clave: 'ropa_nino',   nombre: 'Ropa de niño',       emoji: '🧒' },
  { clave: 'calzado',     nombre: 'Tenis y calzado',    emoji: '👟' },
  { clave: 'accesorios', nombre: 'Accesorios y joyería', emoji: '👜' },
  { clave: 'comida',      nombre: 'Comida y snacks',    emoji: '🍫' },
  { clave: 'skincare',    nombre: 'Skincare y belleza', emoji: '🧴' },
  { clave: 'juguetes',    nombre: 'Juguetes',           emoji: '🧸' },
  { clave: 'hogar',       nombre: 'Hogar',              emoji: '🏠' },
  { clave: 'electronica', nombre: 'Electrónica',        emoji: '🔌' },
  { clave: 'otros',       nombre: 'Otros',              emoji: '📦' },
]
const POR_CLAVE = Object.fromEntries(ZONAS.map((z, i) => [z.clave, { ...z, orden: i }]))

// Ropa de niño: se deduce de la descripción (y del texto que venía con la foto)
// porque no hay un campo "adulto / niño". Palabras de niño o tallas de niño
// ("14/16", "4T", "S(6-7)").
const NINO = /\b(ni[ñn][oa]s?|infantil(es)?|kids?|boys?|girls?|toddler|youth|junior|juvenil|beb[eé]s?|baby)\b/i
const TALLA_NINO = /^(\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*[tT]|\d{1,2}\s*[xX]?\s*[-–]\s*\d{1,2}|[xX]?[sSmMlL]\s*\(\s*\d{1,2}(\s*[-–]\s*\d{1,2})?\s*\))$/

// Accesorios: no hay categoría propia (la IA los marca como "Ropa" u "Otro"),
// así que se reconocen por la palabra. Solo se revisa en esas dos categorías.
const ACCESORIO = /\b(collar(es)?|aretes?|pulseras?|anillos?|joy(a|er[ií]a)s?|relojes?|reloj|bolsos?|bolsas?\s+de\s+mano|mochilas?|carteras?|billeteras?|gorras?|gorros?|sombreros?|lentes|gafas|cinturon(es)?|cintur[oó]n|bufandas?|guantes|diademas?|cangureras?|llaveros?|paliacates?|mancuernillas|corbatas?|tobilleras?|dijes?|bandanas?)\b/i

export function zonaDe(p) {
  const cat = (p.categoria || '').toLowerCase()
  let clave = 'otros'
  const esAccesorio = (cat.startsWith('ropa') || cat === '' || cat.startsWith('otro')) && ACCESORIO.test(`${p.descripcion || ''}`)
  if (esAccesorio) clave = 'accesorios'
  else if (cat.startsWith('ropa')) {
    const { talla } = separarTalla(p.descripcion)
    const texto = `${p.descripcion || ''} ${p.notas || ''}`
    clave = NINO.test(texto) || (talla && TALLA_NINO.test(talla.trim())) ? 'ropa_nino' : 'ropa_adulto'
  } else if (cat.startsWith('calzado')) clave = 'calzado'
  else if (cat.startsWith('comida')) clave = 'comida'
  else if (cat.startsWith('cuidado')) clave = 'skincare'
  else if (cat.startsWith('juguete')) clave = 'juguetes'
  else if (cat.startsWith('art') || cat.includes('hogar')) clave = 'hogar'
  else if (cat.startsWith('electr')) clave = 'electronica'
  return POR_CLAVE[clave]
}

// Mismos artículos, ordenados por zona (y dentro de la zona, por descripción
// para que lo parecido quede junto). Estable: no cambia entre un render y otro.
export function ordenarPorZona(items) {
  return items
    .map((it, i) => ({ it, i, z: zonaDe(it) }))
    .sort((a, b) => a.z.orden - b.z.orden
      || (separarTalla(a.it.descripcion).nombre).localeCompare(separarTalla(b.it.descripcion).nombre, 'es')
      || a.i - b.i)
    .map(x => x.it)
}

// Para buscar sin importar acentos ni mayúsculas.
export const normalizar = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
