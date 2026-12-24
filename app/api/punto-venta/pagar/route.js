import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  const { cliente_id, entrega_id, pagos, vendedor_id, tipo, domicilio_id, apartado_id } = await req.json()

  // Cobro de un apartado de tienda (domicilio): el pago se liga al apartado,
  // que debe ser de este cliente y seguir apartado.
  if (apartado_id) {
    const { data: ap } = await supabase.from('apartados_tienda').select('cliente_id, estado').eq('id', apartado_id).maybeSingle()
    if (!ap || String(ap.cliente_id) !== String(cliente_id) || ap.estado !== 'apartado') {
      return NextResponse.json({ ok: false, mensaje: 'Ese apartado ya no está pendiente de cobro.' }, { status: 409 })
    }
  }

  // 'Envío' es el costo del domicilio: entra a la caja como cualquier cobro,
  // pero NO es mercancía y por eso no cuenta contra el saldo de la entrega.
  // Antes se sumaba al mismo renglón que la mercancía y el cliente quedaba
  // marcado "a favor" por el monto exacto del envío.
  const tipoPago = ['Venta Liquidación', 'Envío'].includes(tipo) ? tipo : 'Venta Liquidación'

  // Mismo candado que en /api/punto-venta/cobrar: esta ruta es la que usa el
  // cobro a domicilio, y también liquida una entrega. Si la mercancía todavía
  // no llega a tienda, no hay nada que liquidar.
  if (entrega_id) {
    const { data: entrega } = await supabase
      .from('entregas')
      .select('fecha_entrega, estado')
      .eq('id', entrega_id)
      .single()
    if (entrega && entrega.estado !== 'en_tienda') {
      return NextResponse.json({
        ok: false,
        mensaje: `No se puede cobrar: la entrega del ${entrega.fecha_entrega} todavía no está en tienda.`,
      }, { status: 409 })
    }
  }

  const registros = pagos.map(p => ({
    cliente_id,
    entrega_id,
    monto: p.monto,
    metodo: p.metodo,
    tipo: tipoPago,
    domicilio_id: domicilio_id || null,
    apartado_id: apartado_id || null,
    // Quién cobró. Se venía mandando desde el POS y se tiraba aquí: todos los
    // cobros a domicilio quedaban sin responsable, igual que pasaba con los
    // retiros de caja.
    vendedor_id: vendedor_id || sesion.id,
  }))

  // Devuelve los ids para que quien llame pueda amarrarlos a una transacción.
  // El cobro a domicilio hace varias llamadas aquí (mercancía y envío, por dos
  // métodos de pago); la transacción se crea al final, con todos juntos.
  const { data, error } = await supabase.from('pagos').insert(registros).select('id')

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, pagos_ids: (data || []).map(r => r.id) })
}