// Carga de datos del estado de cuenta, del lado del servidor.
//
// Trae exactamente las mismas filas que pide la pantalla del panel
// (/api/reportes/pedidos y /api/reportes/pagos) y las pasa por el mismo
// armarPorEntrega. Si esto se desviara, la imagen que enviamos por WhatsApp
// diria un saldo distinto al que ve el equipo en pantalla.

import { armarPorEntrega } from './armar'

// PostgREST corta en 1000 filas por respuesta.
export async function todas(consulta) {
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

// Un filtro con cientos de clientes no cabe en una sola dirección: va por partes.
export async function porPartes(ids, consulta) {
  const partes = []
  for (let i = 0; i < ids.length; i += 80) partes.push(ids.slice(i, i + 80))
  return (await Promise.all(partes.map(l => todas(consulta(l))))).flat()
}

// Las filas de los clientes de una entrega (o de uno solo, con `clienteId`).
// Antes se leían todos los pedidos y pagos de la tienda en cada envío: más de
// tres segundos por cliente.
export async function cargarFilas(supabase, entregaId, { clienteId = null, conApartados = false } = {}) {
  const qPedidos = () => supabase
    .from('pedidos')
    .select('*, clientes!pedidos_cliente_id_fkey(nombre, telefono)')
    .eq('pendiente_aprobacion', false)   // los borradores de WhatsApp no son cuenta
    .order('creado_en').order('id')
  let qEntrega = qPedidos().eq('entrega_id', entregaId)
  if (clienteId) qEntrega = qEntrega.eq('cliente_id', clienteId)

  const [pedidosDeLaEntrega, entregasRes] = await Promise.all([todas(qEntrega), supabase.from('entregas').select('*')])
  if (entregasRes.error) throw new Error(entregasRes.error.message)
  const ids = [...new Set(pedidosDeLaEntrega.map(p => p.cliente_id).filter(Boolean))]

  const [todosPedidos, todosPagos, clientes, apartados] = await Promise.all([
    porPartes(ids, l => qPedidos().in('cliente_id', l)),
    // Sin los envíos: el estado de cuenta es de la mercancía. El domicilio se
    // cobra y se reporta aparte.
    porPartes(ids, l => supabase.from('pagos').select('*, clientes!pagos_cliente_id_fkey(nombre)').not('tipo', 'in', '("Envío","Envío Foráneo")').in('cliente_id', l).order('creado_en').order('id')),
    porPartes(ids, l => supabase.from('clientes').select('id, nombre, telefono, rol, codigo_recoleccion').in('id', l).order('id')),
    conApartados ? porPartes(ids, l => supabase.from('apartados_tienda')
      .select('id, cliente_id, nombre_producto, cantidad, precio_unitario, estado, creado_en')
      .eq('estado', 'apartado').in('cliente_id', l)
      .order('creado_en').order('id')) : undefined,
  ])
  return { pedidosDeLaEntrega, todosPedidos, todosPagos, entregas: entregasRes.data || [], clientes, apartados, entregaId }
}

// `conApartados`: es el estado de cuenta que se le manda al cliente, con el
// grupo de apartados de tienda y sin repetir entregas ya recogidas. Los
// recordatorios y tickets no lo piden.
export async function cargarEstadosDeCuenta(supabase, entregaId, { conApartados = false, clienteId = null } = {}) {
  return armarPorEntrega({ ...await cargarFilas(supabase, entregaId, { clienteId, conApartados }), soloEsta: conApartados })
}
