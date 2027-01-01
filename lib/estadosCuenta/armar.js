// Armado del estado de cuenta por entrega.
//
// Funcion pura: recibe las filas crudas y devuelve la lista de clientes con sus
// grupos, lista para dibujar. La usan la pantalla del panel y el envio por
// WhatsApp, para que los dos calculen exactamente el mismo saldo.

import { grupoDeApartados } from '../pos/apartadosUtils'

// `apartados` (opcional): filas de apartados_tienda. Si vienen, cada cliente de
// la entrega lleva al final un grupo "Apartados de tienda" con lo que tiene
// apartado y sus anticipos. Sin ellas (recordatorios, tickets) todo queda igual.
//
// `soloEsta`: al consultar una entrega que no es la última del cliente, esa sale
// completa y de las demás solo lo que le falta recoger. Sin esto salían todas
// sus entregas ya pagadas y recogidas (hasta 14) en la imagen que le llega.
export function armarPorEntrega({ pedidosDeLaEntrega, todosPedidos, todosPagos, entregas, clientes, entregaId, apartados, soloEsta = false }) {
  // Clientes que aparecen en la entrega seleccionada
  const clientesEnEntrega = new Set((pedidosDeLaEntrega || []).map(p => String(p.cliente_id)))
  if (clientesEnEntrega.size === 0) return []

  const pedidos = (todosPedidos || []).filter(p =>
    clientesEnEntrega.has(String(p.cliente_id)) &&
    p.estado !== 'no_llego' &&
    p.estado !== 'Cancelado' &&  // mercancia que no llego y se cancelo: no se cobra
    p.estado !== 'pendiente'     // pausado a mano en la pestana "Pendientes" de
                                  // Empacado -- todavia no es mercancia confirmada,
                                  // por eso tampoco lo muestra el punto de venta
                                  // (ver /api/punto-venta/cliente). Caso real: a
                                  // Cecilia Ramos el estado de cuenta le seguia
                                  // mostrando un articulo pausado que el POS ya no
                                  // ofrecia cobrar (22 sep 2026).
  )
  // Los anticipos de un apartado de tienda no son de ninguna entrega: van en
  // el grupo de apartados (abajo), nunca revueltos con los de un encargo.
  const pagos = (todosPagos || []).filter(p => clientesEnEntrega.has(String(p.cliente_id)) && !p.apartado_id)

  // cliente -> entrega -> { pedidos, pagos }
  const porCliente = {}
  const pagosSinGrupo = []

  pedidos.forEach(p => {
    const cid = String(p.cliente_id)
    if (!porCliente[cid]) porCliente[cid] = { nombre: p.clientes?.nombre || '', porEntrega: {} }
    const eid = String(p.entrega_id || 'sin')
    if (!porCliente[cid].porEntrega[eid]) porCliente[cid].porEntrega[eid] = { pedidos: [], pagos: [] }
    porCliente[cid].porEntrega[eid].pedidos.push(p)
  })

  pagos.forEach(p => {
    const cid = String(p.cliente_id)
    if (!porCliente[cid]) return
    const eid = String(p.entrega_id || 'sin')
    if (porCliente[cid].porEntrega[eid]) porCliente[cid].porEntrega[eid].pagos.push(p)
    else pagosSinGrupo.push({ cliente_id: cid, tipo: p.tipo, entrega_id: p.entrega_id, monto: p.monto })
  })

  const lista = Object.entries(porCliente).map(([id, d]) => {
    const cl = (clientes || []).find(c => String(c.id) === id)
    let grupos = Object.entries(d.porEntrega).map(([eid, data]) => ({
      entrega: (entregas || []).find(e => String(e.id) === eid) || null,
      pedidos: data.pedidos,
      pagos: data.pagos
    })).sort((a, b) => {
      if (!a.entrega) return 1
      if (!b.entrega) return -1
      return new Date(a.entrega.fecha_entrega) - new Date(b.entrega.fecha_entrega)
    })

    // En entregas anteriores a la mas reciente, ocultar lo ya entregado: el
    // recordatorio solo debe mostrar lo pendiente de recoger. Si se esta
    // consultando una entrega vieja, se muestra todo (evidencia historica).
    const fechaMasReciente = grupos.reduce((max, g) => {
      if (!g.entrega) return max
      const f = new Date(g.entrega.fecha_entrega)
      return (!max || f > max) ? f : max
    }, null)
    const entregaConsultada = (entregas || []).find(e => String(e.id) === String(entregaId))
    const consultandoLaMasReciente = entregaConsultada && fechaMasReciente &&
      new Date(entregaConsultada.fecha_entrega).getTime() === fechaMasReciente.getTime()

    if (consultandoLaMasReciente || (soloEsta && entregaConsultada)) {
      const fechaCompleta = new Date(entregaConsultada.fecha_entrega).getTime()
      grupos = grupos.map(g => {
        const completa = g.entrega && new Date(g.entrega.fecha_entrega).getTime() === fechaCompleta
        if (completa) return g
        // Una entrega posterior que aún no llega a la tienda no es deuda todavía.
        if (!consultandoLaMasReciente && g.entrega?.estado === 'futura') return { ...g, pedidos: [], pagos: [] }
        const pedidosPendientes = g.pedidos.filter(p => p.estado !== 'Entregado')
        const totalEntregadosOriginal = g.pedidos.filter(p => p.estado === 'Entregado').reduce((s, p) => s + (p.precio_venta || 0), 0)
        if (pedidosPendientes.length === 0) return { ...g, pedidos: [], pagos: [] }
        return { ...g, pedidos: pedidosPendientes, totalEntregadosOriginal }
      }).filter(g => g.pedidos.length > 0 || g.pagos.length > 0)
    }

    if (apartados) {
      const ga = grupoDeApartados(
        apartados.filter(a => String(a.cliente_id) === id),
        (todosPagos || []).filter(p => String(p.cliente_id) === id),
      )
      if (ga) grupos = [...grupos, ga]
    }

    return {
      cliente: { id, nombre: d.nombre || cl?.nombre || '', telefono: cl?.telefono || '', codigoRecoleccion: cl?.codigo_recoleccion || '' },
      grupos
    }
  }).sort((a, b) => a.cliente.nombre.localeCompare(b.cliente.nombre, 'es'))

  // Lo que "no llegó" o quedó en "Pendientes" de ESTA entrega: no se cobra, pero
  // el cliente debe enterarse (el estado de cuenta se lo dice, sin sumarlo).
  const sinLlegarPor = {}
  ;(todosPedidos || []).forEach(p => {
    if (String(p.entrega_id) !== String(entregaId)) return
    if (p.estado !== 'no_llego' && p.estado !== 'pendiente') return
    const cid = String(p.cliente_id)
    if (!clientesEnEntrega.has(cid)) return
    ;(sinLlegarPor[cid] = sinLlegarPor[cid] || []).push({ descripcion: p.descripcion || 'Artículo', cantidad: p.cantidad || 1, precio: p.precio_venta || 0, tipo: p.estado === 'no_llego' ? 'cancelado' : 'pendiente', pedido: p })
  })
  // Pagos de ESTA entrega que no tienen mercancía confirmada en ella (todo lo
  // que compró quedó pendiente / no llegó): ese dinero cubre los artículos del aviso.
  const pagadoSinMercancia = (cid) => pagos
    .filter(x => String(x.cliente_id) === cid && String(x.entrega_id) === String(entregaId))
    .reduce((t, x) => t + (x.monto || 0), 0)
  lista.forEach(it => {
    const cid = it.cliente.id
    it.cliente.sinLlegar = sinLlegarPor[cid] || []
    const tieneGrupoDeLaEntrega = it.grupos.some(g => g.entrega && String(g.entrega.id) === String(entregaId))
    it.cliente.pagadoSinMercancia = tieneGrupoDeLaEntrega ? 0 : pagadoSinMercancia(cid)
  })
  // Cliente cuyos artículos son TODOS de los que no llegaron: no tiene grupos,
  // pero también merece su aviso.
  const yaEsta = new Set(lista.map(it => it.cliente.id))
  Object.entries(sinLlegarPor).forEach(([cid, arts]) => {
    if (yaEsta.has(cid)) return
    const cl = (clientes || []).find(c => String(c.id) === cid)
    const ped = (todosPedidos || []).find(p => String(p.cliente_id) === cid)
    lista.push({
      cliente: {
        id: cid, nombre: cl?.nombre || ped?.clientes?.nombre || '', telefono: cl?.telefono || '', codigoRecoleccion: cl?.codigo_recoleccion || '', sinLlegar: arts,
        pagadoSinMercancia: pagadoSinMercancia(cid),
      },
      grupos: []
    })
  })
  lista.sort((a, b) => a.cliente.nombre.localeCompare(b.cliente.nombre, 'es'))

  // Con todo cancelado y nada más por decirle, no hay estado de cuenta.
  const final = soloEsta ? lista.filter(it => it.grupos.length || it.cliente.sinLlegar.length || it.cliente.pagadoSinMercancia > 0) : lista
  final.pagosSinGrupo = pagosSinGrupo
  return final
}

// Para los recordatorios de cobro: deja en cada entrega solo lo que el
// cliente todavía no se ha llevado. Lo ya entregado (y cobrado) se quita de
// la lista, pero su total se guarda en totalEntregadosOriginal para que
// netoDeGrupo dé exactamente el mismo saldo (igual que ya se hacía con las
// entregas anteriores a la más reciente). Caso real 14 dic 2026: el
// recordatorio le listó a Ana Luz Montaño sus 19 artículos de la entrega del
// 5 dic, 18 ya recogidos, cuando solo le faltaba 1 que llegó después.
export function soloPorRecoger(grupos) {
  return (grupos || []).map(g => {
    if (g.totalEntregadosOriginal !== undefined) return g   // ya viene recortado
    const pendientes = g.pedidos.filter(p => p.estado !== 'Entregado')
    if (pendientes.length === 0) return null
    const totalEntregadosOriginal = g.pedidos
      .filter(p => p.estado === 'Entregado')
      .reduce((s, p) => s + (p.precio_venta || 0), 0)
    return { ...g, pedidos: pendientes, totalEntregadosOriginal }
  }).filter(Boolean)
}
