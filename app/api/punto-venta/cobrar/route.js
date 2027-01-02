import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { construirVentaItems, evaluarDescuento } from '@/lib/pos/tiendaUtils'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { registrarComisionVenta } from '@/lib/jarvis/comisiones'
import { resolverReservas, mensajeReserva } from '@/lib/mercadito/reservas'
import { TIPO_ANTICIPO_TIENDA, totalApartado } from '@/lib/pos/apartadosUtils'
import { dejaViejo } from '@/lib/recogidas/regla'
import { VIVAS } from '@/lib/recogidas/servidor'

// Hora de Hermosillo en el formato que guarda la base (timestamp sin zona).
// `new Date().toISOString()` guardaria UTC y los cobros de la tarde saldrian
// con fecha del dia siguiente.
function horaLocal() {
  const p = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Hermosillo',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(new Date())
  return p.replace(' ', 'T')
}

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)

  try {
    const {
      modo,
      clienteId,
      metodo1, monto1,
      metodo2, monto2,
      // modo1
      bloquesOrdenados,    // [{ entregaId, pedidoIds, totalPedidosBloque, anticiposDeEstaEntrega }]
      anticiposGenerales,  // [{ id, monto }]
      mercadito,           // [{ id, saldo }]
      carritoEncargoTienda,
      totalEncargoTienda,
      // modo2
      carritoVentaTienda,
      descuentoVentaTienda,
      clienteTiendaId,
      vendedorTiendaId,
      // Para el ticket: lo que el cliente puso en la mano y lo que se le
      // regresó. Opcionales — si el POS todavía no los manda, el ticket
      // simplemente no muestra ese renglón.
      efectivoRecibido,
      cambio,
      // Nombre de quien autorizó, solo se pide cuando el descuento es
      // grande (Fase 5: segregación de funciones). No bloquea la venta si
      // no se manda y el descuento es chico.
      autorizadoDescuentoPor,
      // El colaborador marcó que esta venta es de un cliente suyo (comisión).
      ventaPropia,
      // Pedidos de entregas anteriores que no aparecieron en la tienda.
      noEncontradas,
    } = await req.json()

    const colaboradorId = sesion.id

    // ── Descuentos grandes necesitan quién autoriza ──────────────────────
    // Más de 20% o más de $200 (lo que se cumpla primero) pide un nombre.
    // No bloquea la venta: si no hay nombre, se rechaza el cobro con un
    // mensaje claro para que la pantalla pida el dato y reintente — el
    // staff no se queda atorado, solo tiene que decir quién lo autorizó.
    const carritoParaDescuento = (modo === 'modo1' && clienteId) ? carritoEncargoTienda : carritoVentaTienda
    const descuentoVentaParaCheck = (modo === 'modo1' && clienteId) ? { tipo: null, valor: 0 } : (descuentoVentaTienda || { tipo: null, valor: 0 })
    const infoDescuento = evaluarDescuento(carritoParaDescuento || [], descuentoVentaParaCheck)
    if (infoDescuento.esGrande && !(autorizadoDescuentoPor || '').trim()) {
      return NextResponse.json({
        ok: false,
        mensaje: 'Este descuento es grande (más de 20% o más de $200). Escribe quién lo autoriza para poder cobrar.',
        requiereAutorizacionDescuento: true,
      }, { status: 409 })
    }

    // ¿Alguien ya pidió en línea una pieza de este carrito? Antes de tocar
    // dinero: si hay choque, la pantalla pregunta y el cobro no empezó.
    const reserva = await resolverReservas(supabase, carritoParaDescuento, sesion)
    if (reserva) return NextResponse.json({ ok: false, reserva, mensaje: mensajeReserva(reserva) }, { status: 409 })

    // Todo lo que este cobro cree, para poder amarrarlo a su transacción al
    // final. El folio se pide hasta que el cobro ya salió bien: así un cobro
    // que truena a medias no quema un folio y no deja hueco en la numeración.
    const pagosCreados = []
    const ventasCreadas = []
    const anotarVentas = (res) => { for (const v of (res?.data || [])) ventasCreadas.push(v.id) }

    // Build the payment wallet
    const restante = {}
    if (monto1 > 0) restante[metodo1] = (restante[metodo1] || 0) + monto1
    if (monto2 > 0 && metodo2) restante[metodo2] = (restante[metodo2] || 0) + monto2

    const totalRestante = () => Object.values(restante).reduce((a, b) => a + b, 0)

    const aplicarPago = async (monto, campos) => {
      const insertados = []
      let porCubrir = monto
      for (const metodo of Object.keys(restante)) {
        if (porCubrir <= 0) break
        if (restante[metodo] <= 0) continue
        const usar = Math.min(restante[metodo], porCubrir)
        if (usar <= 0) continue
        const { data } = await supabase.from('pagos').insert({ ...campos, monto: usar, metodo }).select('id').single()
        if (data?.id) pagosCreados.push(data.id)
        insertados.push({ metodo, monto: usar, id: data?.id || null })
        restante[metodo] -= usar
        porCubrir -= usar
      }
      return insertados
    }

    if (modo === 'modo1' && clienteId) {
      // Verify order totals from DB — never trust client-supplied totalPedidosBloque
      const todosLosPedidoIds = (bloquesOrdenados || []).flatMap(b => b.pedidoIds || [])
      const { data: pedidosDB } = await supabase
        .from('pedidos')
        .select('id, precio_venta, entrega_id')
        .in('id', todosLosPedidoIds)
      const precioPorPedido = Object.fromEntries((pedidosDB || []).map(p => [p.id, p.precio_venta || 0]))

      // Los anticipos se releen de la base, igual que los precios: el monto que
      // manda la pantalla sirve para pintar, no para decidir dinero.
      const idsAnticipos = [
        ...(bloquesOrdenados || []).flatMap(b => (b.anticiposDeEstaEntrega || []).map(a => a.id)),
        ...(anticiposGenerales || []).map(a => a.id),
      ].filter(Boolean)
      const { data: anticiposDB } = idsAnticipos.length
        ? await supabase.from('pagos').select('id, cliente_id, entrega_id, monto, metodo, tipo').in('id', idsAnticipos)
        : { data: [] }
      const anticipoPorId = Object.fromEntries(
        (anticiposDB || [])
          .filter(a => a.tipo === 'Anticipo' && a.cliente_id === clienteId)
          .map(a => [a.id, { ...a, monto: Number(a.monto) || 0 }])
      )

      // La cuenta de cada entrega, tal como la ven el estado de cuenta y la
      // pantalla de Anticipos: TODO lo que vale la entrega menos TODOS sus
      // pagos. Se relee de la base entera, no solo lo que se esta cobrando
      // ahora, porque una entrega se puede cobrar en dos vueltas.
      const idsBloques = [...new Set((bloquesOrdenados || []).map(b => b.entregaId).filter(Boolean))]
      const yaEntregado = {}   // por entrega: mercancia que ya se llevo
      const pagadoEntrega = {} // por entrega: todo lo que ya abono ahi
      if (idsBloques.length > 0) {
        const [{ data: pedsEntrega }, { data: pagosEntrega }] = await Promise.all([
          supabase.from('pedidos')
            .select('entrega_id, precio_venta')
            .eq('cliente_id', clienteId)
            .eq('pendiente_aprobacion', false)
            .eq('estado', 'Entregado')
            .in('entrega_id', idsBloques),
          // El envío se excluye a propósito: es un servicio, no mercancía.
          supabase.from('pagos')
            .select('entrega_id, monto')
            .eq('cliente_id', clienteId)
            .not('tipo', 'in', '("Envío","Envío Foráneo")')
            .in('entrega_id', idsBloques),
        ])
        for (const x of (pedsEntrega || [])) {
          yaEntregado[x.entrega_id] = (yaEntregado[x.entrega_id] || 0) + Number(x.precio_venta || 0)
        }
        for (const x of (pagosEntrega || [])) {
          pagadoEntrega[x.entrega_id] = (pagadoEntrega[x.entrega_id] || 0) + Number(x.monto || 0)
        }
      }

      // ── Candado: nada que no esté en tienda se cobra ──────────────────
      // Una entrega "en proceso" es mercancía que todavía no llegó. Cobrarla
      // por accidente deja al cliente pagado y sin producto, y descuadra la
      // caja del día. Se revisa aquí, antes de escribir un solo pago: si algo
      // viene mal, no se hace nada. Las pantallas ya lo bloquean, pero esta es
      // la barrera que ninguna pantalla puede saltar.
      const idsEntregasCobradas = [...new Set((pedidosDB || []).map(p => p.entrega_id).filter(Boolean))]
      if (idsEntregasCobradas.length > 0) {
        const { data: entregasDB } = await supabase
          .from('entregas')
          .select('id, fecha_entrega, estado')
          .in('id', idsEntregasCobradas)
        const noEnTienda = (entregasDB || []).filter(e => e.estado !== 'en_tienda')
        if (noEnTienda.length > 0) {
          const fechas = noEnTienda.map(e => e.fecha_entrega).join(', ')
          return NextResponse.json({
            ok: false,
            mensaje: `No se puede cobrar: la entrega del ${fechas} todavía no está en tienda. Marca la entrega como "En tienda" antes de cobrarla.`,
          }, { status: 409 })
        }
      }

      // ── Primero sale lo más antiguo ───────────────────────────────────
      // No se llevan cosas nuevas dejando las de una entrega anterior, salvo
      // que de plano no aparezcan. La pantalla ya lo cuida; esto lo asegura.
      if (todosLosPedidoIds.length > 0) {
        const { data: suyos, error: errorSuyos } = await supabase
          .from('pedidos')
          .select('id, descripcion, entrega_id, entregas(fecha_entrega, estado)')
          .eq('cliente_id', clienteId)
          .eq('pendiente_aprobacion', false)
          .not('estado', 'in', '("Pagado","Entregado","Cancelado","no_llego","pendiente","descartado")')
        if (!errorSuyos) {
          const porEntrega = {}
          for (const p of (suyos || [])) {
            if (p.entregas?.estado !== 'en_tienda') continue
            ;(porEntrega[p.entrega_id] ||= { fecha: p.entregas.fecha_entrega || '', pedidos: [] }).pedidos.push(p.id)
          }
          const deja = dejaViejo(Object.values(porEntrega), new Set(todosLosPedidoIds), new Set(noEncontradas || []))
          if (deja.length > 0) {
            const nombres = suyos.filter(p => deja.includes(p.id)).slice(0, 3).map(p => p.descripcion).join(', ')
            return NextResponse.json({ ok: false, mensaje: `Primero se entrega lo más antiguo. Falta: ${nombres}${deja.length > 3 ? ` y ${deja.length - 3} más` : ''}.` }, { status: 409 })
          }
        }
      }

      for (const bloque of (bloquesOrdenados || [])) {
        const { entregaId, pedidoIds } = bloque

        // Calculate verified total from DB prices (ignores client-supplied value)
        const totalVerificado = (pedidoIds || []).reduce((s, id) => s + (precioPorPedido[id] || 0), 0)
        if (!totalVerificado || totalVerificado === 0) continue

        // Lo que falta por cobrar de ESTA entrega, no solo de lo que se esta
        // entregando en este momento:
        //
        //   (mercancia ya entregada + la que se entrega ahora) - todo lo pagado
        //
        // Los anticipos de la entrega ya estan dentro de `pagadoEntrega`, asi
        // que descuentan solos y NO hay que tocarlos. Antes se "gastaban"
        // borrando la fila: eso hacia desaparecer el dinero del registro y,
        // ademas, una entrega cobrada en dos vueltas descontaba el mismo
        // anticipo dos veces porque la segunda vuelta solo miraba lo que se
        // estaba entregando.
        let netoBloque = Math.max(
          0,
          (yaEntregado[entregaId] || 0) + totalVerificado - (pagadoEntrega[entregaId] || 0)
        )

        // Un anticipo general (sin entrega) si se mueve, pero para atribuirlo:
        // se le pone la entrega que esta pagando. Si solo se usa una parte, se
        // parte en dos filas — la suma de `pagos` no cambia nunca.
        for (const ref of (anticiposGenerales || [])) {
          if (netoBloque <= 0) break
          const a = anticipoPorId[ref.id]
          if (!a || a.monto <= 0 || a.entrega_id) continue
          const usar = Math.min(a.monto, netoBloque)
          if (usar >= a.monto) {
            await supabase.from('pagos').update({ entrega_id: entregaId }).eq('id', a.id)
            a.entrega_id = entregaId
          } else {
            await supabase.from('pagos').update({ monto: a.monto - usar }).eq('id', a.id)
            const { data: partido } = await supabase.from('pagos').insert({
              cliente_id: clienteId, entrega_id: entregaId, tipo: 'Anticipo',
              monto: usar, metodo: a.metodo, vendedor_id: colaboradorId,
            }).select('id').single()
            if (partido?.id) pagosCreados.push(partido.id)
          }
          a.monto -= usar
          netoBloque -= usar
        }

        // Apply received payment to the remaining net
        if (netoBloque > 0 && totalRestante() > 0) {
          const montoAplicar = Math.min(totalRestante(), netoBloque)
          await aplicarPago(montoAplicar, {
            cliente_id: clienteId, entrega_id: entregaId, tipo: 'Venta Liquidación', vendedor_id: colaboradorId,
          })
        }
      }

      // Apartado de tienda (llega en la lista de mercadito con id 'ap:<uuid>').
      // Todo se relee de la base: precio, anticipos y que siga apartado y sea
      // de este cliente. Si el dinero lo cubre, se entrega: el apartado queda
      // 'entregado' y nace su venta en ventas_tienda (el stock ya había bajado
      // al apartar, aquí no se toca). Si solo alcanza una parte, esa parte
      // queda como otro anticipo de tienda del mismo artículo.
      const cobrarApartado = async (apartadoId) => {
        const { data: a } = await supabase.from('apartados_tienda')
          .select('id, cliente_id, producto_id, nombre_producto, categoria, cantidad, precio_unitario, costo_unitario, estado')
          .eq('id', apartadoId).maybeSingle()
        if (!a || a.estado !== 'apartado' || String(a.cliente_id) !== String(clienteId)) return
        const { data: previos } = await supabase.from('pagos').select('id, monto')
          .neq('tipo', 'Envío').eq('apartado_id', a.id).order('creado_en')
        const anticipado = (previos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0)
        let saldo = Math.max(0, Math.round((totalApartado(a) - anticipado) * 100) / 100)
        let pagosLiq = []
        if (saldo > 0 && totalRestante() > 0) {
          const usar = Math.min(totalRestante(), saldo)
          const completa = usar >= saldo - 0.5
          const insertados = await aplicarPago(usar, {
            cliente_id: clienteId, entrega_id: null, apartado_id: a.id,
            tipo: completa ? 'Venta Liquidación' : TIPO_ANTICIPO_TIENDA, vendedor_id: colaboradorId,
          })
          if (completa) pagosLiq = insertados
          saldo -= usar
        }
        if (saldo > 0.5) return
        const pagoId = pagosLiq[0]?.id || (previos || []).at(-1)?.id || null
        await supabase.from('apartados_tienda')
          .update({ estado: 'entregado', entregado_en: horaLocal(), pago_id: pagoId })
          .eq('id', a.id).eq('estado', 'apartado')
        const venta = {
          pago_id: pagoId,
          producto_id: a.producto_id,
          nombre_producto: a.nombre_producto,
          categoria: a.categoria,
          cantidad: a.cantidad,
          precio_unitario: Number(a.precio_unitario) || 0,
          costo_unitario: a.costo_unitario,
          origen: 'catalogo',
          descuento_valor: 0,
          vendedor_id: colaboradorId,
        }
        if (pagosLiq[1]) venta.pago_id_2 = pagosLiq[1].id
        anotarVentas(await supabase.from('ventas_tienda').insert(venta).select('id'))
      }

      // Process mercadito orders
      for (const pm of (mercadito || [])) {
        if (String(pm.id).startsWith('ap:')) {
          await cobrarApartado(String(pm.id).slice(3))
          continue
        }
        let saldoPm = pm.saldo
        if (saldoPm > 0 && totalRestante() > 0) {
          const montoAplicar = Math.min(totalRestante(), saldoPm)
          await aplicarPago(montoAplicar, {
            cliente_id: clienteId, pedido_mercadito_id: pm.id, entrega_id: null, tipo: 'Venta Liquidación', vendedor_id: colaboradorId,
          })
          saldoPm -= montoAplicar
        }
        if (saldoPm <= 0.5) {
          await supabase.from('pedidos_mercadito').update({ estado: 'entregado', actualizado_en: new Date().toISOString() }).eq('id', pm.id)
        }
      }

      // Tienda items added during encargo
      if (carritoEncargoTienda?.length > 0 && totalRestante() > 0) {
        const montoAplicarTienda = Math.min(totalRestante(), totalEncargoTienda || 0)
        if (montoAplicarTienda > 0) {
          const pagosTienda = await aplicarPago(montoAplicarTienda, {
            cliente_id: clienteId, entrega_id: null, tipo: 'Venta Liquidación', vendedor_id: colaboradorId,
          })
          const detalleVenta = construirVentaItems(carritoEncargoTienda, { tipo: null, valor: 0 }, {
            pagoId: pagosTienda[0]?.id || null,
            vendedorId: colaboradorId,
          })
          if (pagosTienda[1]) detalleVenta.forEach(v => { v.pago_id_2 = pagosTienda[1].id })
          anotarVentas(await supabase.from('ventas_tienda').insert(detalleVenta).select('id'))
        }
      }

      // Leftover becomes a new anticipo
      if (totalRestante() > 0.5) {
        await aplicarPago(totalRestante(), {
          cliente_id: clienteId, entrega_id: null, tipo: 'Anticipo', vendedor_id: colaboradorId,
        })
      }

      // Mark pedidos as Entregado. `entregado_en` es el dia real en que el
      // cliente se llevo la mercancia — no se puede deducir despues: si el
      // anticipo cubria todo, no queda ni un pago con esa fecha. Hora local de
      // Hermosillo, misma convencion que pagos.creado_en.
      const entregadoEn = horaLocal()
      const todosLosIds = (bloquesOrdenados || []).flatMap(b => b.pedidoIds || [])
      for (const id of todosLosIds) {
        await supabase.from('pedidos').update({ estado: 'Entregado', entregado_en: entregadoEn }).eq('id', id)
      }

      // Si había avisado que venía, su lugar del mostrador queda libre. El cobro
      // ya quedó: una falla aquí nunca debe tumbarlo.
      const entregoAlgo = todosLosIds.length > 0 || (mercadito || []).length > 0
      if (entregoAlgo) {
        const { error: errorRecogida } = await supabase.from('recogidas')
          .update({ estado: 'entregado', entregado_en: new Date().toISOString() })
          .eq('cliente_id', clienteId).in('estado', VIVAS)
        if (errorRecogida) console.error('[cobrar] no se cerró la recogida:', errorRecogida.message)
      }

      // Update stock for tienda items in encargo — re-query DB stock to avoid client manipulation
      const idsEncargo = (carritoEncargoTienda || []).filter(l => l.origen === 'catalogo' && l.productoId).map(l => l.productoId)
      if (idsEncargo.length > 0) {
        const { data: stocksEncargo } = await supabase.from('productos_tienda').select('id, stock').in('id', idsEncargo)
        const stockMapEncargo = Object.fromEntries((stocksEncargo || []).map(p => [p.id, p.stock ?? 0]))
        for (const linea of (carritoEncargoTienda || [])) {
          if (linea.origen !== 'catalogo' || !linea.productoId) continue
          const nuevoStock = Math.max(0, (stockMapEncargo[linea.productoId] ?? 0) - linea.cantidad)
          await supabase.from('productos_tienda').update({ stock: nuevoStock }).eq('id', linea.productoId)
        }
      }

    } else {
      // Modo tienda: simple payment + ventas_tienda
      const clienteIdTienda = clienteTiendaId ?? null
      const vendedorIdTienda = vendedorTiendaId ?? colaboradorId
      const pagosTienda = await aplicarPago(totalRestante(), {
        cliente_id: clienteIdTienda || null, entrega_id: null, tipo: 'Venta Liquidación', vendedor_id: vendedorIdTienda,
      })

      if (carritoVentaTienda?.length > 0) {
        const detalleVenta = construirVentaItems(carritoVentaTienda, descuentoVentaTienda || { tipo: null, valor: 0 }, {
          pagoId: pagosTienda[0]?.id || null,
          vendedorId: vendedorIdTienda,
        })
        if (pagosTienda[1]) detalleVenta.forEach(v => { v.pago_id_2 = pagosTienda[1].id })
        anotarVentas(await supabase.from('ventas_tienda').insert(detalleVenta).select('id'))
      }

      // Update stock for tienda sale — re-query DB stock to avoid client manipulation
      const idsTienda = (carritoVentaTienda || []).filter(l => l.origen === 'catalogo' && l.productoId).map(l => l.productoId)
      if (idsTienda.length > 0) {
        const { data: stocksTienda } = await supabase.from('productos_tienda').select('id, stock').in('id', idsTienda)
        const stockMapTienda = Object.fromEntries((stocksTienda || []).map(p => [p.id, p.stock ?? 0]))
        for (const linea of (carritoVentaTienda || [])) {
          if (linea.origen !== 'catalogo' || !linea.productoId) continue
          const nuevoStock = Math.max(0, (stockMapTienda[linea.productoId] ?? 0) - linea.cantidad)
          await supabase.from('productos_tienda').update({ stock: nuevoStock }).eq('id', linea.productoId)
        }
      }
    }

    // ── La transacción y su folio ────────────────────────────────────────
    // Hasta aquí, porque hasta aquí se sabe que el cobro salió bien. El folio
    // se toma de un contador que vive en la base y se mueve dentro de la misma
    // operación: no se repite y no deja huecos.
    let folio = null
    let transaccionId = null
    if (pagosCreados.length > 0 || ventasCreadas.length > 0) {
      // Lo cobrado en esta transacción es el dinero que cambió de manos ahora.
      // Los anticipos que se aplicaron no cuentan: ese dinero entró otro día.
      const cobradoAhora = Math.round(((monto1 || 0) + (monto2 || 0)) * 100) / 100
      const entregaDeLaVisita = (bloquesOrdenados || [])[0]?.entregaId || null

      const { data: transaccion, error: errorTx } = await supabase
        .from('transacciones')
        .insert({
          canal: 'mostrador',
          cliente_id: clienteId || clienteTiendaId || null,
          entrega_id: entregaDeLaVisita,
          vendedor_id: vendedorTiendaId || colaboradorId,
          total: cobradoAhora,
          efectivo_recibido: efectivoRecibido ?? null,
          cambio: cambio ?? null,
          descuento_autorizado_por: infoDescuento.esGrande ? (autorizadoDescuentoPor || '').trim() : null,
        })
        .select('id, folio')
        .single()

      // Si la transacción falla, el cobro YA quedó registrado y no se toca: el
      // dinero es lo que importa. Se avisa sin folio en vez de fingir que todo
      // salió bien, para que se pueda revisar.
      if (errorTx) {
        console.error('[cobrar] el cobro quedó pero no se pudo crear la transacción:', errorTx.message)
      } else if (transaccion) {
        folio = transaccion.folio
        transaccionId = transaccion.id
        if (pagosCreados.length) {
          await supabase.from('pagos').update({ transaccion_id: transaccion.id }).in('id', pagosCreados)
        }
        if (ventasCreadas.length) {
          await supabase.from('ventas_tienda').update({ transaccion_id: transaccion.id }).in('id', ventasCreadas)
        }
        // Venta propia: solo se deja la solicitud de comisión; el admin la aprueba.
        // Una falla aquí nunca debe tumbar el cobro.
        // La comisión es de quien se eligió como vendedor de la venta (por ej. Miguel
        // cobra en el mostrador un cliente de Carlos → se elige a Carlos). Solo puede
        // ser un colaborador (rol vendedor); si no, se queda con quien cobra.
        if (ventaPropia === true && modo === 'modo2' && (sesion.rol === 'vendedor' || sesion.rol === 'admin')) {
          try {
            let beneficiarioId = sesion.rol === 'vendedor' ? sesion.id : null
            if (vendedorTiendaId && vendedorTiendaId !== sesion.id) {
              const { data: u } = await supabase.from('clientes').select('id, rol').eq('id', vendedorTiendaId).maybeSingle()
              if (u?.rol === 'vendedor') beneficiarioId = u.id
            }
            if (beneficiarioId) await registrarComisionVenta(supabase, {
              colaboradorId: beneficiarioId, transaccionId: transaccion.id,
              ventasIds: ventasCreadas, totalCobrado: cobradoAhora,
            })
          } catch (e) { console.error('[comision] no se pudo registrar:', e?.message) }
        }
      }
    }

    return NextResponse.json({ ok: true, folio, transaccion_id: transaccionId })
  } catch (err) {
    console.error('Error en cobro POS:', err)
    return NextResponse.json({ ok: false, mensaje: 'Error al procesar el cobro' }, { status: 500 })
  }
}
