// Instrucciones para que la IA describa la foto de un producto.
// Se usa en el armado desde WhatsApp (ventasWhatsapp.js) y en "sugerir nombre"
// (api/pedidos/sugerir-nombre), para que las dos describan igual.
//
// Hay dos tipos de foto y se tratan distinto:
//  - VENTA EN LÍNEA: captura de la página del producto (Amazon, Walmart, Target…).
//    La foto trae título, marca y características: ahí está la mejor descripción.
//  - VENTA FÍSICA: foto del producto en la tienda (Ross, TJ Maxx, Costco…).
//    Casi no trae texto: solo la etiqueta con precio y a veces material o marca.
const BASE = `Esta es una foto de un producto que Denog (tienda de importaciones de EE.UU.) va a revender.

Primero identifica de qué tipo de foto se trata:
- "en_linea": captura de pantalla o imagen de una página de compras en línea. Trae texto del producto: título, marca, características, descripción, a veces reseñas y precio.
- "fisica": foto tomada en una tienda física, del producto o de su etiqueta. Casi no trae texto: normalmente solo el precio, y a veces el material o la marca en la etiqueta.

Cómo escribir la descripción:
- Si es "en_linea": LEE el texto de la foto y úsalo. La descripción debe incluir la MARCA (tal como aparece en el texto), qué es el producto y sus características que sí ayudan a identificarlo y venderlo (tipo, modelo, material, cantidad o contenido en el paquete, color). Sé específico y preciso; no inventes nada que no esté en la foto. Máximo 100 caracteres.
- Si es "fisica": describe lo que se ve (marca solo si se ve claramente en el producto o la etiqueta, tipo de artículo, color y material si la etiqueta lo dice). Máximo 70 caracteres.
- Formato fijo: "Marca + producto + sabor/variante/modelo + presentación o contenido". Ejemplo: "Chick-fil-A Aderezo Avocado Lime Ranch 355 ml".
- En español: traduce lo descriptivo (tipo de producto, color, material), pero deja tal cual la marca y el nombre propio del producto o línea (Avocado Lime Ranch, Grave Digger, Tropicals). Nunca dejes frases enteras en inglés.
- Presentación en unidades métricas y abreviadas (ml, g, kg, pzas); si solo viene en onzas, conviértela (1 fl oz = 29.6 ml, 1 oz = 28 g). No pongas "Variety Pack"; di "Paquete variado".
- Una sola línea, sin comas largas ni emojis.
- NO incluyas el precio.
- NO incluyas la talla: la talla la indica la clienta por WhatsApp y se agrega aparte.

Responde SOLO con JSON válido, sin texto adicional:
{
  "tipo_foto": "en_linea o fisica",
  "descripcion": "la descripción según las reglas de arriba",
  "categoria": "una de estas opciones exactas: Ropa, Calzado, Accesorios, Snacks y Dulces, Bebidas y Café, Artículos de Hogar, Cuidado Personal, Velas y Aromas, Limpieza, Tazas y Termos, Suplementos, Electrónica, Papelería, Juguetes, Otro"
}`

// El texto que llega junto a la foto (lo copia el botón "Copiar producto" desde
// la página de la tienda) trae el título completo con la MARCA, el color y las
// tallas disponibles. Es la fuente más confiable en una venta en línea: la foto
// casi nunca trae la marca. Cuando existe, se le da prioridad sobre lo que se vea.
export function armarPromptFoto(textoDeLaFoto) {
  const t = String(textoDeLaFoto || '').trim()
  if (!t) return BASE
  // Venta física: el texto que acompaña la foto es solo el precio o una nota corta
  // ("$295 / 6 pack", "HOMBRE // $310"). No es una descripción: la descripción se
  // hace mirando la foto con cuidado, como siempre.
  if (!t.includes('🛍️')) {
    return `${BASE}

Es una venta "fisica". Mira la foto con mucho cuidado: tipo exacto de artículo, color, material, estampado o detalles, y lee la etiqueta si se ve (marca, material, contenido). Nota corta que vino con la foto, solo de referencia (casi siempre es el precio, que NO debes incluir): "${t.slice(0, 200)}"`
  }
  return `${BASE}

TEXTO QUE VINO ESCRITO JUNTO A LA FOTO (copiado de la página del producto):
<<<
${t.slice(0, 800)}
>>>
Este texto es la fuente PRINCIPAL y más confiable de la descripción; la foto solo sirve para confirmar. Reglas para usarlo:
- Es una venta "en_linea". La línea con 🛍️ es el título del producto.
- La MARCA es la que aparece al inicio del título (por ejemplo George, Chick-Fil-A, Dr. Seuss, Monster Jam, Dole). SIEMPRE ponla en la descripción, tal como está escrita.
- Usa del texto: marca, qué es el producto, material o característica clave, color (tradúcelo: "Burgandy" = burdeos, "Plaid" = cuadros) y contenido o presentación.
- IGNORA la línea "Tallas": son las tallas disponibles en la tienda, no la de la clienta. IGNORA el precio. IGNORA frases como "Styles May Vary" o "Sizes XS-3XLT".
- Si la línea de color dice algo que no es un color real o contradice la foto, fíate de la foto.`
}
