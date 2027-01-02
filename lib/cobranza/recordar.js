// Manda el recordatorio de cobranza a UN cliente por WhatsApp.
//
// Igual que el estado de cuenta (lib/whatsapp/enviarDocumentos.js): si el
// cliente nos escribió en las últimas 24 h va como mensaje libre con la
// imagen; si no, como plantilla aprobada. Queda registrado en
// whatsapp_envios con tipo 'recordatorio' -- de ahí sale "último
// recordatorio" y el candado de uno por día.

import { cargarCobranza, dentroDeHorario, hoyHermosillo, HORARIO_TEXTO } from './calcular'
import { cargarEstadosDeCuenta } from '@/lib/estadosCuenta/datosServidor'
import { esVieja, motivoNoEnviar } from './estado'
import { soloPorRecoger } from '@/lib/estadosCuenta/armar'
import { pngEstadoCuenta } from '@/lib/estadosCuenta/servidor'
import { paraWaMe } from '@/lib/whatsapp/telefono'
import { subirMediaWhatsapp, enviarImagenLibre, enviarPlantillaConImagen, ventanaAbierta } from '@/lib/whatsapp/enviar'
import { PLANTILLA_RECORDATORIO_TIENDA, PLANTILLA_RECORDATORIO_VENCIDO } from '@/lib/whatsapp/plantillas'
import { avisoParaDia } from './automatico'

async function registrar(supabase, fila) {
  try {
    await supabase.from('whatsapp_envios').insert(fila)
  } catch (err) {
    console.error('[cobranza] no se pudo registrar en whatsapp_envios:', err?.message)
  }
}

// Imagen del estado de cuenta SOLO con entregas pasadas (en tienda).
// Se ancla en la entrega más reciente del cliente -- aunque sea la futura --
// porque así armarPorEntrega deja de las entregas anteriores únicamente lo
// pendiente de recoger. Después se quita la futura.
// cache (opcional, lo usa el cron de avisos automáticos): guarda el estado de
// cuenta de cada entrega ancla para no volver a leer toda la base por cada
// cliente. El botón "Recordar" no lo pasa y funciona igual que antes.
// desde (opcional): solo entregas con fecha_entrega >= desde (los avisos
// automáticos solo cobran desde la entrega del 5 dic).
// c: el cliente ya calculado; de las entregas viejas solo salen las confirmadas.
async function datosImagen(supabase, c, cache = null, desde = null) {
  const clienteId = c.clienteId
  const confirmadas = new Set(c.grupos.map(g => String(g.entregaId)))
  const [{ data: suyos, error }, { data: entregas, error: eEnt }] = await Promise.all([
    supabase.from('pedidos').select('entrega_id')
      .eq('cliente_id', clienteId).eq('pendiente_aprobacion', false)
      .not('entrega_id', 'is', null),
    supabase.from('entregas').select('id, fecha_entrega'),
  ])
  if (error || eEnt) throw new Error((error || eEnt).message)
  const susIds = new Set((suyos || []).map(p => String(p.entrega_id)))
  const ancla = (entregas || [])
    .filter(e => susIds.has(String(e.id)))
    .sort((a, b) => String(b.fecha_entrega).localeCompare(String(a.fecha_entrega)))[0]?.id
  if (!ancla) throw new Error('No se encontró ninguna entrega de este cliente')

  let lista
  if (cache) {
    if (!cache.has(ancla)) cache.set(ancla, cargarEstadosDeCuenta(supabase, ancla))
    lista = await cache.get(ancla)
  } else {
    lista = await cargarEstadosDeCuenta(supabase, ancla, { clienteId })
  }
  const datos = lista.find(d => String(d.cliente.id) === String(clienteId))
  if (!datos) throw new Error('No se pudo armar el estado de cuenta')
  const grupos = datos.grupos.filter(g => g.entrega && g.entrega.estado === 'en_tienda' &&
    (!desde || String(g.entrega.fecha_entrega).slice(0, 10) >= desde) &&
    (!esVieja(g.entrega.fecha_entrega) || confirmadas.has(String(g.entrega.id))))
  // El recordatorio cobra lo que falta por recoger: no se listan los
  // artículos que el cliente ya se llevó y pagó (pedido de Lalo, 14 dic 2026).
  return { ...datos, grupos: soloPorRecoger(grupos) }
}

// El mensaje que le toca: plantilla, datos y el texto completo para enseñarlo.
function mensajeDe(c, libre) {
  const plantilla = c.aviso === 'vencido' ? PLANTILLA_RECORDATORIO_VENCIDO : PLANTILLA_RECORDATORIO_TIENDA
  // Si la fecha límite es hoy, el aviso dice "Hoy es tu último día".
  const ultimoDia = c.aviso === 'por_vencer' && c.fechaAviso === hoyHermosillo()
  const vars = { nombre: c.nombre.split(' ')[0], saldo: c.saldo, fecha: c.fechaAviso, ultimoDia }
  return { plantilla, vars, texto: libre ? plantilla.textoLibre(vars) : plantilla.textoPlantilla(vars) }
}

// Lo mismo que se mandaría, sin mandarlo: para enseñarlo antes de confirmar.
export async function vistaRecordatorio(supabase, clienteId) {
  const { clientes } = await cargarCobranza(supabase, { clienteId })
  const c = clientes[0]
  if (!c?.grupos.length || !c.fechaAviso) return { ok: false, mensaje: 'Este cliente no tiene nada que recordarle.' }
  const libre = await ventanaAbierta(supabase, c.telefono)
  return { ok: true, saldo: c.saldo, texto: mensajeDe(c, libre).texto, datos: await datosImagen(supabase, c) }
}

// lote: viene de "Recordar a todos"; ahí tampoco sale a quien prometió pasar
// ni a quien ya contestó.
export async function enviarRecordatorio(supabase, { clienteId, enviadoPor = null, cache = null, desde = null, lote = false }) {
  if (!dentroDeHorario()) {
    return { ok: false, mensaje: `Fuera de horario. Los recordatorios solo salen ${HORARIO_TEXTO}.` }
  }

  const { clientes } = await cargarCobranza(supabase, { clienteId })
  let c = clientes[0]
  // Avisos automáticos: solo cuenta lo de las entregas desde `desde`. Lo de
  // entregas anteriores ni se suma al saldo ni sale en la imagen.
  if (c && desde) {
    const grupos = c.grupos.filter(g => String(g.fechaEntrega).slice(0, 10) >= desde)
    c = grupos.length
      ? { ...c, grupos, saldo: grupos.reduce((t, g) => t + g.saldo, 0), ...avisoParaDia(grupos, hoyHermosillo()) }
      : null
  }
  if (!c || (!c.grupos.length && !c.viejas.length)) return { ok: false, omitido: true, mensaje: 'Este cliente ya no tiene saldo pendiente en entregas pasadas.' }
  const motivo = motivoNoEnviar(c, { lote })
  if (motivo) return { ok: false, omitido: true, mensaje: `A ${c.nombre} no se le mandó. ${motivo}.` }

  const { plantilla, vars } = mensajeDe(c)
  const waId = paraWaMe(c.telefono)

  let via = null
  try {
    const datos = await datosImagen(supabase, c, cache, desde)
    const png = await pngEstadoCuenta(datos, {})
    const mediaId = await subirMediaWhatsapp(png, 'image/png', `estado-de-cuenta-${c.nombre}.png`)

    let messageId
    if (await ventanaAbierta(supabase, c.telefono)) {
      via = 'libre'
      messageId = await enviarImagenLibre(waId, mediaId, plantilla.textoLibre(vars))
    } else {
      via = 'plantilla'
      messageId = await enviarPlantillaConImagen(waId, plantilla, mediaId, plantilla.parametros(vars))
    }

    await registrar(supabase, {
      tipo: 'recordatorio', cliente_id: clienteId, telefono: c.telefono, via,
      // Se guarda el nombre aunque haya ido libre: así se sabe qué aviso fue.
      plantilla: plantilla.nombre, exito: true, meta_message_id: messageId, enviado_por: enviadoPor,
    })
    return { ok: true, via, aviso: c.aviso, saldo: c.saldo }
  } catch (err) {
    console.error('[cobranza] error mandando recordatorio:', err.message)
    await registrar(supabase, {
      tipo: 'recordatorio', cliente_id: clienteId, telefono: c.telefono, via: via || 'plantilla',
      plantilla: plantilla.nombre, exito: false, error: err.message, enviado_por: enviadoPor,
    })
    return { ok: false, mensaje: err.message }
  }
}
