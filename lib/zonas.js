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
const NINO = /\b(nin[oa]s?|infantil(es)?|kids?|boys?|girls?|toddler|youth|junior|juvenil|bebes?|baby)\b/i
const TALLA_NINO = /^(\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*[tT]|\d{1,2}\s*[xX]?\s*[-–]\s*\d{1,2}|[xX]?[sSmMlL]\s*\(\s*\d{1,2}(\s*[-–]\s*\d{1,2})?\s*\))$/

// La categoría que guarda la IA (Ropa, Otro…) no alcanza: muchos pedidos traen
// "Otro" o nada (galletas, aretes, sudaderas). Por eso la zona se decide primero
// por lo que DICE el artículo (palabras clave, sin acentos ni mayúsculas) y la
// categoría solo se usa cuando ninguna palabra coincide. El orden de las reglas
// importa: lo más específico va primero ("conjunto de aretes" es accesorio, no ropa).
const REGLAS = [
  ['juguetes',    /\b(kits?\s+de\s+(pulseras|manualidades)|abalorios|juguetes?|peluches?|lego|munec[oa]s?|hot wheels|monster jam|carritos?|rompecabezas|slime|squishmallows?|barbie|nerf|dinosaurios?|play-?doh|figuras? de accion|juego de mesa|pelotas?)\b/],
  ['accesorios',  /\b(aretes?|collar(es)?|pulseras?|anillos?|joyeria|reloj(es)?|bolsos?|billeteras?|carteras?|mochilas?|gorras?|gorros?|sombreros?|lentes|gafas|cinturon(es)?|bufandas?|guantes|diademas?|cangureras?|llaveros?|paliacates?|mancuernillas|corbatas?|tobilleras?|dijes?|bandanas?|broches?|antifaz|monederos?|neceser|bolsas?\s+cosmeticas?|cosmetiqueras?)\b/],
  ['calzado',     /\b(tenis|slipper socks|slippers?|zapatos?|botas|botines|sandalias?|pantuflas?|chanclas?|zapatillas?|sneakers?|mocasines|huaraches)\b/],
  ['ropa',        /\b(camisas?|camisetas?|playeras?|sudaderas?|hoodies?|chamarras?|chaquetas?|chalecos?|sueter(es)?|sweaters?|pantalon(es)?|jeans|shorts?|bermudas|vestidos?|faldas?|blusas?|conjuntos?|pijamas?|calcetines|calzones|boxers?|abrigos?|jerseys?|leggings?|pants|batas?|mamelucos?|overol|bikini|polos?|tops?|cardigan|capri|ropa)\b/],
  ['comida',      /\b(galletas?|cookies?|snacks?|chocolates?|candy|candies|dulces?|gomitas?|bebidas?|drink mix|aderezo|dressing|salsa|cereal|chips|papitas|nueces|almendras?|cafe|coffee|te|tea|jerky|palomitas?|popcorn|pretzels?|caramelos?|mermelada|jarabe|syrup|sopa|waffles?|pop-?tarts?)\b/],
  ['skincare',    /\b(brochas?|sombras?|paleta|maquillaje|labial|rubor|blush|bronzer|iluminador|corrector|delineador|rimel|mascara|mascarillas?|serum|cremas?|locion|hidratante|moisturizer|perfumes?|fragancias?|colonia|shampoo|acondicionador|jabon|exfoliante|esmalte|unas|skincare|protector solar|desodorante|body (mist|lotion|wash|scrub)|spray corporal|cuidado)\b/],
  ['electronica', /\b(magsafe|iphone|airpods|apple watch|samsung|celular|cargador|cable|audifonos|auriculares|bocina|camara|localizador|bluetooth|tablet|laptop|consola|usb|power bank|bateria)\b/],
  ['hogar',       /\b(tazas?|vasos?|cortinas?|toallas?|manteles?|mantel|difusor|wax melts?|moldes?|platos?|luces|guirnalda|coronas?|adornos?|monos?|libros?|marcapaginas|marcos?|cuadernos?|esponjas?|agarraderas?|potholder|batidor|ambientador|tapetes?|cobijas?|mantas?|velas?|almohadas?|sabanas?|decorativ[oa]s?|cocina|bano|herramientas|clips|organizador|contenedor|canastas?|cojin(es)?|alfombras?|candelabros?|reed|cubiertos|sartenes|ollas?|licuadora|ambientadores)\b/],
]
const CLAVE_POR_CATEGORIA = [
  ['ropa', 'ropa'], ['calzado', 'calzado'], ['accesorio', 'accesorios'], ['comida', 'comida'], ['aliment', 'comida'],
  ['cuidado', 'skincare'], ['juguete', 'juguetes'], ['art', 'hogar'], ['electr', 'electronica'],
]
const sinAcentos = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function zonaDe(p) {
  const desc = sinAcentos(p.descripcion)
  let clave = null
  for (const [k, re] of REGLAS) if (re.test(desc)) { clave = k; break }
  const cat = sinAcentos(p.categoria)
  const { talla } = separarTalla(p.descripcion)
  const esNino = NINO.test(sinAcentos(`${p.descripcion || ''} ${p.notas || ''}`)) || (talla && TALLA_NINO.test(talla.trim()))
  if (!clave && esNino && (cat === '' || cat.startsWith('ropa') || cat.startsWith('otro'))) clave = 'ropa'
  if (!clave) clave = (CLAVE_POR_CATEGORIA.find(([pref]) => cat.startsWith(pref)) || [null, 'otros'])[1]
  if (clave === 'ropa') clave = esNino ? 'ropa_nino' : 'ropa_adulto'
  return POR_CLAVE[clave]
}

// El nombre de categoría que se guarda en el pedido, unificado con las zonas.
// Si el artículo no cae en ninguna zona, se respeta la categoría que ya traía.
const CATEGORIA_POR_ZONA = {
  ropa_adulto: 'Ropa', ropa_nino: 'Ropa', calzado: 'Calzado', accesorios: 'Accesorios',
  comida: 'Comida / Snacks', skincare: 'Cuidado Personal', juguetes: 'Juguetes',
  hogar: 'Artículos de Hogar', electronica: 'Electrónica',
}
export function categoriaDe(p) {
  const z = zonaDe(p)
  return CATEGORIA_POR_ZONA[z.clave] || p.categoria || 'Otro'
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
