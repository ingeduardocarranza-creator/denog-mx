// Re-lee quién recibió y en qué banco, en comprobantes ya guardados que no
// traen ese dato (29 dic 2026). Antes el clasificador solo pedía banco de
// origen, ordenante y referencia, así que muchos comprobantes viejos no dicen
// a quién llegó el dinero. Lo llama la pantalla de Anticipos sola, en segundo
// plano, para los comprobantes sin aplicar.
//
// Desde el 2 ene 2027 también lee la fecha y la hora: con ellas se busca cada
// transferencia en la app del banco.
//
// Solo AGREGA detalle.destino_leido. No toca monto, estado, cliente ni nada
// de cómo se aplican las transferencias. Si la IA no alcanza a leer el dato,
// se guarda null y no se vuelve a intentar (destino_leido.en marca que ya se
// leyó), así la pantalla no pregunta lo mismo en cada visita.
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { porLeer } from '@/lib/comprobantes/porLeer'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export const maxDuration = 60

// Pocos por vuelta: cada uno es una lectura de imagen con IA.
const POR_VUELTA = 12

const PROMPT = `Lees comprobantes de transferencia bancaria de México. Del lado de QUIEN RECIBE
el dinero (no de quien lo manda), saca:
- beneficiario: nombre de la persona que recibe, tal como aparece (destinatario, titular,
  "a nombre de", "para", "beneficiario").
- banco: banco o app donde se recibe (BBVA, HSBC, Nu, Finco Pay, Arcus, Mercado Pago, etc.).
- cuenta: últimos dígitos de la cuenta, tarjeta o CLABE que recibe.
Y de la operación:
- fecha: día en que se hizo la transferencia, como AAAA-MM-DD.
- hora: su hora, como HH:MM de 24 horas.
Si un dato no se ve en la imagen, ponlo en null. Nunca lo adivines ni lo copies del lado
de quien manda.
Responde SOLO con JSON: {"beneficiario": texto o null, "banco": texto o null, "cuenta": texto o null, "fecha": texto o null, "hora": texto o null}`

function limpio(v) {
  if (v == null) return null
  const t = String(v).trim().slice(0, 120)
  return t && !/^(null|n\/a|no visible|desconocido)$/i.test(t) ? t : null
}

async function leer(url, esPdf) {
  const bloque = esPdf
    ? { type: 'document', source: { type: 'url', url } }
    : { type: 'image', source: { type: 'url', url } }
  const r = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 200,
    system: PROMPT,
    messages: [{ role: 'user', content: [bloque, { type: 'text', text: '¿Quién recibe, en qué banco, qué día y a qué hora?' }] }],
  })
  const raw = r.content[0]?.text?.trim() || ''
  const json = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim())
  return { beneficiario: limpio(json.beneficiario), banco: limpio(json.banco), cuenta: limpio(json.cuenta), fecha: limpio(json.fecha), hora: limpio(json.hora) }
}

export async function POST(req) {
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'Solo admin' }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  const ids = Array.isArray(body.ids) ? body.ids.filter(x => typeof x === 'string').slice(0, 200) : []
  if (!ids.length) return NextResponse.json({ ok: true, leidos: 0, pendientes: 0 })

  const { data, error } = await supabase.from('pendientes')
    .select('id, detalle, imagen_url, creado_en')
    .in('id', ids)
    .eq('tipo', 'comprobante')
    .in('estado', ['nuevo', 'visto', 'resuelto'])
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  const faltan = (data || []).filter(porLeer)
  const vuelta = faltan.slice(0, POR_VUELTA)
  if (!vuelta.length) return NextResponse.json({ ok: true, leidos: 0, pendientes: 0 })

  const firmadas = await urlsFirmadas(supabase, vuelta.map(p => p.imagen_url), 600)

  let leidos = 0
  await Promise.all(vuelta.map(async p => {
    const url = p.imagen_url.startsWith('http') ? p.imagen_url : firmadas[p.imagen_url]
    if (!url) return
    let res
    try {
      res = await leer(url, /\.pdf(\?|$)/i.test(p.imagen_url))
    } catch (e) {
      // Un error de la IA no se guarda: se vuelve a intentar en otra visita.
      console.error('[releer-destino]', p.id, e?.message)
      return
    }
    // Se vuelve a leer el detalle justo antes de escribir, por si cambió.
    const { data: fila } = await supabase.from('pendientes').select('detalle').eq('id', p.id).single()
    // Lo que ya se sabía (o se eligió a mano) no se pierde si ahora no se leyó.
    const antes = fila?.detalle?.destino_leido || {}
    const nuevo = Object.fromEntries(Object.entries(res).filter(([, v]) => v != null))
    const detalle = { ...(fila?.detalle || {}), destino_leido: { ...res, ...antes, ...nuevo, v: 2, en: new Date().toISOString() } }
    const { error: e2 } = await supabase.from('pendientes').update({ detalle }).eq('id', p.id)
    if (!e2) leidos++
  }))

  return NextResponse.json({ ok: true, leidos, pendientes: faltan.length - vuelta.length })
}
