// Punto único para mandar el ticket o el estado de cuenta por WhatsApp.
//
// Decide sola si manda la imagen libre (ventana de 24h abierta) o la
// plantilla aprobada (ventana cerrada), sube la imagen, manda el mensaje y
// deja registro en whatsapp_envios — para que si algo no llega, se pueda ver
// desde el panel por qué, en vez de que el cliente se quede sin su ticket y
// nadie se entere.

import { cargarTicket } from '@/lib/ticket/datos'
import { cargarTicketDeEntrega } from '@/lib/ticket/datosEntrega'
import { dibujarTicket } from '@/lib/ticket/dibujar'
import { pngDeDibujo, pngEstadoCuenta } from '@/lib/estadosCuenta/servidor'
import { cargarEstadosDeCuenta } from '@/lib/estadosCuenta/datosServidor'
import { resumenParaEnvio, fmt } from '@/lib/estadosCuenta/dibujar'
import { a10Digitos, paraWaMe } from '@/lib/whatsapp/telefono'
import { subirMediaWhatsapp, enviarImagenLibre, enviarPlantillaConImagen, ventanaAbierta } from '@/lib/whatsapp/enviar'
import { PLANTILLA_TICKET, PLANTILLA_ESTADO_CUENTA, fmtFechaPlantilla } from '@/lib/whatsapp/plantillas'

// Mismo texto que ya trae la plantilla aprobada (ticket_compra_denog), para
// que el cliente vea el mensaje completo tanto si se manda como plantilla
// (ventana cerrada) como si se manda libre (ventana de 24h abierta). Antes,
// por la ventana abierta se mandaba nada más "Ticket M-8 — Denog USA
// Compras" como caption de la imagen — se veía "incompleto" al lado del
// mensaje con plantilla, que sí trae el folio, la fecha, el total y el
// agradecimiento.
function textoTicketLibre(datos) {
  return [
    'Gracias por tu compra con DENOG 📦',
    `Folio: ${datos.folio}`,
    `Fecha: ${fmtFechaPlantilla(datos.fecha)}`,
    `Total: ${fmt(datos.total)}`,
    '',
    'Cualquier duda, contáctanos por este medio.',
  ].join('\n')
}

// Lo mismo para el estado de cuenta: el texto de la plantilla aprobada
// (estado_de_cuenta_denog), armado con los mismos valores. Antes, si el
// cliente había escrito en las últimas 24 h, la imagen salía nada más con
// "Tu estado de cuenta con Denog — saldo $X" (20 dic 2026: 14 de 113
// clientes). Lalo pidió que a todos les llegue el formato completo, sin
// excepción.
function textoEstadoCuentaLibre(nombre, resumen) {
  const [n, saldo, fechaEntrega, fechaLimite] = PLANTILLA_ESTADO_CUENTA.parametros({ nombre, ...resumen })
  return [
    `Hola ${n}, te compartimos tu estado de cuenta actualizado con DENOG 📦`,
    `Saldo total a pagar: ${saldo}`,
    `Fecha de entrega: ${fechaEntrega}`,
    `Tienes hasta el ${fechaLimite} para recoger y liquidar este saldo.`,
    '',
    'En la imagen adjunta puedes revisar el detalle de tus artículos y abonos aplicados.',
  ].join('\n')
}

// Errores de Meta que se arreglan solos si se vuelve a intentar en unos
// segundos ("(#2) Service temporarily unavailable", límites momentáneos, la
// red que se cae). El 21 dic 2026 el ticket de Dania Cambero se quedó sin
// mandar por un "#2" y nadie lo volvió a intentar.
function esErrorTemporal(err) {
  const codigo = err?.metaError?.code
  if ([1, 2, 4, 80007, 130429, 131000, 131016].includes(codigo)) return true
  if (err?.metaError?.is_transient) return true
  return /temporar|try again|unavailable|unexpected error|ETIMEDOUT|ECONNRESET|fetch failed|Meta contest\u00f3 5\d\d/i.test(err?.message || '')
}

// Corre `fn`; si falla con un error temporal, espera y la intenta UNA vez más.
async function conUnReintento(fn) {
  try {
    return await fn()
  } catch (err) {
    if (!esErrorTemporal(err)) throw err
    console.warn('[whatsapp] error temporal, reintentando una vez:', err.message)
    await new Promise(r => setTimeout(r, 4000))
    return await fn()
  }
}

async function registrar(supabase, fila) {
  try {
    await supabase.from('whatsapp_envios').insert(fila)
  } catch (err) {
    // La bitácora no debe tumbar un envío que sí funcionó.
    console.error('[whatsapp] no se pudo registrar en whatsapp_envios:', err?.message)
  }
}

export async function enviarTicketPorWhatsapp(supabase, { transaccionId, enviadoPor = null }) {
  const datos = await cargarTicket(supabase, transaccionId)
  // El ticket se guarda también con el cliente, para que el seguro de
  // domicilios/actualizar lo reconozca. Antes quedaba con cliente_id vacío y el
  // 21 dic 2026 a Zilka Bajo le llegó dos veces.
  let clienteIdTicket = datos.cliente?.id || null
  if (!clienteIdTicket) {
    const { data: tx } = await supabase.from('transacciones').select('cliente_id').eq('id', transaccionId).maybeSingle()
    clienteIdTicket = tx?.cliente_id || null
  }
  const telefono10 = a10Digitos(datos.cliente.telefono)
  if (!telefono10) {
    return { ok: false, mensaje: 'Ese cliente no tiene teléfono guardado.' }
  }
  const waId = paraWaMe(telefono10)

  let via = null
  let plantillaUsada = null
  try {
    const png = await pngDeDibujo(dibujarTicket, datos, {})
    const abierta = await ventanaAbierta(supabase, telefono10)
    await conUnReintento(async () => {
      // El media_id sirve para un solo mensaje: en el reintento se sube otra vez.
      const mediaId = await subirMediaWhatsapp(png, 'image/png', `ticket-${datos.folio}.png`)
      if (abierta) {
        via = 'libre'
        await enviarImagenLibre(waId, mediaId, textoTicketLibre(datos))
      } else {
        via = 'plantilla'
        plantillaUsada = PLANTILLA_TICKET.nombre
        await enviarPlantillaConImagen(waId, PLANTILLA_TICKET, mediaId, PLANTILLA_TICKET.parametros(datos))
      }
    })

    await registrar(supabase, {
      tipo: 'ticket', transaccion_id: transaccionId, cliente_id: clienteIdTicket,
      telefono: telefono10, via, plantilla: plantillaUsada, exito: true, enviado_por: enviadoPor,
    })
    return { ok: true, via, folio: datos.folio }
  } catch (err) {
    console.error('[whatsapp] error mandando ticket:', err.message)
    await registrar(supabase, {
      tipo: 'ticket', transaccion_id: transaccionId, cliente_id: clienteIdTicket,
      telefono: telefono10, via: via || 'libre', plantilla: plantillaUsada, exito: false,
      error: err.message, enviado_por: enviadoPor,
    })
    return { ok: false, mensaje: err.message }
  }
}

// Para cuando alguien recoge un pedido que ya estaba pagado (sin cobro
// nuevo de por medio) — mismo formato de ticket, armado con
// cargarTicketDeEntrega en vez de a partir de una transacción real.
export async function enviarTicketDeEntregaPorWhatsapp(supabase, { clienteId, domicilioId = null, enviadoPor = null, atendio = null }) {
  const datos = await cargarTicketDeEntrega(supabase, clienteId, { domicilioId })
  // cargarTicketDeEntrega ya trae quién estaba cobrando/entregando en el
  // POS en ese momento (columna pedidos.entregado_por). Solo si esa entrega
  // es de antes de que existiera esa columna (viene null) se usa como
  // respaldo quién está mandando el ticket ahora mismo.
  if (!datos.atendio && atendio) datos.atendio = atendio
  const telefono10 = a10Digitos(datos.cliente.telefono)
  if (!telefono10) {
    return { ok: false, mensaje: 'Ese cliente no tiene teléfono guardado.' }
  }
  const waId = paraWaMe(telefono10)

  let via = null
  let plantillaUsada = null
  try {
    const png = await pngDeDibujo(dibujarTicket, datos, {})
    const abierta = await ventanaAbierta(supabase, telefono10)
    await conUnReintento(async () => {
      const mediaId = await subirMediaWhatsapp(png, 'image/png', `entrega-${datos.cliente.nombre || 'cliente'}.png`)
      if (abierta) {
        via = 'libre'
        await enviarImagenLibre(waId, mediaId, textoTicketLibre(datos))
      } else {
        via = 'plantilla'
        plantillaUsada = PLANTILLA_TICKET.nombre
        await enviarPlantillaConImagen(waId, PLANTILLA_TICKET, mediaId, PLANTILLA_TICKET.parametros(datos))
      }
    })

    await registrar(supabase, {
      tipo: 'ticket', transaccion_id: null, cliente_id: clienteId,
      telefono: telefono10, via, plantilla: plantillaUsada, exito: true, enviado_por: enviadoPor,
    })
    return { ok: true, via }
  } catch (err) {
    console.error('[whatsapp] error mandando ticket de entrega:', err.message)
    await registrar(supabase, {
      tipo: 'ticket', transaccion_id: null, cliente_id: clienteId,
      telefono: telefono10, via: via || 'libre', plantilla: plantillaUsada, exito: false,
      error: err.message, enviado_por: enviadoPor,
    })
    return { ok: false, mensaje: err.message }
  }
}

export async function enviarEstadoCuentaPorWhatsapp(supabase, { entregaId, clienteId, enviadoPor = null }) {
  const lista = await cargarEstadosDeCuenta(supabase, entregaId, { conApartados: true })
  const datos = lista.find(d => String(d.cliente.id) === String(clienteId))
  if (!datos) return { ok: false, mensaje: 'Ese cliente no tiene estado de cuenta en esta entrega.' }

  const telefono10 = a10Digitos(datos.cliente.telefono)
  if (!telefono10) {
    return { ok: false, mensaje: 'Ese cliente no tiene teléfono guardado.' }
  }
  const waId = paraWaMe(telefono10)
  const resumen = resumenParaEnvio(datos.grupos)

  let via = null
  let plantillaUsada = null
  try {
    const png = await pngEstadoCuenta(datos, {})
    const mediaId = await subirMediaWhatsapp(png, 'image/png', `estado-de-cuenta-${datos.cliente.nombre || 'cliente'}.png`)

    const abierta = await ventanaAbierta(supabase, telefono10)
    if (abierta) {
      via = 'libre'
      await enviarImagenLibre(waId, mediaId, textoEstadoCuentaLibre(datos.cliente.nombre, resumen))
    } else {
      via = 'plantilla'
      plantillaUsada = PLANTILLA_ESTADO_CUENTA.nombre
      const parametros = PLANTILLA_ESTADO_CUENTA.parametros({ nombre: datos.cliente.nombre, ...resumen })
      await enviarPlantillaConImagen(waId, PLANTILLA_ESTADO_CUENTA, mediaId, parametros)
    }

    await registrar(supabase, {
      tipo: 'estado_cuenta', entrega_id: entregaId, cliente_id: clienteId,
      telefono: telefono10, via, plantilla: plantillaUsada, exito: true, enviado_por: enviadoPor,
    })
    return { ok: true, via, saldo: resumen.saldo }
  } catch (err) {
    console.error('[whatsapp] error mandando estado de cuenta:', err.message)
    await registrar(supabase, {
      tipo: 'estado_cuenta', entrega_id: entregaId, cliente_id: clienteId,
      telefono: telefono10, via: via || 'libre', plantilla: plantillaUsada, exito: false,
      error: err.message, enviado_por: enviadoPor,
    })
    return { ok: false, mensaje: err.message }
  }
}
