import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { atribuirAnticiposAEnvioForaneo } from '@/lib/enviosForaneos/atribuirAnticipos'
import { horaLocal } from '@/lib/enviosForaneos/hora'
import { enviarEnvioForaneoPorWhatsapp } from '@/lib/whatsapp/enviarEnvioForaneo'

const no = (mensaje, status) => NextResponse.json({ ok: false, mensaje }, { status: status || 200 })

// Aprobar un envío foráneo:
//   1. Marca el envío como aprobado. Va primero y solo si sigue en borrador:
//      con doble clic, el segundo ya no encuentra nada que aprobar.
//   2. Sus piezas salen de la tienda: quedan entregadas a esa misma hora (con guía ya
//      guardada, salieron desde entonces).
//   3. Toma el costo de lo que el cliente ya pagó (ver atribuirAnticipos.js).
//   4. Manda el aviso de WhatsApp. Si falla, lo demás ya quedó hecho y el aviso
//      se reintenta aparte con /api/envios-foraneos/notificar.
export async function POST(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return no('Solo un administrador puede aprobar un envío foráneo.', 403)
  const supabase = supabaseConSesion(sesion)
  const { id } = await req.json()
  if (!id) return no('Falta el id del envío')

  const { data: envio } = await supabase.from('envios_foraneos').select('*').eq('id', id).single()
  if (!envio) return no('No se encontró el envío')
  if (envio.estado !== 'borrador') return no('Este envío ya fue aprobado o cancelado.')
  if (!envio.paqueteria || !envio.numero_guia) return no('Falta paquetería o número de guía antes de aprobar.')
  if (!(Number(envio.costo_envio) > 0)) return no('Falta el costo del envío.')

  const ids = envio.pedido_ids || []
  if (ids.length) {
    const { data: piezas, error } = await supabase.from('pedidos').select('id, cliente_id, estado, entregado_en').in('id', ids)
    if (error) return no(error.message)
    const salio = p => envio.aprobado_en && p.estado === 'Entregado' && p.entregado_en === envio.aprobado_en
    if (piezas.length !== ids.length || piezas.some(p => p.cliente_id !== envio.cliente_id || !(p.estado === 'empacado' || salio(p)))) {
      return no('Alguna pieza de esta caja ya no está empacada o se entregó por otro lado. Regresa las piezas a la tienda y arma la caja otra vez.')
    }
  }
  // El costo se carga a la primera entrega: que sea la más reciente, no una de
  // hace meses donde nadie lo va a ver.
  let entregas = envio.entrega_ids || []
  if (entregas.length > 1) {
    const { data } = await supabase.from('entregas').select('id, fecha_entrega').in('id', entregas)
    const f = Object.fromEntries((data || []).map(e => [e.id, String(e.fecha_entrega)]))
    entregas = [...entregas].sort((a, b) => (f[b] || '').localeCompare(f[a] || ''))
  }

  // Con guía guardada ya habían salido: se conserva esa hora (ver salida.js).
  const en = envio.aprobado_en || horaLocal()
  const { data: tomado, error: e1 } = await supabase.from('envios_foraneos')
    .update({ estado: 'aprobado', aprobado_por: sesion.id, aprobado_en: en, entrega_ids: entregas })
    .eq('id', id).eq('estado', 'borrador').select('*')
  if (e1) return no(e1.message)
  if (!tomado?.length) return no('Este envío ya fue aprobado o cancelado.')

  if (ids.length) {
    const { error } = await supabase.from('pedidos').update({ estado: 'Entregado', entregado_en: en, entregado_por: sesion.nombre || null })
      .in('id', ids).eq('estado', 'empacado')
    if (error) {
      await supabase.from('envios_foraneos').update({ estado: 'borrador', aprobado_por: null, aprobado_en: envio.aprobado_en }).eq('id', id)
      return no('No se pudieron marcar las piezas: ' + error.message)
    }
  }

  let dinero = { cubierto: 0, pendiente: Number(envio.costo_envio) }, avisoDinero = null
  try { dinero = await atribuirAnticiposAEnvioForaneo(supabase, { envio: tomado[0] }) } catch (e) {
    console.error('[envios-foraneos] no se pudo atribuir el pago:', e.message)
    avisoDinero = 'El envío salió, pero no se pudo acomodar su pago. Revísalo en Anticipos.'
  }

  const aviso = await enviarEnvioForaneoPorWhatsapp(supabase, { envioForaneoId: id, enviadoPor: sesion.id })
  if (aviso.ok) await supabase.from('envios_foraneos').update({ estado: 'notificado', notificado_en: horaLocal() }).eq('id', id).eq('estado', 'aprobado')

  return NextResponse.json({ ok: true, ...dinero, avisoDinero, aviso: aviso.ok ? { ok: true, via: aviso.via } : { ok: false, mensaje: aviso.mensaje } })
}
