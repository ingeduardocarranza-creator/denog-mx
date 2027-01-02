// Cobranza: quién tiene mercancía en tienda sin pagar, y qué aviso le toca.
//
// Reglas (decididas por Lalo, 13 oct 2026):
//  · Solo cuentan entregas 'en_tienda'. La 'futura' es la venta que todavía
//    se está haciendo: no es deuda y no entra ni al saldo ni a la imagen.
//  · Solo aparece quien tiene saldo. Quien ya pagó todo aunque no haya
//    recogido (se fue de la ciudad, etc.) no se cobra.
//  · Un solo mensaje por cliente, con el saldo de todas sus entregas pasadas.
//  · Aviso 1 "por vencer" (recordatorio_pedido_tienda): tiene al menos una
//    entrega todavía en plazo -- aunque además tenga otras vencidas. La fecha
//    del mensaje es la fecha límite más próxima de las que siguen en plazo.
//  · Aviso 2 "vencido" (recordatorio_pedido_vencido): TODAS sus entregas
//    pendientes ya vencieron. La fecha es la de la vencida más reciente.
//
//  · Entregas de antes del 5 dic: no se suman ni se mandan hasta que Lalo
//    confirma que sí se deben (pestaña "Revisar", 1 ene 2027).
//
// El saldo de cada entrega sale de netoDeGrupo, la misma fórmula del estado
// de cuenta -- para que el número de esta pantalla, el del mensaje y el de la
// imagen sean siempre el mismo.

import { netoDeGrupo } from '@/lib/estadosCuenta/dibujar'
import { sugerirFechaLimite } from '@/lib/entregas/fechaLimite'
import { a10Digitos } from '@/lib/whatsapp/telefono'
import { clave, esVieja, PAGOS_LIGADOS, situacion } from './estado'

const centavos = n => Math.round(n * 100) / 100
const ZONA = 'America/Hermosillo'

// PostgREST corta en 1000 filas por respuesta.
async function todas(consulta) {
  const PAGE = 1000
  let filas = []
  let desde = 0
  for (;;) {
    const { data, error } = await consulta.range(desde, desde + PAGE - 1)
    if (error) throw new Error(error.message)
    filas = filas.concat(data || [])
    if (!data || data.length < PAGE) return filas
    desde += PAGE
  }
}

// 'YYYY-MM-DD' de hoy en Hermosillo (Vercel corre en UTC: sin esto, después
// de las 5 pm "hoy" ya sería mañana).
export function hoyHermosillo(fecha = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha)
}

function diaYHora(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(fecha)
  const v = (t) => partes.find(p => p.type === t)?.value
  const dias = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  return { dia: dias[v('weekday')], minutos: (Number(v('hour')) % 24) * 60 + Number(v('minute')) }
}

// Horario de atención en tienda: L–V 10:00–19:00, sábado 10:00–17:00.
// Fuera de eso no se manda ningún recordatorio: un cobro a las 11 pm se
// siente agresivo y el cliente ni siquiera puede venir.
export const HORARIO_TEXTO = 'lunes a viernes 10am–7pm, sábado 10am–5pm'
export function dentroDeHorario(fecha = new Date()) {
  const { dia, minutos } = diaYHora(fecha)
  if (dia === 0) return false
  const cierre = dia === 6 ? 17 * 60 : 19 * 60
  return minutos >= 10 * 60 && minutos < cierre
}

// Los avisos automáticos corren a las 10 am y a mediodía (vercel.json).
export const yaSalieronHoy = (fecha = new Date()) => diaYHora(fecha).minutos >= 12 * 60 + 10

function diasEntre(desdeISO, hastaISO) {
  const a = new Date(desdeISO + 'T12:00:00')
  const b = new Date(hastaISO + 'T12:00:00')
  return Math.round((b - a) / 86400000)
}

// Arma la lista de cobranza. Con clienteId, solo ese cliente (para enviar).
export async function cargarCobranza(supabase, { clienteId = null } = {}) {
  const hoy = hoyHermosillo()

  const { data: entregas, error: eEnt } = await supabase.from('entregas').select('id, fecha_entrega, fecha_limite, estado')
  if (eEnt) throw new Error(eEnt.message)
  const enTienda = (entregas || []).filter(e => e.estado === 'en_tienda')
  const idsEnTienda = enTienda.map(e => e.id)
  if (idsEnTienda.length === 0) return { hoy, clientes: [] }

  // Mismos filtros que el estado de cuenta (lib/estadosCuenta/armar.js y
  // datosServidor.js): sin borradores de WhatsApp, sin lo que no llegó o se
  // canceló, sin lo pausado; y los pagos sin los envíos a domicilio.
  let qPedidos = supabase.from('pedidos')
    .select('cliente_id, entrega_id, estado, precio_venta')
    .eq('pendiente_aprobacion', false)
    .in('entrega_id', idsEnTienda)
    .not('estado', 'in', '("no_llego","Cancelado")')
  let qPagos = supabase.from('pagos')
    .select('cliente_id, entrega_id, monto, tipo')
    .not('tipo', 'in', '("Envío","Envío Foráneo")')
    .is('apartado_id', null)
    .in('entrega_id', idsEnTienda)
  if (clienteId) { qPedidos = qPedidos.eq('cliente_id', clienteId); qPagos = qPagos.eq('cliente_id', clienteId) }

  const [conPendientes, pagos, seguimiento] = await Promise.all([
    todas(qPedidos.order('creado_en').order('id')),
    todas(qPagos.order('creado_en').order('id')),
    todas(clienteId
      ? supabase.from('cobranza_seguimiento').select('*').eq('cliente_id', clienteId)
      : supabase.from('cobranza_seguimiento').select('*').order('cliente_id')),
  ])
  // Lo pausado en Empacado no se cobra; solo sirve para no llamar "pagó de más"
  // al dinero de algo que falta por llegar.
  const pedidos = conPendientes.filter(p => p.estado !== 'pendiente')
  const esperaAlgo = new Set(conPendientes.filter(p => p.estado === 'pendiente').map(p => `${p.cliente_id}|${p.entrega_id}`))

  // cliente -> entrega -> grupo
  const porCliente = {}
  for (const p of pedidos) {
    const cid = String(p.cliente_id)
    porCliente[cid] ||= {}
    porCliente[cid][p.entrega_id] ||= { pedidos: [], pagos: [] }
    porCliente[cid][p.entrega_id].pedidos.push(p)
  }
  for (const p of pagos) {
    const g = porCliente[String(p.cliente_id)]?.[p.entrega_id]
    if (g) g.pagos.push(p)
    // Igual que armarPorEntrega, un pago sin pedidos en esa entrega no baja el
    // saldo; queda como pagado de más, para revisarlo.
    else if (porCliente[String(p.cliente_id)]) porCliente[String(p.cliente_id)][p.entrega_id] = { pedidos: [], pagos: [p] }
  }

  const deudores = []
  for (const [cid, porEntrega] of Object.entries(porCliente)) {
    const seg = seguimiento.find(s => String(s.cliente_id) === cid) || null
    const revisado = seg?.revisado || []
    const falta = (tipo, eid) => !revisado.includes(clave(tipo, eid))
    const grupos = []
    const viejas = []
    const deMas = []
    const llevado = []
    for (const [eid, g] of Object.entries(porEntrega)) {
      const { neto, favor, totalEntregados } = netoDeGrupo(g)
      const ent = enTienda.find(e => String(e.id) === String(eid))
      if (String(ent.fecha_entrega).slice(0, 10) >= PAGOS_LIGADOS) {
        const fila = { entregaId: ent.id, fechaEntrega: ent.fecha_entrega }
        // Se llevó mercancía y sus pagos no la cubren.
        const sinPagar = centavos(totalEntregados - g.pagos.reduce((s, p) => s + Number(p.monto || 0), 0))
        if (sinPagar > 0.5 && falta('llevado', eid)) llevado.push({ ...fila, monto: sinPagar })
        if (favor > 0.5 && !esperaAlgo.has(`${cid}|${eid}`) && falta('favor', eid)) deMas.push({ ...fila, monto: centavos(favor) })
      }
      if (neto <= 0.5) continue
      const limite = ent.fecha_limite || sugerirFechaLimite(ent.fecha_entrega)
      const diasRestantes = limite ? diasEntre(hoy, limite) : null
      ;(esVieja(ent.fecha_entrega) && falta('vieja', eid) ? viejas : grupos).push({
        entregaId: ent.id,
        fechaEntrega: ent.fecha_entrega,
        fechaLimite: limite,
        limiteEstimado: !ent.fecha_limite,
        vencida: limite ? limite < hoy : false,
        diasRestantes,
        saldo: centavos(neto),
        pedidosEnTienda: g.pedidos.filter(p => p.estado !== 'Entregado').length,
      })
    }
    if (!grupos.length && !viejas.length && !llevado.length) continue
    for (const l of [grupos, viejas, deMas, llevado]) l.sort((a, b) => String(a.fechaEntrega).localeCompare(String(b.fechaEntrega)))

    const enPlazo = grupos.filter(g => !g.vencida)
    const vencidas = grupos.filter(g => g.vencida)
    const aviso = !grupos.length ? null : enPlazo.length > 0 ? 'por_vencer' : 'vencido'
    const fechaAviso = aviso === 'por_vencer'
      ? enPlazo.map(g => g.fechaLimite).filter(Boolean).sort()[0] || null
      : vencidas.map(g => g.fechaLimite).sort().reverse()[0] || null

    deudores.push({
      clienteId: cid,
      seg,
      grupos,
      viejas,
      // Si no se le va a cobrar nada, que haya pagado de más no importa aquí.
      deMas: grupos.length ? deMas : [],
      llevado,
      saldo: centavos(grupos.reduce((s, g) => s + g.saldo, 0)),
      pedidosEnTienda: grupos.reduce((s, g) => s + g.pedidosEnTienda, 0),
      entregasVencidas: vencidas.length,
      aviso,
      fechaAviso,
      diasAviso: fechaAviso ? diasEntre(hoy, fechaAviso) : null,
    })
  }
  if (deudores.length === 0) return { hoy, clientes: [] }

  const ids = deudores.map(d => d.clienteId)
  const [clientesRes, todosEnvios] = await Promise.all([
    supabase.from('clientes').select('id, nombre, telefono').in('id', ids),
    todas(supabase.from('whatsapp_envios')
      .select('cliente_id, creado_en, exito, error, enviado_por')
      .eq('tipo', 'recordatorio').in('cliente_id', ids)
      .order('creado_en', { ascending: false }).order('id')),
  ])
  if (clientesRes.error) throw new Error(clientesRes.error.message)
  const envios = todosEnvios.filter(e => e.exito)

  const telefonos = (clientesRes.data || []).map(c => a10Digitos(c.telefono)).filter(Boolean)
  const { data: ventanas } = telefonos.length
    ? await supabase.from('whatsapp_ventana').select('telefono, ultimo_mensaje_en').in('telefono', telefonos)
    : { data: [] }

  // Nombres de quien mandó cada recordatorio (el staff vive en clientes, con rol).
  const idsStaff = [...new Set(envios.map(e => e.enviado_por).filter(Boolean))]
  const { data: staff } = idsStaff.length
    ? await supabase.from('clientes').select('id, nombre').in('id', idsStaff)
    : { data: [] }
  const nombreStaff = (id) => (staff || []).find(s => String(s.id) === String(id))?.nombre?.split(' ')[0] || null

  const clientes = deudores.map(({ seg, ...d }) => {
    const cl = (clientesRes.data || []).find(c => String(c.id) === d.clienteId) || {}
    const tel10 = a10Digitos(cl.telefono)
    const susEnvios = envios.filter(e => String(e.cliente_id) === d.clienteId)
    const ultimo = susEnvios[0] || null
    const intento = todosEnvios.find(e => String(e.cliente_id) === d.clienteId)
    const ventana = (ventanas || []).find(v => v.telefono === tel10)
    const ultimoMensaje = ventana?.ultimo_mensaje_en || null

    const pausado = !!(seg?.pausado_hasta && seg.pausado_hasta >= hoy)
    const promesa = seg?.promesa_fecha
      ? { fecha: seg.promesa_fecha, nota: seg.promesa_nota || '', incumplida: seg.promesa_fecha < hoy }
      : null

    return {
      ...d,
      nombre: cl.nombre || 'Cliente',
      telefono: tel10 || '',
      recordatorios: {
        total: susEnvios.length,
        ultimoEn: ultimo?.creado_en || null,
        ultimoPor: ultimo ? nombreStaff(ultimo.enviado_por) : null,
        enviadoHoy: !!(ultimo && hoyHermosillo(new Date(ultimo.creado_en)) === hoy),
        // El más reciente no salió: se dice por qué, para reintentar.
        fallo: intento && !intento.exito ? { en: intento.creado_en, error: intento.error || '' } : null,
        historial: susEnvios.slice(0, 8).map(e => ({ en: e.creado_en, por: nombreStaff(e.enviado_por), automatico: !e.enviado_por })),
      },
      // "Respondió": nos escribió después del último recordatorio y todavía no
      // se le anota nada (una promesa o una pausa cuentan como atendido).
      respondioEn: ultimo && ultimoMensaje && new Date(ultimoMensaje) > new Date(ultimo.creado_en)
        && !((pausado || promesa) && new Date(seg.actualizado_en) > new Date(ultimoMensaje)) ? ultimoMensaje : null,
      ventana: !!ultimoMensaje && Date.now() - new Date(ultimoMensaje).getTime() < 24 * 60 * 60 * 1000,
      pausa: pausado ? { hasta: seg.pausado_hasta, nota: seg.pausa_nota || '' } : null,
      promesa,
    }
  })

  // Orden de urgencia: promesas incumplidas, luego lo más vencido, luego lo que
  // vence antes. La pantalla los separa por situación respetando este orden.
  const peso = (c) => ({ rev: 4, pausa: 3, prom: 2 })[situacion(c)] ?? (c.promesa?.incumplida || c.aviso === 'vencido' ? 0 : 1)
  clientes.sort((a, b) =>
    peso(a) - peso(b) ||
    (b.promesa?.incumplida ? 1 : 0) - (a.promesa?.incumplida ? 1 : 0) ||
    (a.diasAviso ?? 999) - (b.diasAviso ?? 999) ||
    a.nombre.localeCompare(b.nombre, 'es'))

  return { hoy, clientes }
}
