import { NextResponse } from 'next/server'
import { traerTodo } from '@/lib/traerTodo'
import { requerirStaff, requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import {
  UMBRAL_DESCUENTO_PCT, UMBRAL_DESCUENTO_MONTO,
} from '@/lib/pos/tiendaUtils'
import {
  DIAS_PARA_LIBERAR, TIPO_ANTICIPO_TIENDA, totalApartado, anticipadoApartado,
} from '@/lib/pos/apartadosUtils'

const METODOS = ['Efectivo', 'Transferencia', 'Terminal']

// Hora de Hermosillo en el formato que guarda la base (timestamp sin zona).
function horaLocal() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Hermosillo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(new Date()).replace(' ', 'T')
}
const CAMPOS = 'id, cliente_id, producto_id, nombre_producto, categoria, cantidad, precio_catalogo, precio_unitario, costo_unitario, autorizado_por, estado, creado_en, entregado_en, liberado_en'

// GET /api/apartados?cliente_id=…        → apartados del cliente (por defecto solo los que siguen apartados)
// GET /api/apartados?cliente_id=…&todos=1 → con entregados y liberados
// GET /api/apartados?historial=1          → entregados y liberados de todos los clientes (solo admin)
// GET /api/apartados?resumen=1            → todos los apartados vivos, con nombre de cliente y aviso de 30 días
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { searchParams } = new URL(req.url)
  const clienteId = searchParams.get('cliente_id')
  const todos = searchParams.get('todos') === '1'
  if (searchParams.get('historial') === '1') {
    // Trae a todos los clientes con su dinero: solo admin.
    if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'Solo admin' }, { status: 403 })
    return historial(supabase)
  }

  let q = supabase.from('apartados_tienda').select(CAMPOS + ', clientes!apartados_tienda_cliente_id_fkey(nombre), productos_tienda!apartados_tienda_producto_id_fkey(imagen_url)').order('creado_en', { ascending: true })
  if (clienteId) q = q.eq('cliente_id', clienteId)
  if (!todos) q = q.eq('estado', 'apartado')
  const { data: apartados, error } = await q
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  const ids = (apartados || []).map(a => a.id)
  let pagos = []
  if (ids.length) {
    const { data } = await supabase.from('pagos').select('id, apartado_id, monto, metodo, creado_en').neq('tipo', 'Envío').in('apartado_id', ids).order('creado_en')
    pagos = data || []
  }
  const lista = (apartados || []).map(a => ({
    ...a,
    cliente_nombre: a.clientes?.nombre || '',
    imagen_url: a.productos_tienda?.imagen_url || null,
    total: totalApartado(a),
    anticipado: anticipadoApartado(a, pagos),
    anticipos: pagos.filter(p => p.apartado_id === a.id),
  }))
  return NextResponse.json({ ok: true, apartados: lista, dias_para_liberar: DIAS_PARA_LIBERAR })
}

// Lo que ya se entregó o regresó a la tienda, con cada pago y su método. Se
// lee paginado y con los ids por lotes: crece siempre y nunca debe cortarse.
async function historial(supabase) {
  try {
    const apartados = await traerTodo((a, b) => supabase.from('apartados_tienda')
      .select('id, cliente_id, nombre_producto, categoria, cantidad, precio_unitario, estado, creado_en, entregado_en, liberado_en, clientes!apartados_tienda_cliente_id_fkey(nombre), productos_tienda!apartados_tienda_producto_id_fkey(imagen_url)')
      .in('estado', ['entregado', 'liberado']).order('creado_en').order('id').range(a, b))
    const porApartado = {}
    for (let i = 0; i < apartados.length; i += 100) {
      const ids = apartados.slice(i, i + 100).map(a => a.id)
      const pagos = await traerTodo((a, b) => supabase.from('pagos')
        .select('id, apartado_id, monto, metodo, tipo, creado_en')
        .neq('tipo', 'Envío').in('apartado_id', ids).order('creado_en').order('id').range(a, b))
      for (const p of pagos) (porApartado[p.apartado_id] ||= []).push(p)
    }
    return NextResponse.json({ ok: true, apartados: apartados.map(({ clientes, productos_tienda, ...a }) => {
      const anticipos = porApartado[a.id] || []
      return {
        ...a, cliente_nombre: clientes?.nombre || '', imagen_url: productos_tienda?.imagen_url || null,
        total: totalApartado(a), anticipado: anticipadoApartado(a, anticipos), anticipos,
      }
    }) })
  } catch (e) {
    console.error('[apartados historial]', e?.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudo cargar el historial' })
  }
}

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const body = await req.json()
  const { accion } = body

  // ── Apartar un producto del catálogo para un cliente ─────────────────────
  if (accion === 'apartar') {
    const { cliente_id, producto_id, autorizado_por } = body
    const cantidad = Math.floor(Number(body.cantidad) || 0)
    if (!cliente_id || !producto_id || cantidad <= 0) {
      return NextResponse.json({ ok: false, mensaje: 'Faltan cliente, producto o cantidad' })
    }
    const { data: prod } = await supabase.from('productos_tienda').select('id, precio_venta').eq('id', producto_id).maybeSingle()
    if (!prod) return NextResponse.json({ ok: false, mensaje: 'El producto no existe' })
    const catalogo = Number(prod.precio_venta) || 0
    const precio = body.precio === '' || body.precio == null ? catalogo : Number(body.precio)
    if (!(precio >= 0)) return NextResponse.json({ ok: false, mensaje: 'El precio no es válido' })

    // Mismas reglas que el POS: un remate grande necesita quién lo autoriza.
    const descuentoTotal = Math.max(0, (catalogo - precio) * cantidad)
    const base = catalogo * cantidad
    const pct = base > 0 ? descuentoTotal / base : 0
    const esGrande = descuentoTotal > UMBRAL_DESCUENTO_MONTO || pct > UMBRAL_DESCUENTO_PCT
    if (esGrande && !String(autorizado_por || '').trim()) {
      return NextResponse.json({
        ok: false, requiereAutorizacionDescuento: true,
        mensaje: 'Este remate es grande (más de 20% o más de $200). Escribe quién lo autoriza.',
      }, { status: 409 })
    }

    const { data: id, error } = await supabase.rpc('apartar_producto', {
      p_cliente: cliente_id, p_producto: producto_id, p_cantidad: cantidad,
      p_precio: precio, p_autorizado: esGrande ? autorizado_por : null, p_por: sesion.id,
    })
    if (error) return NextResponse.json({ ok: false, mensaje: error.message.replace(/^.*?:\s*/, '') })
    return NextResponse.json({ ok: true, id })
  }

  // ── Anticipo de tienda: dinero que el cliente deja por un artículo ───────
  if (accion === 'anticipo') {
    const { apartado_id, metodo, pendiente_id, creado_en, confirmar_duplicado } = body
    const monto = Number(body.monto)
    if (!apartado_id || !(monto > 0)) return NextResponse.json({ ok: false, mensaje: 'Faltan el artículo o el monto' })
    if (!METODOS.includes(metodo)) return NextResponse.json({ ok: false, mensaje: 'Elige cómo pagó' })

    const { data: a } = await supabase.from('apartados_tienda').select(CAMPOS).eq('id', apartado_id).maybeSingle()
    if (!a) return NextResponse.json({ ok: false, mensaje: 'El artículo no existe' })
    if (a.estado !== 'apartado') return NextResponse.json({ ok: false, mensaje: `Este artículo ya está ${a.estado}` })

    const { data: previos } = await supabase.from('pagos').select('apartado_id, monto, creado_en').neq('tipo', 'Envío').eq('apartado_id', apartado_id)
    const ya = anticipadoApartado(a, previos || [])
    const total = totalApartado(a)
    if (ya + monto > total + 0.01) {
      return NextResponse.json({ ok: false, mensaje: `El anticipo pasa del total del artículo. Todavía faltan $${(total - ya).toLocaleString('es-MX')}.` })
    }
    // `confirmar_duplicado` solo lo manda Anticipos (false y luego true). Las
    // demás pantallas no lo mandan y siguen igual que siempre.
    if (confirmar_duplicado === false) {
      const dia = String(creado_en || horaLocal()).slice(0, 10)
      if ((previos || []).some(p => Number(p.monto) === monto && String(p.creado_en).slice(0, 10) === dia)) {
        return NextResponse.json({
          ok: false, requiere_confirmacion: true,
          mensaje: `Este artículo ya tiene un anticipo de $${monto.toLocaleString('es-MX')} el mismo día. Confirma si de verdad son dos abonos distintos.`,
        })
      }
    }
    const { data, error } = await supabase.from('pagos').insert({
      cliente_id: a.cliente_id, entrega_id: null, apartado_id: a.id,
      monto, metodo, tipo: TIPO_ANTICIPO_TIENDA, vendedor_id: sesion.id,
      ...(pendiente_id ? { pendiente_id } : {}), ...(creado_en ? { creado_en } : {}),
    }).select('id').single()
    if (error) return NextResponse.json({ ok: false, mensaje: error.message })
    // Si nace de un comprobante de WhatsApp, se cierra aquí mismo (igual que
    // en /api/anticipos): nunca son dos acciones separadas.
    if (pendiente_id) {
      await supabase.from('pendientes')
        .update({ estado: 'resuelto', resuelto_por: sesion.id, resuelto_en: new Date().toISOString() })
        .eq('id', pendiente_id)
    }
    return NextResponse.json({ ok: true, id: data.id })
  }

  // ── Quitar: staff, solo si no hay dinero de por medio ────────────────────
  if (accion === 'quitar') {
    const { apartado_id } = body
    const { count } = await supabase.from('pagos').select('id', { count: 'exact', head: true }).eq('apartado_id', apartado_id)
    if ((count || 0) > 0) {
      return NextResponse.json({ ok: false, mensaje: 'Este artículo ya tiene anticipo. Solo el admin puede liberarlo.' })
    }
    const { error } = await supabase.rpc('liberar_apartado', { p_id: apartado_id, p_por: sesion.id })
    if (error) return NextResponse.json({ ok: false, mensaje: error.message.replace(/^.*?:\s*/, '') })
    return NextResponse.json({ ok: true })
  }

  // ── Liberar: solo admin. El stock regresa; el anticipo se queda como utilidad ──
  if (accion === 'liberar') {
    if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'Solo el admin libera apartados' }, { status: 403 })
    const { apartado_id } = body
    const { data: pagos } = await supabase.from('pagos').select('monto').eq('apartado_id', apartado_id)
    const retenido = (pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0)
    const { error } = await supabase.rpc('liberar_apartado', { p_id: apartado_id, p_por: sesion.id })
    if (error) return NextResponse.json({ ok: false, mensaje: error.message.replace(/^.*?:\s*/, '') })
    return NextResponse.json({ ok: true, retenido })
  }

  // ── Aplicar anticipos de entrega que sobran a un apartado ─────────────
  // En un domicilio, los anticipos del cliente se dejan en sus entregas. Si
  // una entrega tiene pagado más de lo que vale (el cliente dejó para todo,
  // apartado incluido), lo que sobra se pasa a este apartado hasta cubrir su
  // saldo. El anticipo se parte en dos filas con su misma fecha, método y
  // quien lo recibió: la suma de pagos no cambia y la caja de ese día tampoco.
  // Caso real 29 dic 2026: Rocío Sandoval, $1,300 de anticipos en la entrega
  // y el domicilio no cerraba porque la bolsa "debía" $500.
  // body: { apartado_id, entrega_ids: [...] }  → { ok, saldo }
  if (accion === 'aplicar_anticipos') {
    const { apartado_id } = body
    const entregaIds = Array.isArray(body.entrega_ids) ? body.entrega_ids.filter(Boolean) : []
    const { data: a } = await supabase.from('apartados_tienda')
      .select('id, cliente_id, cantidad, precio_unitario, estado').eq('id', apartado_id).maybeSingle()
    if (!a) return NextResponse.json({ ok: false, mensaje: 'El apartado no existe' })
    if (a.estado !== 'apartado') return NextResponse.json({ ok: true, saldo: 0 })
    const { data: ya } = await supabase.from('pagos').select('monto').eq('apartado_id', a.id).neq('tipo', 'Envío')
    let saldo = Math.round((totalApartado(a) - (ya || []).reduce((s, p) => s + (Number(p.monto) || 0), 0)) * 100) / 100
    for (const entregaId of entregaIds) {
      if (saldo <= 0.5) break
      const [{ data: peds }, { data: pags }] = await Promise.all([
        supabase.from('pedidos').select('precio_venta')
          .eq('cliente_id', a.cliente_id).eq('entrega_id', entregaId).eq('pendiente_aprobacion', false)
          .not('estado', 'in', '("Cancelado","no_llego","pendiente","descartado")'),
        supabase.from('pagos').select('*')
          .eq('cliente_id', a.cliente_id).eq('entrega_id', entregaId).not('tipo', 'in', '("Envío","Envío Foráneo")')
          .order('creado_en', { ascending: false }),
      ])
      const valor = (peds || []).reduce((s, p) => s + (Number(p.precio_venta) || 0), 0)
      const pagado = (pags || []).reduce((s, p) => s + (Number(p.monto) || 0), 0)
      let sobra = Math.round((pagado - valor) * 100) / 100
      // Solo se mueven anticipos (no liquidaciones), del más nuevo al más viejo.
      for (const p of (pags || []).filter(x => x.tipo === 'Anticipo')) {
        if (sobra <= 0.5 || saldo <= 0.5) break
        const monto = Number(p.monto) || 0
        const usar = Math.min(monto, sobra, saldo)
        if (usar <= 0) continue
        if (usar >= monto - 0.001) {
          const { error } = await supabase.from('pagos')
            .update({ entrega_id: null, apartado_id: a.id, tipo: TIPO_ANTICIPO_TIENDA }).eq('id', p.id)
          if (error) return NextResponse.json({ ok: false, mensaje: error.message })
        } else {
          const { error: e1 } = await supabase.from('pagos').update({ monto: Math.round((monto - usar) * 100) / 100 }).eq('id', p.id)
          if (e1) return NextResponse.json({ ok: false, mensaje: e1.message })
          const { error: e2 } = await supabase.from('pagos').insert({
            cliente_id: p.cliente_id, entrega_id: null, apartado_id: a.id, tipo: TIPO_ANTICIPO_TIENDA,
            monto: usar, metodo: p.metodo, creado_en: p.creado_en, vendedor_id: p.vendedor_id,
            transaccion_id: p.transaccion_id || null,
          })
          if (e2) return NextResponse.json({ ok: false, mensaje: e2.message })
        }
        sobra -= usar
        saldo = Math.round((saldo - usar) * 100) / 100
      }
    }
    return NextResponse.json({ ok: true, saldo: Math.max(0, saldo) })
  }

  // ── Entregar: el apartado ya está pagado completo (anticipos + cobro) ──
  // Lo usa el cobro a domicilio después de registrar el pago. Se revisa en la
  // base que el dinero alcance: si no, no se entrega. Nace su venta en
  // ventas_tienda (el stock ya había bajado al apartar).
  if (accion === 'entregar') {
    const { apartado_id } = body
    const { data: a } = await supabase.from('apartados_tienda')
      .select('id, cliente_id, producto_id, nombre_producto, categoria, cantidad, precio_unitario, costo_unitario, estado')
      .eq('id', apartado_id).maybeSingle()
    if (!a) return NextResponse.json({ ok: false, mensaje: 'El apartado no existe' })
    if (a.estado === 'entregado') return NextResponse.json({ ok: true, ya: true })
    if (a.estado !== 'apartado') return NextResponse.json({ ok: false, mensaje: `Este artículo ya está ${a.estado}` })
    const { data: pagos } = await supabase.from('pagos').select('id, monto, tipo, creado_en')
      .eq('apartado_id', a.id).order('creado_en')
    const pagado = (pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0)
    const total = totalApartado(a)
    if (pagado < total - 0.5) {
      return NextResponse.json({ ok: false, mensaje: `Al apartado "${a.nombre_producto}" le faltan $${(total - pagado).toLocaleString('es-MX')} por pagar.` })
    }
    const liq = (pagos || []).filter(p => p.tipo === 'Venta Liquidación')
    const pagoId = (liq.at(-1) || (pagos || []).at(-1))?.id || null
    const { error } = await supabase.from('apartados_tienda')
      .update({ estado: 'entregado', entregado_en: horaLocal(), pago_id: pagoId })
      .eq('id', a.id).eq('estado', 'apartado')
    if (error) return NextResponse.json({ ok: false, mensaje: error.message })
    const venta = {
      pago_id: pagoId, producto_id: a.producto_id, nombre_producto: a.nombre_producto, categoria: a.categoria,
      cantidad: a.cantidad, precio_unitario: Number(a.precio_unitario) || 0, costo_unitario: a.costo_unitario,
      origen: 'catalogo', descuento_valor: 0, vendedor_id: sesion.id,
    }
    if (liq.length > 1) venta.pago_id_2 = liq.at(-2).id
    await supabase.from('ventas_tienda').insert(venta)
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ ok: false, mensaje: 'Acción desconocida' }, { status: 400 })
}
