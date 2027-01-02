// Avisos al teléfono por Expo Push (la app de Denog usa expo-notifications).
// Los tokens viven en push_tokens; se registran desde la app al iniciar sesión.
// Nunca lanza error: si el aviso falla, la operación que lo pidió sigue igual.

const EXPO_URL = 'https://exp.host/--/api/v2/push/send'

async function tokensDe(supabase, { usuarioIds, roles }) {
  let q = supabase.from('push_tokens').select('token').eq('activo', true)
  if (usuarioIds?.length) q = q.in('usuario_id', usuarioIds)
  else if (roles?.length) q = q.in('rol', roles)
  else return []
  const { data } = await q
  return [...new Set((data || []).map(r => r.token))]
}

export async function enviarPush(supabase, { usuarioIds, roles, titulo, cuerpo, datos = {} }) {
  try {
    const tokens = await tokensDe(supabase, { usuarioIds, roles })
    if (!tokens.length) return { enviados: 0 }
    let enviados = 0
    for (let i = 0; i < tokens.length; i += 100) {
      const lote = tokens.slice(i, i + 100)
      const mensajes = lote.map(to => ({ to, title: titulo, body: cuerpo, data: datos, sound: 'default', priority: 'high' }))
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' }
      if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`
      const res = await fetch(EXPO_URL, { method: 'POST', headers, body: JSON.stringify(mensajes) })
      const json = await res.json().catch(() => null)
      const tickets = json?.data || []
      const muertos = []
      tickets.forEach((t, k) => {
        if (t?.status === 'ok') enviados++
        else if (t?.details?.error === 'DeviceNotRegistered') muertos.push(lote[k])
      })
      if (muertos.length) {
        await supabase.from('push_tokens')
          .update({ activo: false, ultimo_error: 'DeviceNotRegistered', actualizado_en: new Date().toISOString() })
          .in('token', muertos)
      }
    }
    return { enviados }
  } catch (e) {
    console.error('[push] no se pudo enviar:', e?.message)
    return { enviados: 0 }
  }
}

// Aviso al equipo (admin y colaboradores) de un domicilio recién agendado.
export async function avisarDomicilioNuevo(supabase, domicilio) {
  let nombre = domicilio.nombre_externo || ''
  if (!nombre && domicilio.cliente_id) {
    const { data } = await supabase.from('clientes').select('nombre').eq('id', domicilio.cliente_id).maybeSingle()
    nombre = data?.nombre || 'Cliente'
  }
  const cuando = [domicilio.fecha_preferida, domicilio.horario].filter(Boolean).join(' · ')
  return enviarPush(supabase, {
    roles: ['admin', 'vendedor'],
    titulo: '🚚 Nuevo domicilio',
    cuerpo: `${nombre}${domicilio.colonia ? ` · ${domicilio.colonia}` : ''}${cuando ? `\n${cuando}` : ''}`,
    datos: { tipo: 'domicilio_nuevo', domicilio_id: domicilio.id },
  })
}

// Aviso al equipo de un pedido del Mercadito: hay que buscar las piezas.
export async function avisarPedidoMercadito(supabase, pedido) {
  const { data } = pedido.cliente_id ? await supabase.from('clientes').select('nombre').eq('id', pedido.cliente_id).maybeSingle() : {}
  return enviarPush(supabase, {
    roles: ['admin', 'vendedor'],
    titulo: 'Pedido nuevo del Mercadito',
    cuerpo: `${data?.nombre || pedido.invitado_nombre || 'Un cliente'}: ${(pedido.items || []).map(i => i.nombre).join(', ')}`,
    datos: { tipo: 'mercadito_nuevo', pedido_id: pedido.id },
  })
}

// Aviso al cliente cuando cambia su domicilio. Apagado hasta que exista
// PUSH_CLIENTES=si en Vercel (es un mensaje que llega a clientes).
const TEXTO_CLIENTE = {
  confirmado: ['✅ Tu domicilio está confirmado', 'Ya tenemos tu domicilio agendado.'],
  en_camino: ['🚚 Tu pedido va en camino', 'El repartidor de Denog ya salió con tu pedido.'],
  entregado: ['📦 Pedido entregado', '¡Gracias por comprar con Denog!'],
}
export async function avisarClienteDomicilio(supabase, { cliente_id, estado }) {
  if (process.env.PUSH_CLIENTES !== 'si' || !cliente_id || !TEXTO_CLIENTE[estado]) return { enviados: 0 }
  const [titulo, cuerpo] = TEXTO_CLIENTE[estado]
  return enviarPush(supabase, { usuarioIds: [cliente_id], titulo, cuerpo, datos: { tipo: 'domicilio_estado', estado } })
}
