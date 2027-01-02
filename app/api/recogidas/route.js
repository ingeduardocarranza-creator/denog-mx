import { NextResponse } from 'next/server'
import { esDueno, requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { armarBultos, avisar, conMarcas, VIVAS } from '@/lib/recogidas/servidor'
import { fechaLocal, horaValida } from '@/lib/recogidas/horario'
import { a10Digitos } from '@/lib/whatsapp/telefono'

export const dynamic = 'force-dynamic'
const no = (mensaje, status = 400) => NextResponse.json({ ok: false, mensaje }, { status })
const CAMPOS = 'id, cliente_id, fecha, llega_en, estado, lugar, marcas, recoge_otro, visto_en, llego_en, version, clientes(nombre, telefono)'

const fila = (r, grupos, conGrupos) => {
  const m = conMarcas(grupos || [], r.marcas)
  const { marcas, clientes, ...resto } = r
  return { ...resto, nombre: clientes?.nombre || 'Cliente', telefono: clientes?.telefono || '', vencida: r.fecha !== fechaLocal(), ...m.resumen, ...(conGrupos ? { grupos: m.grupos } : {}) }
}

// Lo que un comprobante mandado por WhatsApp dice que pagó y nadie ha aplicado.
// Solo el monto, para que el colaborador sepa que existe: verlo y aplicarlo
// sigue siendo del dueño (/api/cobro/transferencias).
async function transferencia(supabase, clienteId) {
  const { data: c } = await supabase.from('clientes').select('telefono').eq('id', clienteId).maybeSingle()
  const tel = a10Digitos(c?.telefono || '')
  const { data } = await supabase.from('pendientes').select('id, monto, cliente_id, telefono_whatsapp').eq('tipo', 'comprobante')
    .in('estado', ['nuevo', 'visto', 'resuelto']).or(`cliente_id.eq.${clienteId}${tel.length === 10 ? `,and(cliente_id.is.null,telefono_whatsapp.ilike.*${tel})` : ''}`)
  if (!data?.length) return null
  const { data: pagos, error } = await supabase.from('pagos').select('pendiente_id').in('pendiente_id', data.map((x) => x.id))
  if (error) return null
  const ya = new Set((pagos || []).map((p) => p.pendiente_id)), l = data.filter((x) => !ya.has(x.id))
  return l.length ? { cuantas: l.length, monto: l.reduce((n, x) => n + (Number(x.monto) || 0), 0) } : null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Sin parámetros: la lista para el punto de venta (se consulta cada pocos segundos).
// ?id=: una con fotos.  ?pase=: de quién es un permiso.  ?transferencia=: cliente.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return no('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  const q = new URL(req.url).searchParams
  try {
    if (q.has('pase')) {
      const codigo = String(q.get('pase')).toUpperCase().replace(/[^A-Z0-9]/g, '')
      const { data: r, error } = await supabase.from('recogidas').select('cliente_id, estado, fecha').eq('pase_codigo', codigo).maybeSingle()
      if (error) throw new Error(error.message)
      if (r?.estado === 'entregado') return no('Ese permiso ya se usó: el pedido ya se entregó.', 409)
      if (!r || r.estado === 'cancelado' || r.fecha !== fechaLocal()) return no('Ese permiso ya no sirve. Pide que el cliente mande uno nuevo.', 409)
      return NextResponse.json({ ok: true, cliente_id: r.cliente_id })
    }
    if (q.has('transferencia')) {
      if (!UUID.test(q.get('transferencia'))) return no('Cliente no válido')
      return NextResponse.json({ ok: true, transferencia: esDueno(sesion) ? null : await transferencia(supabase, q.get('transferencia')) })
    }
    let c = supabase.from('recogidas').select(CAMPOS).in('estado', VIVAS)
    if (q.has('id')) c = c.eq('id', q.get('id'))
    const { data, error } = await c.order('llega_en', { ascending: true })
    if (error) throw new Error(error.message)
    const bultos = await armarBultos(supabase, data.map((r) => r.cliente_id), { fotos: q.has('id') })
    const lista = data.map((r) => fila(r, bultos[r.cliente_id], q.has('id')))
    if (q.has('id')) return lista[0] ? NextResponse.json({ ok: true, recogida: lista[0] }) : no('Ese pedido ya se entregó o se canceló.', 404)
    return NextResponse.json({ ok: true, recogidas: lista })
  } catch (e) {
    console.error('[recogidas]', e.message)
    return no('No se pudo consultar', 500)
  }
}

// El cliente avisó por WhatsApp o por teléfono: lo anota el equipo.
export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return no('No autorizado', 401)
  const { cliente_id, llega_en } = await req.json().catch(() => ({}))
  if (!UUID.test(cliente_id || '')) return no('Elige al cliente')
  if (!horaValida(llega_en)) return no('Esa hora ya no está disponible. Elige otra.')
  try {
    const r = await avisar(supabaseConSesion(sesion), { clienteId: cliente_id, llegaEn: new Date(llega_en).toISOString(), agregoId: sesion.id })
    return r.ok ? NextResponse.json({ ok: true, id: r.recogida.id }) : no(r.mensaje, 409)
  } catch (e) {
    console.error('[recogidas]', e.message)
    return no('No se pudo guardar. Intenta otra vez.', 500)
  }
}

// { id, accion: 'visto' | 'marcar' | 'lugar' | 'listo' | 'reabrir' | 'quitar' }
// Preparar nunca cobra ni marca nada como Entregado: eso solo pasa en la caja.
export async function PATCH(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return no('No autorizado', 401)
  const supabase = supabaseConSesion(sesion)
  const { id, accion, bulto, valor, lugar } = await req.json().catch(() => ({}))
  if (!UUID.test(id || '')) return no('Falta el pedido')
  try {
    // Dos personas pueden estar marcando a la vez: si alguien guardó entre que se
    // leyó y se escribe, se vuelve a leer en vez de borrarle su marca.
    for (let intento = 0; intento < 4; intento++) {
      const { data: r, error } = await supabase.from('recogidas').select(CAMPOS).eq('id', id).in('estado', VIVAS).maybeSingle()
      if (error) throw new Error(error.message)
      if (!r) return no('Ese pedido ya se entregó o se canceló.', 409)
      const grupos = (await armarBultos(supabase, [r.cliente_id], { fotos: false }))[r.cliente_id]
      const { grupos: g, resumen } = conMarcas(grupos, r.marcas)
      const ahora = new Date().toISOString()
      let campos
      if (accion === 'visto') campos = r.visto_en ? null : { visto_en: ahora, estado: r.estado === 'avisado' ? 'preparando' : r.estado }
      else if (accion === 'marcar') {
        const b = g.flatMap((x) => x.bultos).find((x) => x.id === bulto)
        if (!b) return no('Eso ya no está en su pedido. Vuelve a abrirlo.', 409)
        if (!['ok', 'no', null].includes(valor)) return no('Marca no válida')
        const marcas = { ...r.marcas }
        if (valor) marcas[bulto] = { e: valor, n: b.piezas }
        else delete marcas[bulto]
        // Se quitó o se agregó algo después de avisar: deja de estar listo.
        campos = { marcas, visto_en: r.visto_en || ahora, estado: r.estado === 'listo' && valor ? 'listo' : 'preparando' }
      } else if (accion === 'lugar') {
        if (!Number.isInteger(lugar) || lugar < 1 || lugar > 6) return no('Lugar no válido')
        campos = { lugar, estado: r.estado === 'avisado' ? 'preparando' : r.estado }
      } else if (accion === 'listo') {
        if (resumen.falta) return no('Todavía falta traer algo.', 409)
        if (!resumen.aqui) return no('No hay nada en el mostrador para entregar.', 409)
        if (!r.lugar) return no('Elige en qué lugar lo pusiste.', 409)
        campos = { estado: 'listo', listo_en: ahora, preparo_id: sesion.id }
      } else if (accion === 'reabrir') campos = { estado: 'preparando', listo_en: null }
      else if (accion === 'quitar') campos = { estado: 'cancelado', pase_token: null, pase_codigo: null }
      else return no('Acción no válida')
      if (!campos) return NextResponse.json({ ok: true, recogida: fila(r, grupos) })

      const u = await supabase.from('recogidas').update({ ...campos, version: r.version + 1 }).eq('id', id).eq('version', r.version).in('estado', VIVAS).select(CAMPOS).maybeSingle()
      if (u.error?.code === '23505') return no(`El lugar ${lugar} ya está ocupado. Elige otro.`, 409)
      if (u.error) throw new Error(u.error.message)
      if (u.data) return NextResponse.json({ ok: true, recogida: fila(u.data, grupos) })
    }
    return no('Alguien más lo está cambiando. Intenta otra vez.', 409)
  } catch (e) {
    console.error('[recogidas]', e.message)
    return no('No se pudo guardar. Intenta otra vez.', 500)
  }
}
