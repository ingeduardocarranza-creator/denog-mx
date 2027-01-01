// Todo lo que necesita /admin/estados-cuenta en una sola lectura: las cuentas
// (con el mismo armado que se manda), a quién ya se le envió, si algo cambió
// después y quién tiene la ventana de 24 h abierta.
import { armarPorEntrega } from './armar'
import { cargarFilas, porPartes, todas } from './datosServidor'
import { cambiosDespues, ponerAlDia } from './lista'
import { grupoDeApartados } from '@/lib/pos/apartadosUtils'
import { a10Digitos } from '@/lib/whatsapp/telefono'

const DIA = 24 * 60 * 60 * 1000
const FUERA = ['no_llego', 'pendiente', 'Cancelado', 'descartado']
// 'YYYY-MM-DDTHH:mm:ss' en Hermosillo, como guarda la base lo demás.
const horaLocal = f => new Date(f).toLocaleString('sv-SE', { timeZone: 'America/Hermosillo' }).replace(' ', 'T')
const de = (l, k = 'cliente_id') => l.reduce((m, x) => { (m[x[k]] ||= []).push(x); return m }, {})

// Lo pagado de más en otras entregas. Solo se avisa: descontarlo lo decide Lalo.
function pagadoDeMas(pedidos, pagos, entregas, entregaId) {
  return entregas.filter(e => e.id !== entregaId).flatMap(e => {
    const suyos = pedidos.filter(p => p.entrega_id === e.id)
    if (suyos.some(p => p.estado === 'pendiente')) return []   // ese dinero es de lo que falta por llegar
    const compra = suyos.filter(p => !FUERA.includes(p.estado)).reduce((s, p) => s + (Number(p.precio_venta) || 0), 0)
    const pago = pagos.filter(p => p.entrega_id === e.id && !p.apartado_id).reduce((s, p) => s + (Number(p.monto) || 0), 0)
    return pago - compra > 0.5 ? [{ fecha: e.fecha_entrega, monto: Math.round((pago - compra) * 100) / 100 }] : []
  })
}

// Último envío bueno de cada cliente, y la falla si fue después de ese.
function resumirEnvios(filas) {
  const m = {}
  for (const f of filas) {   // de viejo a nuevo
    const a = (m[f.cliente_id] ||= { en: null, fallo: null })
    if (f.exito) { a.en = f.creado_en; a.fallo = null } else a.fallo = f.error || 'No salió'
  }
  return m
}

async function bitacoraDesde(supabase, desde) {
  try {
    return await todas(supabase.from('bitacora')
      .select('registro_id, operacion, cambios, ocurrio_en, cliente:antes->>cliente_id, entrega:antes->>entrega_id, cliente2:despues->>cliente_id, entrega2:despues->>entrega_id, estado_antes:antes->>estado, estado_despues:despues->>estado')
      .eq('tabla', 'pedidos').gte('ocurrio_en', desde)
      .or('operacion.eq.DELETE,cambios.ov.{precio_venta,cantidad,entrega_id,cliente_id,pendiente_aprobacion},and(cambios.cs.{estado},or(antes->>estado.in.(no_llego,pendiente,Cancelado,descartado),despues->>estado.in.(no_llego,pendiente,Cancelado,descartado)))')
      .order('id'))
  } catch (e) {
    // Sin la bitácora solo se pierde el aviso de que algo cambió.
    console.error('[estados-cuenta] no se pudo leer la bitácora:', e.message)
    return []
  }
}

// Con `clienteId` y sin entrega: la última entrega en la que compró.
async function ultimaEntrega(supabase, clienteId) {
  const { data, error } = await supabase.from('pedidos').select('entrega_id, entregas!inner(fecha_entrega)')
    .eq('cliente_id', clienteId).eq('pendiente_aprobacion', false).not('estado', 'in', '("Cancelado","descartado")')
  if (error) throw new Error(error.message)
  return (data || []).sort((a, b) => String(b.entregas.fecha_entrega).localeCompare(String(a.entregas.fecha_entrega)))[0]?.entrega_id || null
}

// Alguien sin encargos: solo lo que tenga apartado en la tienda.
async function soloApartados(supabase, clienteId) {
  const [c, a, p] = await Promise.all([
    supabase.from('clientes').select('id, nombre, telefono, codigo_recoleccion').eq('id', clienteId).maybeSingle(),
    supabase.from('apartados_tienda').select('id, cliente_id, nombre_producto, cantidad, precio_unitario, estado, creado_en').eq('cliente_id', clienteId).eq('estado', 'apartado').order('creado_en'),
    supabase.from('pagos').select('*').eq('cliente_id', clienteId).not('apartado_id', 'is', null),
  ])
  const mal = [c, a, p].find(r => r.error)
  if (mal) throw new Error(mal.error.message)
  if (!c.data) return []
  const g = grupoDeApartados(a.data || [], p.data || [])
  return g ? [ponerAlDia({ cliente: { id: c.data.id, nombre: c.data.nombre, telefono: c.data.telefono || '', codigoRecoleccion: c.data.codigo_recoleccion || '', sinLlegar: [] }, grupos: [g] })] : []
}

export async function cargarPantalla(supabase, { entregaId = null, clienteId = null }) {
  if (!entregaId) entregaId = await ultimaEntrega(supabase, clienteId)
  if (!entregaId) return { entrega_id: null, lista: await soloApartados(supabase, clienteId) }

  let qEnvios = supabase.from('whatsapp_envios').select('cliente_id, exito, error, creado_en')
    .eq('tipo', 'estado_cuenta').eq('entrega_id', entregaId).order('creado_en').order('id')
  if (clienteId) qEnvios = qEnvios.eq('cliente_id', clienteId)
  const [filas, envios] = await Promise.all([
    cargarFilas(supabase, entregaId, { clienteId, conApartados: true }),
    todas(qEnvios).then(resumirEnvios),
  ])
  const armados = armarPorEntrega({ ...filas, soloEsta: true })
  const primero = Object.values(envios).map(e => e.en).filter(Boolean).sort()[0]
  const tels = armados.map(d => a10Digitos(d.cliente.telefono)).filter(Boolean)
  const [bitacora, ventanas] = await Promise.all([
    primero ? bitacoraDesde(supabase, horaLocal(primero)) : [],
    porPartes(tels, l => supabase.from('whatsapp_ventana').select('telefono, ultimo_mensaje_en').in('telefono', l).order('telefono')),
  ])
  const abierta = new Set(ventanas.filter(v => Date.now() - new Date(v.ultimo_mensaje_en).getTime() < DIA).map(v => v.telefono))
  const pedidos = de(filas.todosPedidos), pagos = de(filas.todosPagos)

  return {
    entrega_id: entregaId,
    lista: armados.map(d => {
      const id = d.cliente.id, envio = envios[id] || null
      const mios = pedidos[id] || [], susPagos = pagos[id] || []
      const cambio = envio?.en ? cambiosDespues({
        desde: horaLocal(envio.en),
        pedidos: mios.filter(p => p.entrega_id === entregaId),
        pagos: susPagos.filter(p => p.entrega_id === entregaId && !p.apartado_id),
        bitacora: bitacora.filter(b => (b.cliente === id && b.entrega === entregaId) || (b.cliente2 === id && b.entrega2 === entregaId)),
      }) : null
      return {
        ...ponerAlDia({ ...d, entregaId }, { envio, cambio }),
        libre: abierta.has(a10Digitos(d.cliente.telefono)),
        deMas: pagadoDeMas(mios, susPagos, filas.entregas, entregaId),
      }
    }),
  }
}
