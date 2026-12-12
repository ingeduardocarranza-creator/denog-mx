import { NextResponse } from 'next/server'
import { clienteSupabaseServicio } from '@/lib/mercadolibre/api'
import { cargarCobranza, dentroDeHorario, hoyHermosillo } from '@/lib/cobranza/calcular'
import { enviarRecordatorio } from '@/lib/cobranza/recordar'
import { avisosDelDia, avisosEncendidos, PRIMERA_ENTREGA } from '@/lib/cobranza/automatico'

export const runtime = 'nodejs'
export const maxDuration = 300

// Avisos de cobranza automáticos (reglas en lib/cobranza/automatico.js).
// Entra con CRON_SECRET (Vercel) o con x-sync-key (Supabase), igual que los
// demás crons. Con ?prueba=1, o si COBRANZA_AVISOS_AUTOMATICOS no es "si",
// solo devuelve la lista de hoy y no manda nada.
//
// Cada envío arma la imagen del estado de cuenta. El estado de cuenta de cada
// entrega se lee una sola vez por corrida (cache) en vez de una por cliente.
// Para no pasarse del tiempo, se detiene a los ~4.5 min; la siguiente corrida
// del día sigue con los que faltan (a quien ya se le mandó hoy se brinca solo).
export async function GET(req) {
  const supabase = clienteSupabaseServicio()
  const secreto = process.env.CRON_SECRET
  let autorizado = Boolean(secreto) && req.headers.get('authorization') === `Bearer ${secreto}`
  if (!autorizado) {
    const enviada = req.headers.get('x-sync-key')
    if (enviada && enviada.length > 20) {
      const { data } = await supabase.from('ml_sync_clave').select('clave').limit(1).maybeSingle()
      autorizado = Boolean(data?.clave) && data.clave === enviada
    }
  }
  if (!autorizado) return NextResponse.json({ ok: false }, { status: 401 })

  const prueba = new URL(req.url).searchParams.get('prueba') === '1'
  const encendido = avisosEncendidos()
  if (!prueba && encendido && !dentroDeHorario()) {
    return NextResponse.json({ ok: true, mensaje: 'Fuera de horario de tienda, no se manda nada.' })
  }

  const inicio = Date.now()
  const hoy = hoyHermosillo()
  const { clientes } = await cargarCobranza(supabase)
  const ultimoDiaDe = (c) => c.recordatorios?.ultimoEn ? hoyHermosillo(new Date(c.recordatorios.ultimoEn)) : null
  const { mandar, omitir } = avisosDelDia(clientes, hoy, ultimoDiaDe)

  if (prueba || !encendido) {
    return NextResponse.json({ ok: true, encendido, prueba, hoy, mandar, omitir })
  }

  const cache = new Map()
  const enviados = []
  const fallas = []
  const faltan = []
  for (const m of mandar) {
    if (Date.now() - inicio > 270_000) { faltan.push(m.clienteId); continue }
    try {
      const r = await enviarRecordatorio(supabase, { clienteId: m.clienteId, enviadoPor: null, cache, desde: PRIMERA_ENTREGA })
      if (r.ok) enviados.push({ clienteId: m.clienteId, numero: m.numero, aviso: r.aviso, via: r.via })
      else fallas.push({ clienteId: m.clienteId, mensaje: r.mensaje })
    } catch (e) {
      fallas.push({ clienteId: m.clienteId, mensaje: e.message })
    }
  }
  console.log('[cron cobranza-avisos]', { hoy, enviados: enviados.length, fallas: fallas.length, faltan: faltan.length, omitidos: omitir.length })
  return NextResponse.json({ ok: true, hoy, enviados, fallas, faltan, omitir })
}
