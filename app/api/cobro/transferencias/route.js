import { NextResponse } from 'next/server'
import { requerirDueno } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { traerTodo } from '@/lib/traerTodo'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { a10Digitos } from '@/lib/whatsapp/telefono'

export const dynamic = 'force-dynamic'

// Transferencias (comprobantes de WhatsApp) de UN cliente que todavía no se
// aplicaron, para aplicarlas desde el cobro de una entrega o domicilio sin
// ir a Anticipos.
//
// Solo el dueño (Lalo). Ni los demás admin ni los colaboradores: él lo pidió
// así porque aplicar un comprobante a la cuenta equivocada es dinero que
// desaparece de donde sí iba. Por eso esto vive en su propia ruta y no se
// abrió /api/anticipos, que cualquier miembro del equipo puede usar.
//
// Aplicar aquí es EXACTAMENTE lo mismo que el botón "Aplicar a esta entrega"
// de la bandeja de Anticipos: un renglón en `pagos` tipo Anticipo, método
// Transferencia, con la fecha del comprobante y su pendiente_id, y el
// comprobante pasa a resuelto. Así el saldo, el estado de cuenta, Cobranza y
// Reportes quedan igual que si se hubiera hecho desde Anticipos.

const ESTADOS_ABIERTOS = ['nuevo', 'visto', 'resuelto']

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function comprobantesSinAplicar(supabase, clienteId) {
  if (!UUID.test(String(clienteId))) return { error: 'Cliente no válido' }
  const { data: cliente } = await supabase
    .from('clientes').select('id, telefono').eq('id', clienteId).single()
  if (!cliente) return { error: 'No se encontró el cliente' }
  const telCliente = a10Digitos(cliente.telefono || '')

  // Los ligados al cliente + los que llegaron sin ligar pero desde su número
  // (mismo criterio que la bandeja de Anticipos para proponer cliente).
  const candidatos = await traerTodo((a, b) => supabase.from('pendientes')
    .select('id, estado, cliente_id, telefono_whatsapp, nombre_whatsapp, resumen, monto, imagen_url, creado_en')
    .eq('tipo', 'comprobante')
    .in('estado', ESTADOS_ABIERTOS)
    .or(`cliente_id.eq.${clienteId},cliente_id.is.null`)
    .order('creado_en', { ascending: true })
    .order('id', { ascending: true })
    .range(a, b))

  const deEsteCliente = candidatos.filter(c => c.cliente_id === clienteId
    || (!c.cliente_id && telCliente && a10Digitos(c.telefono_whatsapp || '') === telCliente))
  if (!deEsteCliente.length) return { lista: [] }

  // Cuáles ya tienen su pago (aplicados o ligados). Lista corta: solo los de
  // esta persona.
  const { data: conPago, error } = await supabase.from('pagos')
    .select('pendiente_id').in('pendiente_id', deEsteCliente.map(c => c.id))
  if (error) return { error: 'No se pudo revisar qué transferencias ya están aplicadas' }
  const aplicados = new Set((conPago || []).map(p => p.pendiente_id))
  const sinAplicar = deEsteCliente.filter(c => !aplicados.has(c.id))

  const firmadas = await urlsFirmadas(supabase, sinAplicar.map(c => c.imagen_url), 3600)

  const lista = await Promise.all(sinAplicar.map(async c => {
    // Mismo aviso que Anticipos: un pago igual del cliente en ±3 días.
    let posible_duplicado = null
    if (c.monto) {
      const t = new Date(c.creado_en).getTime()
      const { data: parecidos } = await supabase.from('pagos')
        .select('id, monto, creado_en, entrega_id')
        .eq('cliente_id', clienteId)
        .eq('monto', c.monto)
        .gte('creado_en', new Date(t - 3 * 864e5).toISOString())
        .lte('creado_en', new Date(t + 3 * 864e5).toISOString())
        .limit(1)
      if (parecidos?.length) posible_duplicado = parecidos[0]
    }
    return {
      id: c.id,
      monto: c.monto != null ? Number(c.monto) : null,
      resumen: c.resumen || '',
      creado_en: c.creado_en,
      ligado: !!c.cliente_id,
      huerfano_resuelto: c.estado === 'resuelto',
      posible_duplicado,
      imagen_url: !c.imagen_url ? null
        : c.imagen_url.startsWith('http') ? c.imagen_url
        : (firmadas[c.imagen_url] || null),
    }
  }))

  // Más reciente primero: la que acaba de mandar es la que se busca en la puerta.
  lista.sort((a, b) => new Date(b.creado_en) - new Date(a.creado_en))
  return { lista }
}

export async function GET(req) {
  const sesion = requerirDueno(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 403 })
  const cliente_id = new URL(req.url).searchParams.get('cliente_id')
  if (!cliente_id) return NextResponse.json({ ok: false, mensaje: 'cliente_id requerido' })

  const supabase = supabaseConSesion(sesion)
  try {
    const r = await comprobantesSinAplicar(supabase, cliente_id)
    if (r.error) return NextResponse.json({ ok: false, mensaje: r.error })
    return NextResponse.json({ ok: true, transferencias: r.lista })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e.message })
  }
}

export async function POST(req) {
  const sesion = requerirDueno(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 403 })
  const supabase = supabaseConSesion(sesion)
  const { pendiente_id, cliente_id, entrega_id, monto, confirmar_duplicado } = await req.json()

  if (!pendiente_id || !cliente_id || !entrega_id || !monto || Number(monto) <= 0) {
    return NextResponse.json({ ok: false, mensaje: 'Faltan datos (transferencia, cliente, entrega o monto)' })
  }

  // La transferencia tiene que ser de esta persona y seguir sin aplicar. Se
  // revisa aquí, no solo en pantalla: dos toques seguidos o dos teléfonos
  // abiertos no deben poder aplicar el mismo comprobante dos veces.
  const r = await comprobantesSinAplicar(supabase, cliente_id)
  if (r.error) return NextResponse.json({ ok: false, mensaje: r.error })
  const comp = r.lista.find(c => c.id === pendiente_id)
  if (!comp) {
    return NextResponse.json({ ok: false, mensaje: 'Esta transferencia ya está aplicada o no es de este cliente.' })
  }

  // Mismas guardias que /api/anticipos (POST): avisan y piden confirmación,
  // no bloquean.
  if (!confirmar_duplicado) {
    const { data: pedidosEntrega } = await supabase.from('pedidos')
      .select('estado').eq('cliente_id', cliente_id).eq('entrega_id', entrega_id)
    if (pedidosEntrega?.length && pedidosEntrega.every(p => p.estado?.toLowerCase() === 'entregado')) {
      return NextResponse.json({
        ok: false, requiere_confirmacion: true,
        mensaje: 'Todos los pedidos de esta entrega ya están entregados. Aplícala solo si de verdad faltó capturar este dinero.',
      })
    }

    const dia = (comp.creado_en || new Date().toISOString()).slice(0, 10)
    const { data: gemelos } = await supabase.from('pagos')
      .select('id').eq('cliente_id', cliente_id).eq('tipo', 'Anticipo')
      .eq('monto', Number(monto)).eq('entrega_id', entrega_id)
      .gte('creado_en', `${dia}T00:00:00`).lte('creado_en', `${dia}T23:59:59`)
    if (gemelos?.length) {
      return NextResponse.json({
        ok: false, requiere_confirmacion: true,
        mensaje: `Ya hay un anticipo de $${Number(monto).toLocaleString('es-MX')} de este cliente en esta entrega ese mismo día. Confirma si de verdad son dos pagos distintos.`,
      })
    }
  }

  const { data, error } = await supabase.from('pagos').insert({
    cliente_id,
    entrega_id,
    monto: Number(monto),
    metodo: 'Transferencia',
    tipo: 'Anticipo',
    vendedor_id: sesion.id,
    pendiente_id,
    creado_en: comp.creado_en,
  }).select().single()
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  // Igual que Anticipos: crear el pago y cerrar el comprobante van juntos.
  await supabase.from('pendientes')
    .update({ estado: 'resuelto', resuelto_por: sesion.id, resuelto_en: new Date().toISOString() })
    .eq('id', pendiente_id)

  return NextResponse.json({ ok: true, pago: data })
}
