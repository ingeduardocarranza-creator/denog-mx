import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { traerTodo } from '@/lib/traerTodo'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { a10Digitos } from '@/lib/whatsapp/telefono'
import { OPCIONES_CUENTA, destinoAjeno, leerDestino } from '@/lib/comprobantes/destino'
import { leerFecha } from '@/lib/comprobantes/fecha'
import { leerCuentas, porPartes, unicos } from '@/lib/anticipos/servidor'
import { porLeer } from '@/lib/comprobantes/porLeer'

export const dynamic = 'force-dynamic'
const CAMPOS = 'id, estado, cliente_id, telefono_whatsapp, nombre_whatsapp, detalle, monto, imagen_url, creado_en'
const no = (mensaje, status) => NextResponse.json({ ok: false, mensaje }, status ? { status } : undefined)
const esPdf = u => /\.pdf(\?|$)/i.test(u || '')
const dias = (a, b) => Math.abs(Date.parse(String(a).slice(0, 10)) - Date.parse(String(b).slice(0, 10))) / 864e5

// GET              → las transferencias de WhatsApp que siguen sin aplicarse, de
//                    cualquier entrega, con las cuentas de quien las mandó.
// GET ?aplicadas=1 → las últimas 150 ya aplicadas, para consultar.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return no('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  try {
    if (new URL(req.url).searchParams.get('aplicadas') === '1') return NextResponse.json({ ok: true, aplicadas: await aplicadas(supabase) })

    // Abiertas, más las "resueltas" que por lo que sea no tienen pago: ese
    // dinero no puede quedar invisible. Todo paginado: ya pasan de mil.
    const q = campos => supabase.from('pendientes').select(campos).eq('tipo', 'comprobante')
    const [abiertas, cerradas, conPago, clientes] = await Promise.all([
      traerTodo((a, b) => q(CAMPOS).in('estado', ['nuevo', 'visto']).order('creado_en', { ascending: false }).order('id').range(a, b)),
      traerTodo((a, b) => q('id').eq('estado', 'resuelto').order('id').range(a, b)),
      traerTodo((a, b) => supabase.from('pagos').select('pendiente_id').not('pendiente_id', 'is', null).order('id').range(a, b)),
      traerTodo((a, b) => supabase.from('clientes').select('id, nombre, telefono').neq('rol', 'admin').order('id').range(a, b)),
    ])
    const ya = new Set(conPago.map(p => p.pendiente_id))
    const perdidas = await porPartes(cerradas.map(c => c.id).filter(id => !ya.has(id)), g => q(CAMPOS).in('id', g).order('id'))
    const filas = [...abiertas.filter(c => !ya.has(c.id)), ...perdidas]

    // Si el teléfono no estaba ligado al llegar, se busca ahora.
    const porId = Object.fromEntries(clientes.map(c => [c.id, c]))
    const porTel = Object.fromEntries(clientes.map(c => [a10Digitos(c.telefono || ''), c]).filter(([t]) => t))
    const de = c => porId[c.cliente_id] || porTel[a10Digitos(c.telefono_whatsapp || '') || '-'] || null
    const ids = unicos(filas.map(c => de(c)?.id))
    const [firmadas, { cuentas, pagos }] = await Promise.all([
      urlsFirmadas(supabase, filas.map(c => c.imagen_url), 3600),
      ids.length ? leerCuentas(supabase, { clientes: ids }) : { cuentas: {}, pagos: [] },
    ])

    const lista = filas.map(c => {
      const cliente = de(c), f = leerFecha(c.detalle, c.creado_en), { persona, banco } = leerDestino(c.detalle), d = c.detalle || {}
      const monto = c.monto == null ? null : Number(c.monto)
      // Un pago suyo igual, a tres días o menos: puede ser el mismo dinero
      // capturado por otro lado. Primero el que todavía no tiene comprobante.
      const igual = cliente && monto ? pagos.filter(p => p.cliente_id === cliente.id && Number(p.monto) === monto && (dias(p.creado_en, c.creado_en) <= 3 || dias(p.creado_en, f.fecha) <= 3))
        .sort((a, b) => !!a.pendiente_id - !!b.pendiente_id)[0] : null
      return {
        id: c.id, monto, cliente, wa: { nombre: c.nombre_whatsapp || '', telefono: a10Digitos(c.telefono_whatsapp || '') || c.telefono_whatsapp },
        llego: c.creado_en, ...f, cuenta: persona && banco ? `${persona.clave}|${banco.clave}` : '', persona: persona?.clave || null, banco: banco?.clave || null,
        ajena: destinoAjeno(d), ordenante: d.ordenante || null, referencia: d.referencia || null,
        foto: !c.imagen_url ? null : c.imagen_url.startsWith('http') ? c.imagen_url : firmadas[c.imagen_url] || null, pdf: esPdf(c.imagen_url),
        repetida: igual ? { id: igual.id, monto: Number(igual.monto), fecha: igual.creado_en, metodo: igual.metodo, ligado: !!igual.pendiente_id } : null,
        porLeer: porLeer(c),
      }
    }).sort((a, b) => `${b.fecha}${b.hora || ''}`.localeCompare(`${a.fecha}${a.hora || ''}`))

    // La misma foto mandada dos veces: se marca la que llegó después.
    for (const t of lista) {
      t.gemela = !!t.cliente && lista.some(x => x !== t && x.cliente?.id === t.cliente.id && x.monto === t.monto && (x.llego < t.llego || (x.llego === t.llego && x.id < t.id))
        && ((t.referencia && x.referencia === t.referencia) || (t.leida && x.leida && t.hora && x.fecha === t.fecha && x.hora === t.hora)))
    }
    return NextResponse.json({ ok: true, transferencias: lista, cuentas: Object.fromEntries(Object.entries(cuentas).map(([k, l]) => [k, l.map(({ pagos: _, ...c }) => c)])) })
  } catch (e) {
    console.error('[anticipos/transferencias]', e.message)
    return no('No se pudieron leer las transferencias')
  }
}

async function aplicadas(supabase) {
  const { data, error } = await supabase.from('pendientes').select(`${CAMPOS}, resuelto_en, resuelto:clientes!pendientes_resuelto_por_fkey(nombre)`)
    .eq('tipo', 'comprobante').eq('estado', 'resuelto').order('resuelto_en', { ascending: false, nullsFirst: false }).limit(150)
  if (error) throw new Error(error.message)
  const pagos = await porPartes(data.map(c => c.id), g => supabase.from('pagos').select('id, pendiente_id, cliente_id, entrega_id, apartado_id, monto').in('pendiente_id', g).order('id'))
  const [quienes, entregas, apartados, firmadas] = await Promise.all([
    porPartes(unicos(pagos.map(p => p.cliente_id)), g => supabase.from('clientes').select('id, nombre').in('id', g).order('id')),
    porPartes(unicos(pagos.map(p => p.entrega_id)), g => supabase.from('entregas').select('id, fecha_entrega').in('id', g).order('id')),
    porPartes(unicos(pagos.map(p => p.apartado_id)), g => supabase.from('apartados_tienda').select('id, nombre_producto').in('id', g).order('id')),
    urlsFirmadas(supabase, data.map(c => c.imagen_url), 3600),
  ])
  const nombre = Object.fromEntries(quienes.map(c => [c.id, c.nombre])), fecha = Object.fromEntries(entregas.map(e => [e.id, e.fecha_entrega])), art = Object.fromEntries(apartados.map(a => [a.id, a.nombre_producto]))
  return data.map(c => {
    const suyos = pagos.filter(p => p.pendiente_id === c.id), { persona, banco } = leerDestino(c.detalle)
    return {
      id: c.id, ...leerFecha(c.detalle, c.creado_en), monto: suyos.length ? suyos.reduce((s, p) => s + Number(p.monto), 0) : Number(c.monto) || 0,
      nombre: nombre[suyos[0]?.cliente_id] || c.nombre_whatsapp || 'Sin nombre', persona: persona?.clave || null, banco: banco?.clave || null,
      destinos: suyos.map(p => ({ entrega: fecha[p.entrega_id] || null, apartado: art[p.apartado_id] || null, monto: Number(p.monto) })),
      aplicada: c.resuelto_en, por: c.resuelto?.nombre || null,
      foto: !c.imagen_url ? null : c.imagen_url.startsWith('http') ? c.imagen_url : firmadas[c.imagen_url] || null,
    }
  })
}

// Decir a mano a qué cuenta llegó, cuando en la foto no se lee.
// body: { id, cuenta: 'andrea|bbva' }
export async function PATCH(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return no('Solo admin', 403)
  const { id, cuenta } = await req.json()
  if (!id || !OPCIONES_CUENTA.includes(cuenta)) return no('Elige una cuenta de la lista')
  const supabase = supabaseConSesion(sesion)
  const { data, error } = await supabase.from('pendientes').select('detalle').eq('id', id).eq('tipo', 'comprobante').maybeSingle()
  if (error || !data) return no('Ese comprobante no existe')
  const detalle = { ...(data.detalle || {}), destino_leido: { ...(data.detalle?.destino_leido || {}), a_mano: cuenta } }
  const r = await supabase.from('pendientes').update({ detalle }).eq('id', id)
  return r.error ? no(r.error.message) : NextResponse.json({ ok: true })
}
