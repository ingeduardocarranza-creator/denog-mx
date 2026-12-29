import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { traerTodo } from '@/lib/traerTodo'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { a10Digitos } from '@/lib/whatsapp/telefono'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// Estados de pedido que no cuentan para lo que el cliente debe de esa entrega.
// 'no_llego' = artículo sin llegar; 'pendiente' = pausado a mano en Empacado.
// Mismo criterio que el punto de venta y el estado de cuenta: mientras estén
// en alguno de estos estados no suman al total ni a lo que se espera de
// anticipo; en cuanto cambian a "llegó" (comprado/camino/listo) entran solos.
const NO_COBRABLES = ['cancelado', 'no_llego', 'pendiente']

// Devuelve todo lo que necesita la sesión de captura de una entrega:
//
//   1. roster  — la lista alfabética de quienes compraron en esa entrega,
//                con lo que compraron, lo que ya abonaron y su saldo. Es el
//                orden real de trabajo: se va uno por uno.
//   2. bandeja — comprobantes de WhatsApp que todavía no se convirtieron en
//                pago, cada uno con el cliente y la entrega que el sistema
//                propone. Incluye los que alguien marcó "resuelto" sin haber
//                registrado el pago (el bug histórico), para poder repararlos.
//   3. cuadre  — el cierre: vendido, cobrado, saldo y comprobantes sin aplicar.
export async function GET(req) {
  // Solo admin: esta pantalla muestra el dinero completo de una entrega.
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const entrega_id = searchParams.get('entrega_id')
  if (!entrega_id) return NextResponse.json({ ok: false, mensaje: 'entrega_id requerido' })

  const [entregaRes, pedidosRes, pagosRes, clientesRes, domiciliosRes, enviosForaneosRes, compRes] = await Promise.all([
    supabase.from('entregas').select('id, fecha_entrega, nota, estado').eq('id', entrega_id).single(),

    // Paginado: una entrega ya trae 682 pedidos y va creciendo. Al pasar de
    // 1000, PostgREST corta sin avisar y esta pantalla —que es la cuenta de
    // cada cliente— empezaría a esconder mercancía en silencio.
    traerTodo((a, b) => supabase.from('pedidos')
      .select('id, cliente_id, descripcion, precio_venta, cantidad, estado, entregado_en')
      .eq('entrega_id', entrega_id)
      // Borradores de WhatsApp y descartados no son mercancía.
      .eq('pendiente_aprobacion', false)
      .neq('estado', 'descartado')
      .range(a, b)).then(data => ({ data })),

    // Aquí SÍ entran los pagos de envío. Esta pantalla muestra la cuenta
    // COMPLETA del cliente, no solo la mercancía: si pagó $370 por $300 de
    // producto más $70 de domicilio, tiene que verse que quedó en ceros.
    // (En el POS es al revés: ahí el envío se excluye porque el domicilio no
    // se cobra en el mostrador. Son dos preguntas distintas: "cuánto debe en
    // total" contra "cuánto le cobro aquí".)
    traerTodo((a, b) => supabase.from('pagos')
      .select('id, cliente_id, monto, metodo, tipo, creado_en, pendiente_id')
      .eq('entrega_id', entrega_id)
      .order('creado_en', { ascending: true })
      .range(a, b)).then(data => ({ data })),

    supabase.from('clientes').select('id, nombre, telefono').neq('rol', 'admin'),

    // Domicilios de esta entrega. El costo de envío es parte de lo que el
    // cliente debe, aunque no sea mercancía. Sin esto, quien pagó su envío
    // aparecía con saldo A FAVOR por el monto exacto del envío.
    supabase.from('domicilios')
      .select('id, cliente_id, costo_envio, entrega_ids, estado')
      .neq('estado', 'cancelado'),

    // Envíos foráneos (paquetería dentro del país). Mismo principio que
    // domicilios: el costo es parte de lo que el cliente debe aunque no sea
    // mercancía. Solo cuenta si ya se aprobó -- un borrador todavía no es un
    // compromiso de cobro. Ver claude/envios-foraneos-plan.md.
    supabase.from('envios_foraneos')
      .select('id, cliente_id, costo_envio, entrega_ids, estado')
      .in('estado', ['aprobado', 'notificado']),

    // Bandeja: comprobantes abiertos + los resueltos que nunca generaron pago.
    // Paginado: los 'resuelto' se acumulan y la consulta ya pasó de 1000
    // renglones (1,009 el 10 dic 2026). Como va en orden ascendente, PostgREST
    // cortaba justo los MÁS NUEVOS: la transferencia de Jared Sánchez de las
    // 9:12 am existía en la base pero no salía en la bandeja ni en su renglón.
    // El 'id' como segundo orden hace estable la paginación.
    traerTodo((a, b) => supabase.from('pendientes')
      .select('id, estado, cliente_id, telefono_whatsapp, nombre_whatsapp, resumen, detalle, monto, monto_no_coincide, imagen_url, creado_en, resuelto_en')
      .eq('tipo', 'comprobante')
      .in('estado', ['nuevo', 'visto', 'resuelto'])
      .order('creado_en', { ascending: true })
      .order('id', { ascending: true })
      .range(a, b)).then(data => ({ data })),
  ])

  if (entregaRes.error) return NextResponse.json({ ok: false, mensaje: entregaRes.error.message })

  const pedidos = pedidosRes.data || []
  const pagos = pagosRes.data || []
  // El envío se cobra UNA vez por domicilio, no una por cada entrega que ese
  // domicilio lleve. Cuando cubre varias, el cobro lo carga a la PRIMERA
  // (entrega_ids[0], tanto en el admin como en el POS), así que aquí se cuenta
  // en esa misma. Contarlo en todas hacía que el cliente apareciera debiendo
  // el envío otra vez en las demás — le pasó a Yulissa Gutiérrez, que salía
  // con $50 parciales en la del 5 de septiembre teniendo su envío pagado en
  // Veranito 2.0. Hay 13 domicilios con más de una entrega.
  const envioPorCliente = {}
  for (const d of (domiciliosRes.data || [])) {
    if (!d.cliente_id) continue
    if ((d.entrega_ids || [])[0] !== entrega_id) continue
    envioPorCliente[d.cliente_id] = (envioPorCliente[d.cliente_id] || 0) + Number(d.costo_envio || 0)
  }

  // Un envío foráneo puede juntar varias entregas (Lalo: "puede ser una o
  // más entregas, hay clientes que dejan que se les acumulen"). Igual que
  // domicilio, el cargo se cuenta UNA vez, en la primera entrega del arreglo.
  const envioForaneoPorCliente = {}
  for (const e of (enviosForaneosRes.data || [])) {
    if (!e.cliente_id) continue
    if ((e.entrega_ids || [])[0] !== entrega_id) continue
    envioForaneoPorCliente[e.cliente_id] = (envioForaneoPorCliente[e.cliente_id] || 0) + Number(e.costo_envio || 0)
  }
  const clientes = clientesRes.data || []
  const porId = Object.fromEntries(clientes.map(c => [c.id, c]))

  // --- 1. Roster alfabético de la entrega ---------------------------------
  const roster = {}
  for (const p of pedidos) {
    if (!p.cliente_id) continue
    if (NO_COBRABLES.includes((p.estado || '').toLowerCase())) continue
    const r = roster[p.cliente_id] || (roster[p.cliente_id] = {
      cliente_id: p.cliente_id,
      nombre: porId[p.cliente_id]?.nombre || 'Sin nombre',
      telefono: porId[p.cliente_id]?.telefono || null,
      articulos: 0, total: 0, pagos: [], pagado: 0, saldo: 0,
      anticipos: 0, cobro_final: 0, entregado_en: null,
      // Mercancía y envío se guardan por separado para poder mostrarlos como
      // renglones aparte; `total` es la suma, que es lo que el cliente debe.
      mercancia: 0, envio: Number(envioPorCliente[p.cliente_id] || 0),
      envio_foraneo: Number(envioForaneoPorCliente[p.cliente_id] || 0),
    })
    r.articulos += 1
    r.mercancia += Number(p.precio_venta || 0)
    r.total = r.mercancia + r.envio + r.envio_foraneo
    // Cuando recogio. Se toma el mas reciente de sus pedidos: si vino en dos
    // vueltas, la que importa para una consulta es la ultima.
    if (p.entregado_en && (!r.entregado_en || p.entregado_en > r.entregado_en)) {
      r.entregado_en = p.entregado_en
    }
  }
  for (const g of pagos) {
    if (!g.cliente_id || !roster[g.cliente_id]) continue
    roster[g.cliente_id].pagos.push(g)
    roster[g.cliente_id].pagado += Number(g.monto || 0)
    // Anticipo (lo que abono antes) y cobro final (lo que pago al recoger) son
    // dos cosas distintas para quien consulta una cuenta. Se suman aparte.
    if (g.tipo === 'Anticipo') roster[g.cliente_id].anticipos += Number(g.monto || 0)
    else if (g.tipo !== 'Envío' && g.tipo !== 'Envío Foráneo') roster[g.cliente_id].cobro_final += Number(g.monto || 0)
  }

  const lista = Object.values(roster).map(r => {
    const saldo = Math.round((r.total - r.pagado) * 100) / 100
    return {
      ...r,
      saldo,
      estado: r.pagado <= 0 ? 'sin_anticipo' : saldo > 0.5 ? 'parcial' : saldo < -0.5 ? 'a_favor' : 'liquidado',
    }
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  // --- 2. Bandeja de comprobantes -----------------------------------------
  const comprobantes = compRes.data || []
  // Qué comprobantes ya tienen su pago. Antes se mandaban TODOS los ids en
  // la URL con .in(); al pasar de ~600 comprobantes la URL se hizo demasiado
  // larga, la consulta falló en silencio y la bandeja se llenó con los 617 ya
  // aplicados (28 oct 2026). Ahora se traen los pagos que tienen comprobante,
  // paginado, y si algo falla se avisa en vez de mostrar todo como pendiente.
  let aplicados = new Set()
  if (comprobantes.length) {
    try {
      const conComprobante = await traerTodo((a, b) => supabase.from('pagos')
        .select('pendiente_id')
        .not('pendiente_id', 'is', null)
        .range(a, b))
      aplicados = new Set(conComprobante.map(p => p.pendiente_id))
    } catch (e) {
      return NextResponse.json({ ok: false, mensaje: 'No se pudo revisar qué comprobantes ya están aplicados: ' + e.message })
    }
  }

  // Un comprobante ya aplicado no vuelve a la bandeja. Uno "resuelto" sin
  // pago sí — es dinero que se perdió en el camino y hay que recuperarlo.
  const sinAplicar = comprobantes.filter(c => !aplicados.has(c.id))

  // Para proponer cliente cuando el teléfono no estaba ligado al llegar.
  const porTelefono = {}
  for (const c of clientes) {
    const d = a10Digitos(c.telefono || '')
    if (d) porTelefono[d] = c
  }

  // Todas las fotos de comprobante en una sola firma, no una por comprobante.
  const firmadas = await urlsFirmadas(supabase, sinAplicar.map(c => c.imagen_url), 3600)

  const bandeja = await Promise.all(sinAplicar.map(async c => {
    const sugerido = c.cliente_id
      ? porId[c.cliente_id]
      : porTelefono[a10Digitos(c.telefono_whatsapp || '') || ''] || null

    const enEntrega = sugerido ? lista.find(r => r.cliente_id === sugerido.id) : null

    // Aviso de posible duplicado: un pago del mismo cliente, mismo monto,
    // dentro de los 3 días del comprobante. No bloquea; avisa antes.
    let posible_duplicado = null
    if (sugerido && c.monto) {
      const { data: parecidos } = await supabase
        .from('pagos')
        .select('id, monto, creado_en, entrega_id')
        .eq('cliente_id', sugerido.id)
        .eq('monto', c.monto)
        .gte('creado_en', new Date(new Date(c.creado_en).getTime() - 3 * 864e5).toISOString())
        .lte('creado_en', new Date(new Date(c.creado_en).getTime() + 3 * 864e5).toISOString())
      if (parecidos?.length) posible_duplicado = parecidos[0]
    }

    return {
      ...c,
      imagen_url: !c.imagen_url ? null
        : c.imagen_url.startsWith('http') ? c.imagen_url
        : (firmadas[c.imagen_url] || null),
      cliente_sugerido: sugerido ? { id: sugerido.id, nombre: sugerido.nombre } : null,
      en_esta_entrega: !!enEntrega,
      saldo_en_esta_entrega: enEntrega ? enEntrega.saldo : null,
      // El bug histórico: marcado resuelto pero el pago nunca se creó.
      huerfano_resuelto: c.estado === 'resuelto',
      posible_duplicado,
      // Regla de control interno: un comprobante sin aplicar más de 2 días
      // es dinero que ya debió conciliarse. `dias` es entero, redondeado
      // hacia abajo — a las 47h todavía dice "1 día", a las 48h ya es "2".
      dias: Math.floor((Date.now() - new Date(c.creado_en).getTime()) / 864e5),
      vencido: (Date.now() - new Date(c.creado_en).getTime()) > 2 * 864e5,
    }
  }))

  // Orden de la bandeja por urgencia real, no por fecha. Con 119 comprobantes
  // sin aplicar, lo que decide si la lista sirve o se abandona es qué sale
  // primero: el dinero que se perdió, luego quien está en esta entrega.
  const rango = (b) => {
    if (b.huerfano_resuelto) return 0
    if (b.en_esta_entrega && b.saldo_en_esta_entrega > 0) return 1
    if (b.en_esta_entrega) return 2
    if (b.cliente_sugerido) return 3
    return 4
  }
  bandeja.sort((a, b) => rango(a) - rango(b) || new Date(b.creado_en) - new Date(a.creado_en))

  // --- 3. Cuadre de cierre -------------------------------------------------
  const vendido = lista.reduce((s, r) => s + r.total, 0)
  const cobrado = lista.reduce((s, r) => s + r.pagado, 0)

  return NextResponse.json({
    ok: true,
    entrega: entregaRes.data,
    roster: lista,
    bandeja,
    cuadre: {
      clientes: lista.length,
      vendido: Math.round(vendido * 100) / 100,
      cobrado: Math.round(cobrado * 100) / 100,
      saldo: Math.round((vendido - cobrado) * 100) / 100,
      liquidados: lista.filter(r => r.estado === 'liquidado').length,
      sin_anticipo: lista.filter(r => r.estado === 'sin_anticipo').length,
      comprobantes_sin_aplicar: bandeja.length,
      huerfanos: bandeja.filter(b => b.huerfano_resuelto).length,
      comprobantes_de_esta_entrega: bandeja.filter(b => b.en_esta_entrega).length,
      comprobantes_vencidos: bandeja.filter(b => b.vencido).length,
    },
  })
}
