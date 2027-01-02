// Cómo se lee un producto en la tienda del cliente: marca, nombre corto y medida.
//
// En el catálogo los nombres vienen como los captura el equipo o como los trae
// la tienda de EE. UU. ("BODY MIST BBW CHAMPAGNE TOAST", "Spring Valley Zero
// Sugar Kids Melatonin…"). Aquí solo se acomodan para mostrarse: el nombre del
// catálogo, el del pedido y el del ticket no cambian.
import A_MANO from './nombres.json'

// Marca → cómo aparece escrita en el catálogo. La más larga va primero.
const MARCAS = [
  ['Bath & Body Works', 'bath and body works|bath and body|bbw'], ['Spring Valley', 'spring vall+ey'], ["Nature's Bounty", "nature'?s bounty"],
  ["Nature's Craft", "nature'?s craft"], ['Sports Research', 'sports research'], ["Physician's Choice", "physician'?s? choice"], ['Kirkland', 'kirkland'],
  ['BeLife', 'belife'], ['Natrol', 'natrol'], ["Dr Teal's", "dr teal'?s"], ['Zeiss', 'zeiss'], ['Hard Candy', 'hard candy'], ['Good Molecules', 'good molecules'],
  ['Skin1004', 'skin1004'], ['Benefit', 'benefit'], ['Starface', 'starface'], ['Arm & Hammer', 'arm (?:& |and )?hammer'], ['Steve Madden', 'steve madden'],
  ['Nine West', 'nine west'], ['Nicole Miller', 'nicole miller'], ['LC Lauren Conrad', 'lc laa?uren conrad'], ['Coach', 'coach'], ['Stanley', 'stanley'], ['Owala', 'owala'],
  ['Reduce', 'reduce'], ['Ello', 'ello'], ['Thermoflask', 'thermoflask|termoflask'], ['CamelBak', 'camell?bac?k'], ['Zulu', 'zulu'], ['Zak!', '-?\\s*zak!?'], ['Contigo', 'contigo'], ['Thermos', 'thermos'],
  ['Voortman', 'voortman bakery|voortman|voortman'], ['Chips Ahoy!', 'chips ahoy!?'], ['Oreo', 'oreo'], ['Jell-O', 'jell-?o'], ['Crest', 'crest'], ['Ariana Grande', 'ariana grande'],
  ['Twinings', 'twinings'], ['Good Earth', 'good earth'], ['Folgers', 'folgers'], ['Skinny Mixes', 'skinny mixes|skynny mixes'], ['Hills Bros.', 'hills bros\\.?'], ['Torani', 'torani'],
  ['Adidas', 'adidas'], ['Nike', 'nike'], ['Columbia', 'columbia'], ['Vera Bradley', 'vera bradley'], ['Yellowstone', 'yellowst?one'], ['Lucky Brand', 'lucky brand'], ['Gap', 'marca gap|gap'], ['Dickies', 'dickies'],
  ['Okeechobee Fats', 'okeechobee pats'], ['OxiClean', 'oxi ?clean'], ['Shout', 'shout'], ['Fabuloso', 'fabuloso'], ['Downy', 'downy'], ['Clorox', 'clorox'], ['Scosche', 'scosche'], ['Bic', 'bic'],
  ['Guru Nanda', 'guru ?nanda'], ['Equate', 'equate'], ['Icy Hot', 'icy hot'], ['ChapStick', 'chap ?stick'], ['Abbey & Sullivan', 'abbey (?:y )?sullivan'], ['LifeLines', 'lifes?lines'], ['Ice Breakers', 'ice breakers'],
  ['Casa Di Fiori', 'casa di fiori'], ['Declassified', 'declassified'], ['George', 'marca george|george'], ['Rabbit', 'marca rabbit|rabbit'], ['Skinnygirl', 'skinny ?girl'], ['Great Value', '-?\\s*great value'], ['Sonic', 'sonic'],
  ['Omave', 'omave'], ['Hot Wheels', 'hot ?wheels'], ['Lego', 'lego'], ['Philips Norelco', 'philips norelco'], ['Kate Spade', 'kate spade'], ['Melissa & Doug', 'melissa (?:& )?doug'],
].map(([m, r]) => [m, new RegExp(`(^|[\\s-])(?:${r})(?=$|[\\s,-])`, 'i')])

// Palabras en español: van en minúscula. Lo demás (aromas, modelos) se queda con mayúscula.
const MINUSCULAS = new Set(`a al de del la las los el en con sin y o para por su tipo pieza piezas pzas pz sobres gomitas cápsulas tabletas talla hombre mujer niño niña manos mano cuerpo cabeza dientes pelo
negro negra negros blanco blanca rojo roja azul azules verde rosa morado morada amarillo beige gris café naranja lila hueso salmón melón vino dorado metálico claro soldado militar brillante varios colores
logo asa botella popote popotes flores perrito perritos perro salchicha grande pequeña mini deportiva deportivo cuero cristal diseño oso silicón set paquete paquetes brillos peluche manga larga universal
digestivas magnesio vitamina melatonina glicinato crema gel jabón spray concentrado aromatizante antibacterial limpiador importado quitamanchas polvo vaso térmico zero sugar fresa vainilla chocolate limonada
clásicos original cafeína galletas barras pesca plumas correas esponjas parches stickers suero enzimas bolsillo bálsamo labial americano alámbrico inalámbrico trastes cerezas mariposas mariposa ligas calcetas pijama`.split(/\s+/))

const ACENTOS = { jabon: 'jabón', cafe: 'café', cafè: 'café', silicon: 'silicón', salmon: 'salmón', metalico: 'metálico', algodon: 'algodón', algodòn: 'algodón', alambrico: 'alámbrico', inhalambrico: 'inalámbrico', capsulas: 'cápsulas',
  termico: 'térmico', amarilo: 'amarillo', vainilla: 'vainilla', vynil: 'vinyl', popurri: 'popurrí', melon: 'melón', clasico: 'clásico', clasicos: 'clásicos', jabones: 'jabones', jabone: 'jabones', hialurinico: 'hialurónico', acido: 'ácido', pantalon: 'pantalón',
  piajama: 'pijama', bolsillo: 'bolsillo', realeser: 'releaser', lavander: 'lavender', pomerizing: 'poremizing', hyalucica: 'hyalu-cica', centellla: 'centella', sprearmint: 'spearmint', eucaliptus: 'eucalyptus', cheescake: 'cheesecake', drenched: 'drenched', dreched: 'drenched',
  cashemere: 'cashmere', friendа: 'friend', frienda: 'friend', crismon: 'crimson', mago: 'mango', chuncky: 'chunky', relivine: 'relieving', reliving: 'relieving', healt: 'health', kilo: 'kill', nobel: 'noel', gringham: 'gingham', buttercrema: 'buttercream', beuaty: 'beauty', fluer: 'fleur', min: 'mint' }

const MEDIDA = /\b(\d+(?:[.,]\d+)?)\s*(fl\.? ?oz|oz|ml|lts?|kg|grs?|g|mg|mcg|pz|piezas?|pack|pk|tea bags|sticks|stickers|cápsulas|capsulas|gomitas|tabletas|count)\b\.?/gi
const UNIDAD = { gr: 'g', grs: 'g', pz: 'piezas', pieza: 'piezas', pack: 'piezas', pk: 'piezas', sticks: 'sobres', 'tea bags': 'sobres', capsulas: 'cápsulas', count: 'piezas', 'fl oz': 'oz', 'fl. oz': 'oz', lt: 'l', lts: 'l' }

const guardados = new Map()

export function presentar(nombreCatalogo) {
  const original = String(nombreCatalogo || '').trim()
  if (guardados.has(original)) return guardados.get(original)
  const mano = A_MANO[original]
  const r = mano ? { marca: mano[0], nombre: mano[1], medida: mano[2] || '' } : acomodar(original)
  guardados.set(original, r)
  return r
}

function acomodar(original) {
  let t = ` ${original} `.replace(/\/\//g, ' ').replace(/(\d)([A-Z]{2,})\b/g, '$1 $2').replace(/\b(OZ|ML|GR?|KG|MG)\b/gi, (x) => x.toLowerCase())
  let marca = ''
  for (const [m, r] of MARCAS) if (r.test(t)) { marca = m; t = t.replace(r, '$1 '); break }
  // De "melatonina 5 mg, 120 gomitas" la medida que importa es la última.
  const medidas = []
  t = t.replace(MEDIDA, (x, n, u) => { const k = u.toLowerCase(); medidas.push(`${n} ${UNIDAD[k] || k}`); return ' ' })
  t = t.replace(/\b(?:\d+)?355(?:\s*ml)?\b/gi, ' ').replace(/\bcolor\b/gi, ' ').replace(/\s+[-–,]+\s*(?=$|\s)/g, ' ').replace(/^[\s,–-]+|[\s,–-]+$/g, '').replace(/\s*,\s*/g, ', ').replace(/\s{2,}/g, ' ')
  const nombre = t.split(' ').filter(Boolean).map((w, i) => {
    const limpio = w.replace(/^[(-]+/, '').toLowerCase()
    const base = ACENTOS[limpio] || limpio
    if (i > 0 && (MINUSCULAS.has(base.replace(/[,.]/g, '')) || /^\d/.test(base))) return base
    if (/^(k2|d3|b12|xl|xs|plg|nba|us|pms|bbq|f1)/i.test(base)) return base.toUpperCase()
    return base.charAt(0).toUpperCase() + base.slice(1)
  }).join(' ')
  // La marca sola no dice qué es.
  return nombre ? { marca, nombre, medida: medidas.join(', ') } : { marca: '', nombre: marca || original, medida: medidas.join(', ') }
}
