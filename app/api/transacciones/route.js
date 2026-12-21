import { NextResponse, after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { enviarTicketPorWhatsapp } from '@/lib/whatsapp/enviarDocumentos'

export const runtime = 'nodejs'
export const maxDuration = 60

// Cierra una visita: crea la transacción con su folio y le amarra los renglones
// de dinero que ya se registraron.
//
// Se llama AL FINAL, cuando el cobro ya salió bien. El folio sale de un contador
// que vive en la base y se mueve dentro de la misma operación, así que no se
// repite ni deja huecos. Pedirlo antes de cobrar sí los dejaría: un cobro que
// truena a medias se habría llevado un número.
export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)

  const {
    canal, cliente_id, entrega_id, domicilio_id, vendedor_id,
    total, efectivo_recibido, cambio, nota,
    pagos_ids, ventas_ids, enviar_ticket,
  } = await req.json()

  if (!['mostrador', 'domicilio'].includes(canal)) {
    return NextResponse.json({ ok: false, mensaje: 'Canal inválido' }, { status: 400 })
  }
  if (!(pagos_ids || []).length && !(ventas_ids || []).length) {
    return NextResponse.json({ ok: false, mensaje: 'Una transacción sin renglones no se guarda' }, { status: 400 })
  }

  const { data: transaccion, error } = await supabase
    .from('transacciones')
    .insert({
      canal,
      cliente_id: cliente_id || null,
      entrega_id: entrega_id || null,
      domicilio_id: domicilio_id || null,
      vendedor_id: vendedor_id || sesion.id,
      total: Number(total || 0),
      efectivo_recibido: efectivo_recibido ?? null,
      cambio: cambio ?? null,
      nota: nota || null,
    })
    .select('id, folio')
    .single()

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  if ((pagos_ids || []).length) {
    await supabase.from('pagos').update({ transaccion_id: transaccion.id }).in('id', pagos_ids)
  }
  if ((ventas_ids || []).length) {
    await supabase.from('ventas_tienda').update({ transaccion_id: transaccion.id }).in('id', ventas_ids)
  }

  // Domicilio: el ticket por WhatsApp lo manda el SERVIDOR, aquí mismo, en
  // cuanto queda la transacción. Antes lo mandaba la página de Domicilios
  // después, y el 21 dic 2026 no salieron los de Mónica Ortiz y Yatzel Vejar
  // aunque la pantalla decía "enviado". Así ya no depende de que el teléfono
  // tenga Safari abierto. La página solo consulta whatsapp_envios para saber
  // si de verdad llegó. Solo si la página lo pide (enviar_ticket), para que
  // las pantallas que todavía lo mandan ellas mismas no lo dupliquen.
  let ticketEnServidor = false
  if (canal === 'domicilio' && cliente_id && enviar_ticket) {
    ticketEnServidor = true
    after(async () => {
      try {
        const servicio = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
        await enviarTicketPorWhatsapp(servicio, { transaccionId: transaccion.id, enviadoPor: sesion.id || null })
      } catch (err) {
        console.error('[transacciones] ticket de domicilio:', err?.message)
      }
    })
  }

  return NextResponse.json({ ok: true, id: transaccion.id, folio: transaccion.folio, ticket_en_servidor: ticketEnServidor })
}
