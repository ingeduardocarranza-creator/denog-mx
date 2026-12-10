import Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { quitarTalla } from '@/lib/tallas'
import { categoriaDe } from '@/lib/zonas'
import { armarPromptFoto } from '@/lib/whatsapp/promptFoto'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })

  const { imagen_url, texto: textoFoto } = await req.json()
  if (!imagen_url) return NextResponse.json({ ok: false, mensaje: 'imagen_url requerida' })

  try {
    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 400,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'url', url: imagen_url } },
            {
              type: 'text',
              text: armarPromptFoto(textoFoto),
            },
          ],
        },
      ],
    })

    const raw = message.content[0]?.text?.trim() || ''
    const texto = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
    const json = JSON.parse(texto)
    const descripcion = quitarTalla(json.descripcion || '')
    return NextResponse.json({ ok: true, descripcion, categoria: descripcion ? categoriaDe({ descripcion, categoria: json.categoria }) : (json.categoria || '') })
  } catch (err) {
    console.error('[sugerir-nombre] error:', err?.message, err?.status, err?.error)
    return NextResponse.json({ ok: false, mensaje: err?.message || 'No se pudo analizar la imagen.' })
  }
}
