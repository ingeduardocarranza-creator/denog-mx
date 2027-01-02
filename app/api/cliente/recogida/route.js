import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirSesion } from '@/lib/auth/session'
import { armarBultos, avisar, conMarcas, recogidaViva, VIVAS } from '@/lib/recogidas/servidor'
import { fechaLocal, horaValida } from '@/lib/recogidas/horario'

export const dynamic = 'force-dynamic'
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const no = (mensaje, status) => NextResponse.json({ ok: false, mensaje }, { status })

// Siempre sobre la cuenta de quien tiene la sesión: nunca se recibe otro cliente.
// Sin nada interno: ni quién lo preparó ni el código de la cuenta.
const paraCliente = (r) => r && { estado: r.estado, llega_en: r.llega_en, lugar: r.estado === 'listo' ? r.lugar : null, otro: r.recoge_otro, llego: !!r.llego_en, pase: r.pase_token, vencida: r.fecha !== fechaLocal() }

export async function GET(req) {
  const sesion = requerirSesion(req)
  if (!sesion) return no('No autorizado', 401)
  try {
    const fotos = new URL(req.url).searchParams.has('fotos')
    const [todo, viva] = await Promise.all([armarBultos(supabase, [sesion.id], { fotos }), recogidaViva(supabase, sesion.id)])
    const { grupos, resumen } = conMarcas(todo[sesion.id], viva?.marcas)
    let entregada = null
    if (!viva) {
      const { data } = await supabase.from('recogidas').select('entregado_en, recoge_otro').eq('cliente_id', sesion.id).eq('estado', 'entregado').eq('fecha', fechaLocal()).order('entregado_en', { ascending: false }).limit(1).maybeSingle()
      entregada = data && { en: data.entregado_en, otro: data.recoge_otro }
    }
    return NextResponse.json({
      ok: true, recogida: viva?.fecha === fechaLocal() ? paraCliente(viva) : null, entregada, piezas: resumen.piezas, buscando: resumen.buscando,
      grupos: fotos ? grupos.map((g) => ({ k: g.k, tipo: g.tipo, fecha: g.fecha, piezas: g.piezas, fragiles: g.fragiles, items: g.bultos.flatMap((b) => b.items.map((i) => ({ ...i, buscando: b.marca === 'no' }))) })) : undefined,
    })
  } catch (e) {
    console.error('[cliente/recogida]', e.message)
    return no('No se pudo consultar', 500)
  }
}

export async function POST(req) {
  const sesion = requerirSesion(req)
  if (!sesion) return no('No autorizado', 401)
  const { llega_en, otro } = await req.json().catch(() => ({}))
  if (!horaValida(llega_en)) return no('Esa hora ya no está disponible. Elige otra.', 400)
  try {
    const r = await avisar(supabase, { clienteId: sesion.id, llegaEn: new Date(llega_en).toISOString(), otro: otro === true })
    return r.ok ? NextResponse.json({ ok: true, recogida: paraCliente(r.recogida) }) : no(r.mensaje, 409)
  } catch (e) {
    console.error('[cliente/recogida]', e.message)
    return no('No se pudo avisar. Intenta otra vez.', 500)
  }
}

// { accion: 'llegue' | 'cancelar' }
export async function PATCH(req) {
  const sesion = requerirSesion(req)
  if (!sesion) return no('No autorizado', 401)
  const { accion } = await req.json().catch(() => ({}))
  if (!['llegue', 'cancelar'].includes(accion)) return no('Acción no válida', 400)
  const suya = () => supabase.from('recogidas')
  const mal = () => no('No se pudo guardar. Intenta otra vez.', 500)
  if (accion === 'llegue') {
    const { error } = await suya().update({ llego_en: new Date().toISOString() }).eq('cliente_id', sesion.id).in('estado', VIVAS)
    return error ? mal() : NextResponse.json({ ok: true })
  }
  const sinPase = { pase_token: null, pase_codigo: null }
  // Si ya está en un lugar del mostrador no desaparece: pasa a "regresa su pedido
  // a su sitio" (como si fuera de ayer) hasta que el equipo lo guarde.
  const { error: e1 } = await suya().update({ ...sinPase, fecha: fechaLocal(new Date(Date.now() - 864e5)) }).eq('cliente_id', sesion.id).in('estado', VIVAS).not('lugar', 'is', null)
  const { error: e2 } = await suya().update({ ...sinPase, estado: 'cancelado' }).eq('cliente_id', sesion.id).in('estado', VIVAS).is('lugar', null)
  return e1 || e2 ? mal() : NextResponse.json({ ok: true })
}
