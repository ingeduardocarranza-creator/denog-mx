// La misma pieza, pedida en línea y en la mano de alguien en la tienda.
//   Sin confirmar: gana la tienda. La caja avisa y el pedido se corrige solo.
//   Confirmada: gana el cliente. Solo un administrador la libera.
// Solo cuenta cuando el stock no alcanza: si hay otra pieza, no hay pleito.
export const SIN_CONFIRMAR = ['nuevo', 'confirmado', 'esperando_anticipo']

const libresDe = it => Math.max(0, (Number(it.cantidad) || 0) - (Number(it.vendidas) || 0))

// Map producto_id -> [{ tipo: 'pedido' | 'apartado', id, nombre, cantidad, creado_en }], lo más viejo primero.
export async function leerReservas(supabase, productoIds = null) {
  let qa = supabase.from('apartados_tienda')
    .select('id, producto_id, cantidad, creado_en, clientes!apartados_tienda_cliente_id_fkey(nombre, telefono)')
    .eq('estado', 'apartado').not('pedido_mercadito_id', 'is', null)
  if (productoIds) qa = qa.in('producto_id', productoIds)
  const [pedidos, apartados] = await Promise.all([
    supabase.from('pedidos_mercadito').select('id, items, invitado_nombre, creado_en, clientes(nombre)').in('estado', SIN_CONFIRMAR).order('creado_en'),
    qa.order('creado_en'),
  ])
  if (pedidos.error || apartados.error) throw new Error((pedidos.error || apartados.error).message)
  const mapa = new Map()
  const poner = (id, r) => {
    const k = String(id)
    if (productoIds && !productoIds.some(x => String(x) === k)) return
    if (!mapa.has(k)) mapa.set(k, [])
    mapa.get(k).push(r)
  }
  for (const p of pedidos.data || []) for (const it of p.items || []) {
    if (libresDe(it) > 0) poner(it.producto_id, { tipo: 'pedido', id: p.id, nombre: p.clientes?.nombre || p.invitado_nombre || 'Un cliente', cantidad: libresDe(it), creado_en: p.creado_en })
  }
  for (const a of apartados.data || []) poner(a.producto_id, { tipo: 'apartado', id: a.id, nombre: a.clientes?.nombre || 'Un cliente', telefono: a.clientes?.telefono || '', cantidad: Number(a.cantidad) || 1, creado_en: a.creado_en })
  return mapa
}

// Se llama antes de cobrar. `lineas` es el carrito; la que trae `cede` ya la
// decidió el cajero. Regresa null si se puede vender, o el choque para avisar.
// Primero revisa todo y hasta el final toma las piezas: un choque no deja nada a medias.
export async function resolverReservas(supabase, lineas, sesion) {
  const lleva = new Map()
  for (const l of lineas || []) {
    if (l.origen !== 'catalogo' || !l.productoId) continue
    const k = String(l.productoId)
    const x = lleva.get(k) || { cantidad: 0, cede: false }
    lleva.set(k, { cantidad: x.cantidad + (Number(l.cantidad) || 0), cede: x.cede || !!l.cede })
  }
  if (!lleva.size) return null
  const ids = [...lleva.keys()]
  const { data: prods, error } = await supabase.from('productos_tienda').select('id, nombre, stock').in('id', ids)
  if (error) throw new Error(error.message)
  const cortos = (prods || []).map(p => ({ ...p, ...lleva.get(String(p.id)) })).map(p => ({ ...p, falta: p.cantidad - (Number(p.stock) || 0) })).filter(p => p.falta > 0)
  if (!cortos.length) return null

  const reservas = await leerReservas(supabase, cortos.map(p => p.id))
  const tomar = []
  for (const p of cortos) {
    const lista = reservas.get(String(p.id)) || []
    const pedidos = lista.filter(r => r.tipo === 'pedido')
    const apartado = lista.find(r => r.tipo === 'apartado')
    const libres = pedidos.reduce((s, r) => s + r.cantidad, 0)
    if (libres < p.falta && apartado) return { ...apartado, producto_id: p.id, producto: p.nombre }
    if (!pedidos.length) continue // el conteo ya estaba mal antes: se vende como siempre
    if (!p.cede) return { ...pedidos.at(-1), producto_id: p.id, producto: p.nombre }
    tomar.push({ p_producto: p.id, p_cantidad: Math.min(p.falta, libres) })
  }
  for (const t of tomar) {
    const { data, error: falla } = await supabase.rpc('mercadito_ceder', { ...t, p_por: sesion?.id || null, p_nombre: sesion?.nombre || null })
    if (falla) throw new Error(falla.message)
    if (Number(data) < t.p_cantidad) {
      const nuevo = (await leerReservas(supabase, [t.p_producto])).get(String(t.p_producto))?.find(r => r.tipo === 'apartado')
      if (nuevo) return { ...nuevo, producto_id: t.p_producto, producto: cortos.find(p => p.id === t.p_producto)?.nombre }
    }
  }
  return null
}

export const mensajeReserva = r => r.tipo === 'apartado'
  ? `${r.producto} ya está apartado para ${r.nombre}. Un administrador puede liberarlo.`
  : `${r.nombre} pidió en línea ${r.producto}. Decide si se vende aquí.`
