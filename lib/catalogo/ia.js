// Preguntas a Claude del Catálogo, siempre con respuesta en un formato fijo.
import Anthropic from '@anthropic-ai/sdk'

const MODELO = process.env.CATALOGO_MODELO || 'claude-opus-5-6'
let cliente
const claude = () => (cliente ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0 }))

// Regresa el objeto pedido en `esquema`, o null si no contestó completo.
export async function preguntar({ system, contenido, esquema, buscar = 0, espera = 45_000 }) {
  const messages = [{ role: 'user', content: contenido }]
  const base = {
    model: MODELO, max_tokens: 6000, system,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: { type: 'object', properties: esquema, required: Object.keys(esquema), additionalProperties: false } } },
    ...(buscar ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: buscar }] } : {}),
  }
  const fin = Date.now() + espera
  for (let i = 0; i < 3; i++) {
    const m = await claude().beta.messages.create({ ...base, messages }, { timeout: Math.max(1000, fin - Date.now()) })
    if (m.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: m.content }); continue }
    if (m.stop_reason !== 'end_turn') return null
    try { return JSON.parse(m.content.filter((b) => b.type === 'text').map((b) => b.text).join('')) } catch { return null }
  }
  return null
}
