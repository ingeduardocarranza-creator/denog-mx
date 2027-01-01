import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { enviarRecordatorio, vistaRecordatorio } from '@/lib/cobranza/recordar'

export const runtime = 'nodejs'
export const maxDuration = 60

// GET /api/cobranza/recordar?cliente_id=  — cómo le llegaría, sin mandar nada.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const clienteId = new URL(req.url).searchParams.get('cliente_id')
  if (!clienteId) return NextResponse.json({ ok: false, mensaje: 'Falta cliente_id' }, { status: 400 })
  try {
    return NextResponse.json(await vistaRecordatorio(supabaseConSesion(sesion), clienteId))
  } catch (e) {
    console.error('[cobranza/recordar] vista:', e.message)
    return NextResponse.json({ ok: false, mensaje: e.message }, { status: 500 })
  }
}

// POST /api/cobranza/recordar   { cliente_id, lote? }
// Un cliente por llamada. "Recordar a todos" lo recorre la pantalla uno por
// uno, para ir mostrando el avance y no topar con el límite de tiempo.
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  if (!body?.cliente_id) return NextResponse.json({ ok: false, mensaje: 'Falta cliente_id' }, { status: 400 })
  try {
    const r = await enviarRecordatorio(supabaseConSesion(sesion), { clienteId: body.cliente_id, enviadoPor: sesion.id || null, lote: body.lote === true })
    return NextResponse.json(r, { status: r.ok ? 200 : 400 })
  } catch (e) {
    console.error('[cobranza/recordar] error:', e.message)
    return NextResponse.json({ ok: false, mensaje: e.message }, { status: 500 })
  }
}
