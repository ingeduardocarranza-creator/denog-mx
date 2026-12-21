// Aviso automático de "tu domicilio quedó agendado", justo cuando se
// confirma el costo de envío en /admin/domicilios (botón Zona corta $50 /
// Zona larga $70). Antes ahí se armaba un mensaje largo y se copiaba al
// portapapeles para pegarlo a mano en WhatsApp; ahora se manda solo, con el
// mismo patrón que el resto de lib/whatsapp: libre si la ventana de 24h
// está abierta, plantilla aprobada si no. Sin imagen — solo texto.
//
// OJO: la plantilla `domicilio_agendado_denog` se dio de alta y se aprobó
// en Meta con 3 variables (nombre, día, dirección). Este archivo ya manda
// las 6 (+ saldo de mercancía, envío y total), que fue lo que Lalo pidió
// después de la primera aprobación — hay que EDITAR la plantilla en
// WhatsApp Manager con el texto nuevo y esperar a que Meta la vuelva a
// aprobar (ver claude/meta-plantillas-ticket-y-estado-cuenta.md en el
// proyecto). Mientras esa segunda aprobación no llegue, el envío por
// plantilla (ventana cerrada) va a fallar con un error de Meta sobre el
// número de variables — el envío libre (ventana abierta) si funciona
// porque no depende de la plantilla. Cada intento, salga bien o mal, queda
// registrado en whatsapp_envios.
//
// 21 dic 2026 — Lalo pidió que el aviso lleve una IMAGEN (Chapo, dirección,
// día, hora aproximada, cada entrega con su subtotal, envío y total) con un
// texto corto y el link/botón "Seguir mi pedido". Orden de intentos:
//   ventana abierta  -> imagen libre con caption corto
//   ventana cerrada  -> plantilla domicilio_agendado_imagen_denog (imagen +
//                       botones "Seguir mi pedido" y "Cambiar horario");
//                       si Meta aún no la aprueba, la plantilla vieja de texto.
// Si la imagen no se puede generar, sale el aviso de texto de antes.

import { a10Digitos, paraWaMe } from '@/lib/whatsapp/telefono'
import { enviarTextoLibre, enviarPlantillaConImagen, enviarImagenLibre, enviarPlantillaConImagenYBoton, subirMediaWhatsapp, ventanaAbierta } from '@/lib/whatsapp/enviar'
import { PLANTILLA_DOMICILIO_AGENDADO, PLANTILLA_DOMICILIO_AGENDADO_IMAGEN, formatearFechaLarga } from '@/lib/whatsapp/plantillas'
import { pngDomicilioAgendado } from '@/lib/domicilios/imagenAgendadoServidor'
import { diaConNombre } from '@/lib/domicilios/dibujarDomicilioAgendado'
import { fmt } from '@/lib/estadosCuenta/dibujar'

function textoLibre(datos) {
  return [
    `Hola ${datos.nombre || ''}, tu domicilio con Denog USA Compras quedó agendado 📦`,
    `Día programado: ${datos.diaProgramado}`,
    `Dirección: ${datos.direccion}`,
    `Saldo de mercancía: ${fmt(datos.saldoMercancia)}`,
    `Envío: ${fmt(datos.envio)}`,
    `Total a pagar: ${fmt(datos.total)}`,
    '',
    'Cualquier duda, contáctanos por este medio.',
  ].join('\n')
}

const URL_SEGUIMIENTO = 'https://denog.mx/seguimiento/'

function captionImagen(datos, token) {
  return [
    `Hola ${tituloNombre(datos.nombre)}, tu domicilio con Denog USA Compras quedó agendado 📦`,
    token ? `Sigue tu pedido aquí: ${URL_SEGUIMIENTO}${token}` : null,
    'Si necesitas cambiar el horario, contéstanos por aquí.',
  ].filter(Boolean).join('\n\n')
}

function tituloNombre(nombre) {
  return String(nombre || '').trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, s, l) => s + l.toUpperCase())
}

// Una fila por entrega (fecha + subtotal) para la imagen. Si la suma no
// cuadra con el subtotal del domicilio, se dibuja un solo renglón con el
// subtotal del domicilio: el número que cobra el repartidor manda.
async function entregasParaImagen(supabase, dom) {
  const subtotal = Number(dom.subtotal || 0)
  const unSoloRenglon = (cuantos) => [{ fecha: null, subtotal, articulos: Array.from({ length: Math.max(1, cuantos || 1) }, () => ({ cantidad: 1 })) }]
  if (dom.es_externo || !dom.entrega_ids?.length) {
    return unSoloRenglon(Array.isArray(dom.items_tienda) ? dom.items_tienda.length : 1)
  }
  const [{ data: pedidos }, { data: entregas }] = await Promise.all([
    supabase.from('pedidos').select('entrega_id, cantidad, precio_venta, estado, devuelto')
      .eq('cliente_id', dom.cliente_id).in('entrega_id', dom.entrega_ids),
    supabase.from('entregas').select('id, fecha_entrega').in('id', dom.entrega_ids),
  ])
  const vivos = (pedidos || []).filter(p => p.estado !== 'Entregado' && !p.devuelto)
  const porEntrega = new Map()
  for (const p of vivos) {
    if (!porEntrega.has(p.entrega_id)) porEntrega.set(p.entrega_id, [])
    porEntrega.get(p.entrega_id).push({ cantidad: p.cantidad || 1, precio: Number(p.precio_venta || 0) })
  }
  const fechaDe = new Map((entregas || []).map(e => [e.id, e.fecha_entrega]))
  const filas = [...porEntrega.entries()]
    .map(([id, articulos]) => ({ fecha: fechaDe.get(id) || null, articulos }))
    .sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')))
  const suma = filas.reduce((s, f) => s + f.articulos.reduce((t, a) => t + a.precio, 0), 0)
  if (!filas.length || Math.abs(suma - subtotal) > 0.5) return unSoloRenglon(vivos.length)
  return filas
}

async function registrar(supabase, fila) {
  try {
    await supabase.from('whatsapp_envios').insert(fila)
  } catch (err) {
    // La bitácora no debe tumbar un envío que sí funcionó.
    console.error('[whatsapp] no se pudo registrar en whatsapp_envios:', err?.message)
  }
}

export async function enviarDomicilioAgendadoPorWhatsapp(supabase, { domicilioId, enviadoPor = null }) {
  const { data: dom, error: errDom } = await supabase
    .from('domicilios')
    .select('id, cliente_id, es_externo, nombre_externo, telefono_externo, direccion, colonia, fecha_preferida, horario, hora_exacta, entrega_ids, items_tienda, subtotal, costo_envio, total, pago_anticipado_ext, seguimiento_token')
    .eq('id', domicilioId)
    .single()
  if (errDom || !dom) return { ok: false, mensaje: 'No se encontró el domicilio.' }

  let nombre = null
  let telefono = null
  if (dom.es_externo) {
    nombre = dom.nombre_externo
    telefono = dom.telefono_externo
  } else {
    const { data: cliente, error: errCliente } = await supabase
      .from('clientes')
      .select('id, nombre, telefono')
      .eq('id', dom.cliente_id)
      .single()
    if (errCliente || !cliente) return { ok: false, mensaje: 'No se encontró el cliente.' }
    nombre = cliente.nombre
    telefono = cliente.telefono
  }

  const telefono10 = a10Digitos(telefono)
  if (!telefono10) return { ok: false, mensaje: 'Ese cliente no tiene teléfono guardado.' }
  const waId = paraWaMe(telefono10)

  // Anticipos ya aplicados a la mercancía de este domicilio — mismo criterio
  // que getTotalAnticipos en app/admin/domicilios/page.js.
  let anticipos = 0
  if (dom.es_externo) {
    anticipos = Number(dom.pago_anticipado_ext || 0)
  } else if (dom.entrega_ids?.length) {
    const { data: pagos } = await supabase
      .from('pagos')
      .select('monto')
      .eq('cliente_id', dom.cliente_id)
      .ilike('tipo', 'anticipo')
      .in('entrega_id', dom.entrega_ids)
    anticipos = (pagos || []).reduce((s, p) => s + Number(p.monto || 0), 0)
  }

  // El anticipo se aplica primero a la mercancía y lo que sobra se aplica
  // al envío -- mismo criterio que getTotalAPagar en
  // app/admin/domicilios/page.js, que resta los anticipos del TOTAL
  // completo (mercancía + envío), no solo de la mercancía. Antes, si el
  // cliente transfería de más justo para cubrir también el envío, ese
  // sobrante se perdía (el Math.max(0, ...) de saldoMercancia lo
  // descartaba) y el aviso seguía mostrando el envío completo como
  // pendiente aunque ya estuviera pagado -- caso real: Rosa Icela
  // Santellano, domicilio del 18 sep 2026.
  const subtotal = Number(dom.subtotal || 0)
  const envioTotal = Number(dom.costo_envio || 0)
  const total = Math.max(0, subtotal + envioTotal - anticipos)
  const saldoMercancia = Math.max(0, subtotal - anticipos)
  const envio = total - saldoMercancia

  const direccion = [dom.direccion, dom.colonia].filter(Boolean).join(', ')
  // Solo el día -- Lalo pidió quitar el horario de este aviso.
  const diaProgramado = formatearFechaLarga(dom.fecha_preferida)

  const datos = { nombre, diaProgramado, direccion, saldoMercancia, envio, total }

  // Imagen del aviso. Si algo falla al dibujar o subir, se sigue con el
  // aviso de texto de siempre: que el cliente reciba algo es lo primero.
  let mediaId = null
  try {
    const png = await pngDomicilioAgendado({
      nombre,
      direccion: dom.direccion,
      colonia: dom.colonia,
      fecha: dom.fecha_preferida,
      horario: dom.horario,
      horaExacta: dom.hora_exacta,
      entregas: await entregasParaImagen(supabase, dom),
      subtotal,
      anticipos: Math.min(anticipos, subtotal + envioTotal),
      envio: envioTotal,
      total,
    })
    mediaId = await subirMediaWhatsapp(png, 'image/png', 'domicilio-agendado.png')
  } catch (err) {
    console.error('[whatsapp] no se pudo armar la imagen de domicilio agendado:', err.message)
  }

  let via = null
  let plantillaUsada = null
  try {
    const abierta = await ventanaAbierta(supabase, telefono10)
    if (abierta && mediaId) {
      via = 'libre'
      await enviarImagenLibre(waId, mediaId, captionImagen(datos, dom.seguimiento_token))
    } else if (abierta) {
      via = 'libre'
      await enviarTextoLibre(waId, textoLibre(datos))
    } else {
      via = 'plantilla'
      let conImagen = false
      if (mediaId && dom.seguimiento_token) {
        try {
          plantillaUsada = PLANTILLA_DOMICILIO_AGENDADO_IMAGEN.nombre
          await enviarPlantillaConImagenYBoton(
            waId, PLANTILLA_DOMICILIO_AGENDADO_IMAGEN, mediaId,
            PLANTILLA_DOMICILIO_AGENDADO_IMAGEN.parametros({ nombre: tituloNombre(nombre), diaCorto: diaConNombre(dom.fecha_preferida).toLowerCase() }),
            dom.seguimiento_token,
          )
          conImagen = true
        } catch (err) {
          // Lo normal mientras Meta no apruebe la plantilla nueva.
          console.error('[whatsapp] plantilla con imagen falló, se manda la de texto:', err.message)
        }
      }
      if (!conImagen) {
        plantillaUsada = PLANTILLA_DOMICILIO_AGENDADO.nombre
        await enviarPlantillaConImagen(waId, PLANTILLA_DOMICILIO_AGENDADO, null, PLANTILLA_DOMICILIO_AGENDADO.parametros(datos))
      }
    }

    await registrar(supabase, {
      tipo: 'domicilio_agendado', transaccion_id: null, cliente_id: dom.cliente_id,
      telefono: telefono10, via, plantilla: plantillaUsada, exito: true, enviado_por: enviadoPor,
    })
    return { ok: true, via }
  } catch (err) {
    console.error('[whatsapp] error mandando aviso de domicilio agendado:', err.message)
    await registrar(supabase, {
      tipo: 'domicilio_agendado', transaccion_id: null, cliente_id: dom.cliente_id,
      telefono: telefono10, via: via || 'libre', plantilla: plantillaUsada, exito: false,
      error: err.message, enviado_por: enviadoPor,
    })
    return { ok: false, mensaje: err.message }
  }
}
