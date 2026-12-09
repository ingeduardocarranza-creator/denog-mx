import Anthropic from '@anthropic-ai/sdk'
import { mlGet } from '@/lib/mercadolibre/api'
import { sugerirCategorias, buscarEnCatalogoML } from '@/lib/mercadolibre/borradores'
import { TC_DEFAULT, IMPUESTO_US } from '@/lib/mercadolibre/oportunidades'

// Borrador completo a partir del enlace de una tienda de EE. UU.
// Entra: lo que leerPaginaTienda sacó de la página. Sale: los campos de ml_borradores.
// El precio de venta NO se inventa: lo pone el admin viendo cuánto le costó.

const DIAS_BAJO_PEDIDO = 9
const MEDIDAS_BASE = { SELLER_PACKAGE_WIDTH: '15 cm', SELLER_PACKAGE_HEIGHT: '10 cm', SELLER_PACKAGE_LENGTH: '20 cm', SELLER_PACKAGE_WEIGHT: '400 g' }

const recortar = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') }

// Pasa título y descripción de la tienda a español de vendedor de MercadoLibre.
async function redactarEnEspanol(pag) {
  if (!process.env.ANTHROPIC_API_KEY) return null
  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    const m = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 900,
      messages: [{ role: 'user', content: `Eres vendedor profesional de MercadoLibre México. Con los datos de este producto de una tienda de EE. UU., responde SOLO con JSON válido (sin texto extra):
{"titulo":"máximo 60 caracteres, en español, marca + tipo de producto + característica clave, sin mayúsculas gritadas ni emojis","descripcion":"texto plano en español, 5 a 9 líneas, solo con datos que aparezcan abajo (no inventes medidas, ingredientes ni garantías), sin precios ni datos de contacto"}

Tienda: ${pag.tienda}
Título: ${pag.titulo}
Marca: ${pag.marca || '(no indica)'}
Descripción: ${String(pag.descripcion || '').slice(0, 1500)}` }],
    })
    const raw = (m.content[0]?.text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    const j = JSON.parse(raw)
    if (!j.titulo) return null
    return { titulo: recortar(j.titulo, 60), descripcion: String(j.descripcion || '').slice(0, 1800) }
  } catch { return null }
}

export async function armarBorradorDeEnlace(token, pag, { dias = DIAS_BAJO_PEDIDO } = {}) {
  const es = await redactarEnEspanol(pag)
  let titulo = es?.titulo || recortar(pag.titulo, 60)
  const aviso = []
  if (!es) aviso.push('No pude pasar el título y la descripción a español: revísalos y corrígelos.')

  // 1) Si el código de barras ya existe en el catálogo de MercadoLibre, se liga (trae categoría y datos).
  let catalogo = null
  if (pag.gtin) { try { catalogo = (await buscarEnCatalogoML(token, pag.gtin))[0] || null } catch {} }

  // 2) Categoría: la del catálogo de ML o la que MercadoLibre sugiere por el título.
  let categoria_id = catalogo?.categoria_id || null
  let categoria_nombre = null
  if (!categoria_id) {
    const sug = await sugerirCategorias(token, titulo, pag.gtin || null, null).catch(() => [])
    categoria_id = sug[0]?.categoria_id || null
    categoria_nombre = sug[0]?.categoria_nombre || null
    if (!categoria_id) aviso.push('MercadoLibre no sugirió categoría: búscala en «Editar detalles».')
  }
  if (categoria_id && !categoria_nombre) categoria_nombre = (await mlGet(token, `/categories/${categoria_id}`).catch(() => ({}))).name || categoria_id

  const atributos = { ...(pag.marca ? { BRAND: pag.marca } : {}), ...MEDIDAS_BASE }
  const descripcion = [
    es?.descripcion || recortar(pag.descripcion, 1500) || titulo,
    '',
    `Se importa bajo pedido desde Estados Unidos: la entrega es de aproximadamente ${dias} días. Envío por Mercado Envíos a todo México.`,
    'Pregúntanos antes de comprar, con gusto te ayudamos.',
  ].join('\n')

  const costo = pag.precio_usd ? Math.round(pag.precio_usd * TC_DEFAULT * (1 + IMPUESTO_US) * 100) / 100 : null
  return {
    titulo, descripcion, categoria_id, categoria_nombre, precio: null, cantidad: 10, dias_entrega: dias,
    gtin: pag.gtin || null, sku: null, costo, imagenes: [], atributos,
    catalogo_producto_id: catalogo?.id || null, catalogo_nombre: catalogo?.nombre || null,
    enlace_compra: pag.url, tienda_compra: pag.tienda, precio_tienda_usd: pag.precio_usd || null,
    aviso,
  }
}
