// Lo que comparten las rutas de Anticipos: leer las cuentas de los clientes y
// registrar o regresar dinero. Una sola forma de calcular lo que debe alguien.
import { traerTodo } from '@/lib/traerTodo'
import { TIPO_ANTICIPO_TIENDA, totalApartado } from '@/lib/pos/apartadosUtils'
import { r2, suma } from './reparto'

export const METODOS = ['Efectivo', 'Transferencia', 'Terminal']
const ENVIOS = ['Envío', 'Envío Foráneo']
// Lo que no se cobra: 'no_llego' sin llegar, 'pendiente' pausado en Empacado.
// Mismo criterio que el punto de venta y el estado de cuenta.
const NO_COBRABLES = ['cancelado', 'no_llego', 'pendiente', 'descartado']
export const cobrable = p => !NO_COBRABLES.includes(String(p.estado || '').toLowerCase())
export const pesos = n => `$${r2(n).toLocaleString('es-MX')}`
export const unicos = l => [...new Set(l.filter(Boolean))]

// Hora de la tienda, como la guarda `pagos` (sin zona).
export function horaLocal(f = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Hermosillo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(new Date(f)).replace(' ', 'T')
}

// Los ids viajan en la dirección de la consulta y tiene tope: por partes. Y
// siempre paginado, porque PostgREST corta en mil renglones sin avisar.
export async function porPartes(ids, consulta) {
  const grupos = []
  for (let i = 0; i < ids.length; i += 80) grupos.push(ids.slice(i, i + 80))
  return (await Promise.all(grupos.map(g => traerTodo((a, b) => consulta(g).range(a, b))))).flat()
}

// Las cuentas de unos clientes (todas sus entregas y apartados vivos), de unas
// entregas, o solo los apartados. Devuelve { cuentas: { [cliente_id]: [...] }, pagos }.
//
// · El envío es parte de lo que se debe aunque no sea mercancía. Cuando un
//   domicilio cubre varias entregas se cobra UNA vez, en la primera.
// · Aquí SÍ cuentan los pagos de envío: es la cuenta completa de la persona.
// · Quien pagó y se quedó sin artículos cobrables sigue saliendo: ese dinero
//   es suyo.
export async function leerCuentas(supabase, { clientes, entregas, soloApartados }) {
  const de = (q, campo = 'cliente_id') => clientes ? [clientes, g => q().in(campo, g)] : [entregas, g => q().in('entrega_id', g)]
  const conEnvio = (tabla, filtro) => {
    const q = () => filtro(supabase.from(tabla).select('id, cliente_id, costo_envio, entrega_ids'))
    return clientes ? porPartes(clientes, g => q().in('cliente_id', g).order('id')) : porPartes(entregas, g => q().overlaps('entrega_ids', g).order('id'))
  }
  const ap = () => supabase.from('apartados_tienda')
    .select('id, cliente_id, nombre_producto, cantidad, precio_unitario, estado, creado_en, productos_tienda!apartados_tienda_producto_id_fkey(imagen_url)').eq('estado', 'apartado')
  const [pedidos, pagos, domicilios, foraneos, apartados] = await Promise.all([
    soloApartados ? [] : porPartes(...de(() => supabase.from('pedidos')
      .select('id, cliente_id, entrega_id, precio_venta, estado, entregado_en').eq('pendiente_aprobacion', false).neq('estado', 'descartado').order('id'))),
    soloApartados ? [] : porPartes(...de(() => supabase.from('pagos')
      .select('id, cliente_id, entrega_id, apartado_id, monto, metodo, tipo, creado_en, pendiente_id').order('creado_en').order('id'))),
    soloApartados ? [] : conEnvio('domicilios', q => q.neq('estado', 'cancelado')),
    soloApartados ? [] : conEnvio('envios_foraneos', q => q.in('estado', ['aprobado', 'notificado'])),
    soloApartados ? traerTodo((a, b) => ap().order('creado_en').order('id').range(a, b)) : clientes ? porPartes(clientes, g => ap().in('cliente_id', g).order('creado_en').order('id')) : [],
  ])
  if (soloApartados) pagos.push(...await porPartes(apartados.map(a => a.id), g => supabase.from('pagos')
    .select('id, cliente_id, entrega_id, apartado_id, monto, metodo, tipo, creado_en, pendiente_id').in('apartado_id', g).order('creado_en').order('id')))

  const ids = entregas || unicos([...pedidos, ...pagos].map(x => x.entrega_id))
  const fechas = Object.fromEntries((await porPartes(ids, g => supabase.from('entregas').select('id, fecha_entrega').in('id', g).order('id'))).map(e => [e.id, e.fecha_entrega]))

  const m = new Map()
  const cuenta = (cliente, entrega) => {
    const k = cliente + entrega
    if (!m.has(k)) m.set(k, { id: entrega, tipo: 'entrega', cliente_id: cliente, fecha: fechas[entrega] || '', articulos: 0, mercancia: 0, envio: 0, foraneo: 0, recogio: null, pagos: [] })
    return m.get(k)
  }
  for (const p of pedidos) {
    if (!p.cliente_id || !p.entrega_id) continue
    const c = cuenta(p.cliente_id, p.entrega_id)
    if (!cobrable(p)) continue
    c.articulos++
    c.mercancia += Number(p.precio_venta) || 0
    if (p.entregado_en && (!c.recogio || p.entregado_en > c.recogio)) c.recogio = p.entregado_en
  }
  for (const g of pagos) if (g.cliente_id && g.entrega_id) cuenta(g.cliente_id, g.entrega_id).pagos.push(g)
  for (const [campo, filas] of [['envio', domicilios], ['foraneo', foraneos]]) {
    for (const d of filas) { const c = m.get(d.cliente_id + (d.entrega_ids || [])[0]); if (c) c[campo] += Number(d.costo_envio) || 0 }
  }
  for (const a of apartados) {
    m.set(a.id, {
      id: a.id, tipo: 'apartado', cliente_id: a.cliente_id, fecha: a.creado_en, producto: a.nombre_producto, piezas: Number(a.cantidad) || 1,
      foto: a.productos_tienda?.imagen_url || null, articulos: 1, mercancia: totalApartado(a), envio: 0, foraneo: 0, recogio: null,
      pagos: pagos.filter(p => p.apartado_id === a.id && p.tipo !== 'Envío'),
    })
  }

  const cuentas = {}
  for (const c of m.values()) {
    c.total = r2(c.mercancia + c.envio + c.foraneo)
    c.pagado = suma(c.pagos, p => p.monto)
    // Sin nada que cobrar ni nada pagado, no es una cuenta.
    if (!c.articulos && !c.pagado) continue
    if (!c.articulos) { c.total = Math.min(c.total, c.pagado) }
    c.saldo = r2(c.total - c.pagado);
    (cuentas[c.cliente_id] ||= []).push(c)
  }
  return { cuentas, pagos }
}

// Da de alta un abono o una transferencia, en una o varias cuentas de la misma
// persona. Todas las partes se insertan en UNA instrucción: o entran todas o
// ninguna. Con `pendiente_id` es una transferencia y su comprobante se cierra
// aquí mismo; aplicar y cerrar nunca son dos acciones separadas.
//
// partes: [{ cuenta, monto }]; a_favor: { cuenta, monto }, solo en una entrega.
// Devuelve { mal } o { confirmar } o { pagos }.
export async function registrar(supabase, sesion, d) {
  const { pendiente_id, cliente_id, confirmar } = d
  const partes = Array.isArray(d.partes) ? d.partes : []
  const extra = d.a_favor?.cuenta ? [{ ...d.a_favor, favor: true }] : []
  const todas = [...partes, ...extra]
  if (!cliente_id || !todas.length) return { mal: 'Faltan datos para registrar el dinero' }
  if (todas.some(p => !p.cuenta || !(Number(p.monto) > 0))) return { mal: 'Hay un monto que no es válido' }
  if (new Set(partes.map(p => p.cuenta)).size !== partes.length) return { mal: 'Una cuenta viene repetida' }

  let creado_en, metodo = 'Transferencia', tipo = 'Anticipo'
  if (pendiente_id) {
    // Dos toques seguidos no deben aplicar el mismo dinero dos veces.
    const [comp, ya] = await Promise.all([
      supabase.from('pendientes').select('id, creado_en, tipo, estado').eq('id', pendiente_id).maybeSingle(),
      supabase.from('pagos').select('id').eq('pendiente_id', pendiente_id).limit(1),
    ])
    if (comp.error || ya.error) return { mal: (comp.error || ya.error).message }
    if (!comp.data || comp.data.tipo !== 'comprobante') return { mal: 'Ese comprobante no existe' }
    if (ya.data.length) return { mal: 'Esta transferencia ya está aplicada' }
    if (comp.data.estado === 'descartado') return { mal: 'Esta transferencia se quitó de la lista' }
    creado_en = comp.data.creado_en
  } else {
    if (!METODOS.includes(d.metodo)) return { mal: 'Elige cómo pagó' }
    metodo = d.metodo
    if (d.mostrador) tipo = 'Venta Liquidación'
    const ahora = horaLocal(), f = String(d.fecha || ahora.slice(0, 10))
    if (!/^\d{4}-\d\d-\d\d$/.test(f) || Number.isNaN(Date.parse(f)) || f > ahora.slice(0, 10)) return { mal: 'La fecha no es válida' }
    creado_en = f === ahora.slice(0, 10) ? ahora : `${f}T12:00:00`
  }

  const { cuentas, pagos } = await leerCuentas(supabase, { clientes: [cliente_id] })
  const suyas = cuentas[cliente_id] || [], filas = []
  for (const p of todas) {
    const c = suyas.find(x => x.id === p.cuenta)
    if (!c) return { mal: 'Una de las cuentas ya no está o no es de esta persona. Actualiza la pantalla.' }
    if (p.favor) {
      if (c.tipo !== 'entrega') return { mal: 'Solo una entrega puede quedar con dinero a favor' }
    } else if (Number(p.monto) > c.saldo + 0.01) return { mal: `Ahí solo debe ${pesos(Math.max(0, c.saldo))}. Actualiza la pantalla.` }
    const ya = filas.find(f => f.entrega_id === c.id)
    if (ya) ya.monto = r2(ya.monto + Number(p.monto))
    else filas.push({
      cliente_id, vendedor_id: sesion.id, pendiente_id: pendiente_id || null, creado_en, metodo, monto: r2(p.monto),
      ...(c.tipo === 'entrega' ? { entrega_id: c.id, apartado_id: null, tipo } : { entrega_id: null, apartado_id: c.id, tipo: TIPO_ANTICIPO_TIENDA }),
    })
  }

  // No bloquea (dos abonos iguales el mismo día existen), pero pide confirmar:
  // el error caro aquí es capturar dos veces el mismo dinero.
  if (!confirmar) {
    const dia = String(creado_en).slice(0, 10), montos = [suma(filas, f => f.monto), ...filas.map(f => f.monto)]
    const igual = pagos.find(p => montos.includes(r2(p.monto)) && !ENVIOS.includes(p.tipo) && String(p.creado_en).slice(0, 10) === dia)
    if (igual) return { confirmar: `Ya tiene un pago de ${pesos(igual.monto)} ese mismo día. ¿De verdad es otro dinero?` }
  }

  const { data, error } = await supabase.from('pagos').insert(filas).select('id')
  if (error) return { mal: error.message }
  if (pendiente_id) {
    const { error: e } = await supabase.from('pendientes')
      .update({ estado: 'resuelto', resuelto_por: sesion.id, resuelto_en: new Date().toISOString() }).eq('id', pendiente_id)
    // El dinero ya entró y el comprobante ya no sale en la lista (tiene pago).
    if (e) console.error('[anticipos] no se cerró el comprobante', pendiente_id, e.message)
  }
  return { pagos: data.map(p => p.id) }
}

// Cancelar, no borrar. La fila se copia completa a pagos_cancelados con el
// motivo y quién lo hizo, y sale de los saldos porque ya no está en pagos.
export async function cancelar(supabase, sesion, pagos, motivo) {
  const { error } = await supabase.from('pagos_cancelados').insert(pagos.map(p => ({ ...p, cancelado_por: sesion.id, cancelado_motivo: motivo })))
  if (error) return error.message
  const r = await supabase.from('pagos').delete().in('id', pagos.map(p => p.id))
  return r.error?.message || null
}

// El comprobante vuelve a la lista: su dinero sigue sin aplicarse.
export const reabrir = (supabase, id) => supabase.from('pendientes').update({ estado: 'visto', resuelto_por: null, resuelto_en: null }).eq('id', id)
