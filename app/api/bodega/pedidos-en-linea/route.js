import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { traerTodo } from '@/lib/traerTodo'
import { correoConfigurado } from '@/lib/correos/tiendas'
import { armarPaquetes } from '@/lib/bodega/lista'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DIAS = 45
const CAMPOS = 'id, tipo, tienda, numero_guia, paqueteria, danado, fotos, notas, recibido_por_nombre, recibido_en'
const trozos = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))

// GET /api/bodega/pedidos-en-linea — lo comprado en línea (según los correos
// de las tiendas) en los últimos 45 días, ya cruzado con lo que la bodega
// escaneó. Solo admin: la bodega no ve nada de esto.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  try {
    const desde = new Date(Date.now() - DIAS * 86400000).toISOString()
    const [pedidos, recientes, ultimo, correo, bodega] = await Promise.all([
      // entregado_en también cuenta: un aviso viejo leído tarde pudo regresar ultimo_correo.
      traerTodo((a, b) => supabase.from('pedidos_en_linea').select('*')
        .or(`ultimo_correo.gte.${desde},entregado_en.gte.${desde}`).order('ultimo_correo', { ascending: false }).order('id').range(a, b)),
      traerTodo((a, b) => supabase.from('paquetes_recibidos').select(CAMPOS).gte('recibido_en', desde).order('recibido_en', { ascending: false }).order('id').range(a, b)),
      supabase.from('paquetes_recibidos').select('recibido_en, recibido_por_nombre').order('recibido_en', { ascending: false }).limit(1),
      supabase.from('correos_procesados').select('procesado_en').order('procesado_en', { ascending: false }).limit(1),
      supabase.from('clientes').select('nombre, telefono').eq('rol', 'bodega').eq('activo', true).order('creado_en').limit(1),
    ])
    // Escaneos más viejos que los 45 días, pero de un pedido que sí sale.
    const escaneos = new Map(recientes.map(s => [s.id, s]))
    const guias = [...new Set(pedidos.map(p => p.guia).filter(Boolean))]
    const ids = [...new Set(pedidos.map(p => p.paquete_id).filter(Boolean))]
    for (const [campo, lista] of [['numero_guia', guias], ['id', ids]]) {
      for (const t of trozos(lista, 200)) {
        const { data, error } = await supabase.from('paquetes_recibidos').select(CAMPOS).in(campo, t)
        if (error) throw new Error(error.message)
        for (const s of data || []) escaneos.set(s.id, s)
      }
    }
    const fotos = [...escaneos.values()].flatMap(s => s.fotos || []), urls = {}
    for (const t of trozos(fotos, 500)) {
      const { data } = await supabase.storage.from('evidencia-paquetes').createSignedUrls(t, 3600)
      for (const f of data || []) if (f.signedUrl) urls[f.path] = f.signedUrl
    }
    const conFotos = [...escaneos.values()].map(({ fotos: l, ...s }) => ({ ...s, fotos_url: (l || []).map(f => urls[f]).filter(Boolean) }))
    return NextResponse.json({
      ok: true, paquetes: armarPaquetes(pedidos, conFotos), correoConfigurado: correoConfigurado(),
      ultimoEscaneo: ultimo.data?.[0] || null, ultimoCorreo: correo.data?.[0]?.procesado_en || null, bodega: bodega.data?.[0] || null,
    })
  } catch (e) {
    console.error('[pedidos-en-linea] error:', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudieron leer los paquetes.' }, { status: 500 })
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// PATCH { accion, ids, motivo?, paquete_id? }
//  · recibir   → ya está en la bodega, marcado a mano (motivo = llegó dañado)
//  · regresar  → no ha llegado: quita la marca o la liga (no toca escaneos)
//  · descartar → no va a llegar      · esperar → vuelve a los pendientes
//  · ligar     → el paquete escaneado `paquete_id` es de este pedido
export async function PATCH(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids)] : []
  if (!ids.length || ids.length > 1000 || !ids.every(i => UUID.test(i))) return NextResponse.json({ ok: false, mensaje: 'Falta elegir el paquete.' }, { status: 400 })
  const ahora = new Date().toISOString()
  const supabase = supabaseConSesion(sesion)
  let cambio
  if (b.accion === 'recibir') cambio = { recibido_en: ahora, recibido_por_nombre: sesion.nombre || null, recibido_danado: String(b.motivo || '').trim().slice(0, 200) || null, descartado_en: null }
  else if (b.accion === 'regresar') cambio = { recibido_en: null, recibido_por_nombre: null, recibido_danado: null, paquete_id: null }
  else if (b.accion === 'descartar') cambio = { descartado_en: ahora }
  else if (b.accion === 'esperar') cambio = { descartado_en: null }
  else if (b.accion === 'ligar' && UUID.test(b.paquete_id || '')) {
    const { data } = await supabase.from('paquetes_recibidos').select('id').eq('id', b.paquete_id).maybeSingle()
    if (!data) return NextResponse.json({ ok: false, mensaje: 'Ese paquete ya no está registrado.' }, { status: 404 })
    cambio = { paquete_id: b.paquete_id, descartado_en: null }
  } else return NextResponse.json({ ok: false, mensaje: 'Acción no válida.' }, { status: 400 })

  let n = 0
  for (const t of trozos(ids, 200)) {
    const { data, error } = await supabase.from('pedidos_en_linea').update(cambio).in('id', t).select('id')
    if (error) {
      console.error('[pedidos-en-linea] marcar:', error.code, error.message)
      const falta = ['42703', 'PGRST204'].includes(error.code)
      return NextResponse.json({ ok: false, mensaje: falta ? 'Falta actualizar la base de datos para poder marcar paquetes.' : 'No se guardó. Intenta otra vez.' }, { status: 500 })
    }
    n += data.length
  }
  if (!n) return NextResponse.json({ ok: false, mensaje: 'Ese pedido ya no existe.' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
