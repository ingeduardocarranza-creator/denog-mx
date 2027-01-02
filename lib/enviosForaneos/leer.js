// Lectura de Envíos foráneos: los clientes con piezas listas y los envíos ya
// registrados, cada uno con su cuenta. Aquí no se guarda nada.
import { traerTodo } from '@/lib/traerTodo'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { ACTIVOS, SALIO, nombrePaqueteria, porEntrega, repartir, fuentes, r2 } from './cuentas'

// Lalo confirmó que los envíos de 2026 ya se los pagaron, aunque algunos no
// tengan el pago capturado: no se cobran ni se inventa un pago para cuadrarlos.
const SALDADOS_HASTA = '2027-01-01'
const PIEZA = 'id, cliente_id, descripcion, cantidad, apartado_fragil, imagen_url, estado, entrega_id'
const grupos = (lista, llave) => lista.reduce((m, x) => { (m[x[llave]] ||= []).push(x); return m }, {})
const pieza = (p, firmadas, entregas) => ({
  id: p.id, nombre: p.descripcion, cantidad: p.cantidad || 1, fragil: !!p.apartado_fragil,
  entrega_id: p.entrega_id, entrega_fecha: entregas[p.entrega_id]?.fecha_entrega || null,
  foto: !p.imagen_url ? null : p.imagen_url.startsWith('http') ? p.imagen_url : (firmadas[p.imagen_url] || null),
})
// Los ids van en la dirección de la consulta: de 150 en 150 para que no se corte.
async function porPartes(ids, consulta) {
  const l = [...new Set(ids.filter(Boolean))], partes = []
  for (let i = 0; i < l.length; i += 150) partes.push(l.slice(i, i + 150))
  return (await Promise.all(partes.map(x => traerTodo((a, b) => consulta(x).order('id').range(a, b))))).flat()
}

export async function leerEntregas(supabase) {
  const filas = await traerTodo((a, b) => supabase.from('entregas').select('id, fecha_entrega, estado').order('id').range(a, b))
  return Object.fromEntries(filas.map(e => [e.id, e]))
}
export const leerCuentas = async (supabase, ids) => {
  const [pedidos, pagos] = await Promise.all([
    porPartes(ids, l => supabase.from('pedidos').select('id, cliente_id, entrega_id, precio_venta, estado, pendiente_aprobacion').in('cliente_id', l)),
    porPartes(ids, l => supabase.from('pagos').select('id, cliente_id, entrega_id, monto, tipo, apartado_id, pedido_mercadito_id, envio_foraneo_id').in('cliente_id', l)),
  ])
  return { pedidos: grupos(pedidos, 'cliente_id'), pagos: grupos(pagos, 'cliente_id') }
}
const leerEnvios = supabase => traerTodo((a, b) => supabase.from('envios_foraneos').select('*').neq('estado', 'cancelado').order('creado_en', { ascending: false }).order('id').range(a, b))

// Un pedido "empacado" que no va en otro envío activo está listo para mandarse.
// Lo "comprado" todavía no llega a la tienda: solo se cuenta.
export async function leerPorEnviar(supabase, { conCuenta = true } = {}) {
  const [envios, pedidos, entregas] = await Promise.all([
    leerEnvios(supabase),
    traerTodo((a, b) => supabase.from('pedidos').select(PIEZA).in('estado', ['empacado', 'comprado']).eq('pendiente_aprobacion', false)
      .or('devuelto.is.null,devuelto.eq.false').order('id').range(a, b)),
    leerEntregas(supabase),
  ])
  const enEnvio = new Set(envios.filter(e => ACTIVOS.includes(e.estado)).flatMap(e => e.pedido_ids || []))
  const listas = pedidos.filter(p => p.cliente_id && p.estado === 'empacado' && !enEnvio.has(p.id))
  const ids = [...new Set(listas.map(p => p.cliente_id))]
  const suyas = grupos(listas, 'cliente_id'), susEnvios = grupos(envios, 'cliente_id')
  const faltan = grupos(pedidos.filter(p => p.estado === 'comprado'), 'cliente_id')
  const [clientes, firmadas, cuentas] = await Promise.all([
    porPartes(ids, l => supabase.from('clientes').select('id, nombre, telefono').in('id', l)),
    urlsFirmadas(supabase, listas.map(p => p.imagen_url).filter(Boolean), 3600),
    conCuenta ? leerCuentas(supabase, ids) : { pedidos: {}, pagos: {} },
  ])
  const ahora = new Date().toISOString()
  return clientes.map(c => {
    const piezas = suyas[c.id].map(p => pieza(p, firmadas, entregas))
      .sort((a, b) => String(a.entrega_fecha).localeCompare(String(b.entrega_fecha)) || String(a.nombre).localeCompare(String(b.nombre), 'es'))
    const salidos = (susEnvios[c.id] || []).filter(e => SALIO.includes(e.estado))
    const base = { id: c.id, nombre: c.nombre, telefono: c.telefono, listas: piezas.length, faltan: (faltan[c.id] || []).length, piezas, enviados: salidos.length, paqueteria: nombrePaqueteria(salidos[0]?.paqueteria), ultimo: Number(salidos[0]?.costo_envio) || 0 }
    if (!conCuenta) return base
    const peds = cuentas.pedidos[c.id] || [], pags = cuentas.pagos[c.id] || []
    const g = porEntrega(peds, pags)
    const { libre } = repartir({ envios: susEnvios[c.id] || [], pedidos: peds, pagos: pags, entregas })
    const van = [...new Set(piezas.map(p => p.entrega_id).filter(Boolean))]
    // De las entregas que van: lo que ya se usó en envíos pasados no cuenta.
    base.cuentas = Object.fromEntries(van.map(id => [id, { mercancia: g[id]?.mercancia || 0, pagado: r2((g[id]?.pagado || 0) - ((g[id]?.sobra || 0) - (libre[id] || 0))), sobra: libre[id] || 0 }]))
    base.otros = r2(fuentes({ libre, entregas, suyas: van, dia: ahora }).filter(id => !van.includes(id)).reduce((s, id) => s + libre[id], 0))
    return base
  }).sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'))
}

export async function leerRegistrados(supabase) {
  const [envios, entregas] = await Promise.all([leerEnvios(supabase), leerEntregas(supabase)])
  const ids = envios.map(e => e.cliente_id)
  const [clientes, piezas, cuentas, avisos] = await Promise.all([
    porPartes([...ids, ...envios.map(e => e.vendedor_id)], l => supabase.from('clientes').select('id, nombre, telefono').in('id', l)),
    porPartes(envios.flatMap(e => e.pedido_ids || []), l => supabase.from('pedidos').select(PIEZA).in('id', l)),
    leerCuentas(supabase, ids),
    porPartes(ids, l => supabase.from('whatsapp_envios').select('id, cliente_id, exito, error, creado_en').eq('tipo', 'envio_foraneo').in('cliente_id', l)),
  ])
  const firmadas = await urlsFirmadas(supabase, piezas.map(p => p.imagen_url).filter(Boolean), 3600)
  const cl = Object.fromEntries(clientes.map(c => [c.id, c])), pz = Object.fromEntries(piezas.map(p => [p.id, p])), por = grupos(envios, 'cliente_id')
  const pagos = Object.fromEntries(Object.entries(por).map(([id, l]) => [id, repartir({ envios: l, pedidos: cuentas.pedidos[id] || [], pagos: cuentas.pagos[id] || [], entregas }).envios]))
  return envios.map(e => {
    const fallo = e.estado === 'aprobado' ? avisos.filter(a => a.cliente_id === e.cliente_id && !a.exito).sort((a, b) => String(b.creado_en).localeCompare(String(a.creado_en)))[0]?.error : null
    let cuenta = pagos[e.cliente_id]?.[e.id] || { costo: r2(e.costo_envio), pagado: 0, falta: 0 }
    if (SALIO.includes(e.estado) && String(e.creado_en) < SALDADOS_HASTA) cuenta = { costo: cuenta.costo, pagado: cuenta.costo, falta: 0 }
    return {
      id: e.id, estado: e.estado, cliente_id: e.cliente_id, nombre: cl[e.cliente_id]?.nombre || 'Sin nombre', telefono: cl[e.cliente_id]?.telefono || '',
      paqueteria: nombrePaqueteria(e.paqueteria), guia: e.numero_guia || '', costo: cuenta.costo, pagado: cuenta.pagado, falta: cuenta.falta, notas: e.notas || '',
      en: e.aprobado_en || e.creado_en, por: cl[e.vendedor_id]?.nombre || '', fallo: fallo || null,
      fechas: (e.entrega_ids || []).map(id => entregas[id]?.fecha_entrega).filter(Boolean).sort(),
      piezas: (e.pedido_ids || []).map(id => pz[id]).filter(Boolean).map(p => pieza(p, firmadas, entregas)),
    }
  })
}
