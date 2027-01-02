import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { sacarPiezas } from '@/lib/enviosForaneos/salida'

// Lista y crea envíos foráneos (paquetería dentro del país, distinto de
// domicilio local). Ver claude/envios-foraneos-plan.md para el diseño
// completo: por qué es tabla aparte, y cómo el costo entra a Anticipos.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)

  const { searchParams } = new URL(req.url)
  const estado = searchParams.get('estado')
  const cliente_id = searchParams.get('cliente_id')

  let query = supabase
    .from('envios_foraneos')
    .select('*, clientes!envios_foraneos_cliente_id_fkey(nombre, telefono)')
    .order('creado_en', { ascending: false })

  if (estado) query = query.eq('estado', estado)
  if (cliente_id) query = query.eq('cliente_id', cliente_id)

  const { data, error } = await query
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, envios: data })
}

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)

  const { cliente_id, entrega_ids, pedido_ids, paqueteria, numero_guia, costo_envio, skydropx_shipment_id, notas } = await req.json()

  if (!cliente_id) return NextResponse.json({ ok: false, mensaje: 'Falta el cliente' })

  // Si el envío trae piezas, se valida que sigan siendo del cliente y estén
  // empacadas, que no viajen ya en otro envío activo, y las entregas que
  // cubre se calculan de las piezas (no se confía en lo que mande el cliente).
  let entregasDePiezas = Array.isArray(entrega_ids) ? entrega_ids : []
  const piezas = Array.isArray(pedido_ids) ? pedido_ids : []
  if (piezas.length > 0) {
    const { data: filas } = await supabase.from('pedidos').select('id, cliente_id, estado, entrega_id').in('id', piezas)
    if ((filas || []).length !== piezas.length || filas.some(f => f.cliente_id !== cliente_id || f.estado !== 'empacado')) {
      return NextResponse.json({ ok: false, mensaje: 'Alguna pieza ya no está empacada o no es de este cliente. Recarga la lista.' })
    }
    const { data: activos } = await supabase.from('envios_foraneos').select('pedido_ids').in('estado', ['borrador', 'aprobado', 'notificado'])
    const ocupadas = new Set((activos || []).flatMap(a => a.pedido_ids || []))
    if (piezas.some(id => ocupadas.has(id))) {
      return NextResponse.json({ ok: false, mensaje: 'Alguna pieza ya va en otro envío. Recarga la lista.' })
    }
    entregasDePiezas = [...new Set(filas.map(f => f.entrega_id).filter(Boolean))]
  }

  const { data, error } = await supabase
    .from('envios_foraneos')
    .insert({
      cliente_id,
      entrega_ids: entregasDePiezas,
      pedido_ids: piezas,
      paqueteria: paqueteria || null,
      numero_guia: numero_guia || null,
      costo_envio: Number(costo_envio || 0),
      skydropx_shipment_id: skydropx_shipment_id || null,
      notas: notas || null,
      estado: 'borrador',
      vendedor_id: sesion.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  try {
    return NextResponse.json({ ok: true, envio: await sacarPiezas(supabase, data, sesion.nombre) })
  } catch (e) {
    // Sin piezas marcadas no sirve la caja: se deshace para poder repetirla.
    await supabase.from('envios_foraneos').update({ estado: 'cancelado' }).eq('id', data.id)
    return NextResponse.json({ ok: false, mensaje: e.message })
  }
}
