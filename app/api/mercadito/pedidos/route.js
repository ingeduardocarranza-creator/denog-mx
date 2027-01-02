import { createClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import { NextResponse, after } from 'next/server'
import { avisarPedidoMercadito } from '@/lib/push/enviar'
import { requerirDuenoOStaff } from '@/lib/auth/session'
import { RECIBIR } from '@/lib/mercadito/recibir'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// Un pedido de invitado debe poder encontrarse después en el punto de venta
// cuando la persona llega a recoger — por eso, en vez de quedarse como
// invitado_nombre/invitado_telefono sueltos, se busca (por teléfono) o crea
// un cliente real. El cliente no conoce el usuario/contraseña generados;
// el equipo se los puede asignar después desde Clientes si hace falta.
async function obtenerOCrearClientePorTelefono(telefono, nombre) {
  const soloDigitos = (telefono || '').replace(/\D/g, '')
  if (!soloDigitos) return null

  const { data: clientes } = await supabase.from('clientes').select('id, telefono')
  const encontrado = (clientes || []).find(
    (c) => (c.telefono || '').replace(/\D/g, '').slice(-10) === soloDigitos.slice(-10)
  )
  if (encontrado) return encontrado.id

  const usuarioBase = `mercadito${soloDigitos.slice(-10)}`
  let usuario = usuarioBase
  let sufijo = 0
  while (true) {
    const { data: existe } = await supabase.from('clientes').select('id').eq('usuario', usuario).maybeSingle()
    if (!existe) break
    sufijo += 1
    usuario = `${usuarioBase}-${sufijo}`
  }

  const passwordAleatoria = Math.random().toString(36).slice(2) + Date.now().toString(36)
  const password_hash = await bcrypt.hash(passwordAleatoria, 10)

  const { data: nuevo, error } = await supabase
    .from('clientes')
    .insert({ nombre: nombre || 'Cliente Mercadito', telefono, usuario, password_hash, rol: 'cliente', activo: true })
    .select('id')
    .single()

  if (error) return null
  return nuevo.id
}

// Checkout del Mercadito: crea el pedido y descuenta stock de forma atómica
// (vía mercadito_descontar_stock, ver db/migrations/2026-07-10_mercadito.sql)
// para que dos clientes comprando la última pieza al mismo tiempo no
// sobrevendan. Si alguna línea falla a mitad del proceso, revierte las que
// ya se habían descontado.
export async function POST(req) {
  try {
    const body = await req.json()
    const { cliente_id, invitado, domicilio_id } = body

    // Una línea por producto y solo piezas enteras de 1 en adelante: con una
    // cantidad negativa el pedido SUBÍA el stock y salía con total en contra.
    const porProducto = new Map()
    for (const it of Array.isArray(body.items) ? body.items : []) {
      const cantidad = Number(it?.cantidad)
      if (!it?.producto_id || !Number.isInteger(cantidad) || cantidad < 1) {
        return NextResponse.json({ ok: false, mensaje: 'Revisa las cantidades de tu carrito.' })
      }
      porProducto.set(String(it.producto_id), { producto_id: it.producto_id, cantidad: (porProducto.get(String(it.producto_id))?.cantidad || 0) + cantidad })
    }
    const items = [...porProducto.values()]
    if (items.length === 0) {
      return NextResponse.json({ ok: false, mensaje: 'El carrito está vacío.' })
    }
    if (!cliente_id && !(invitado?.nombre && invitado?.telefono)) {
      return NextResponse.json({ ok: false, mensaje: 'Falta identificar al cliente o los datos de invitado.' })
    }
    // A la cuenta de un cliente solo agrega él mismo o el equipo. Antes, sin
    // sesión, cualquiera podía cargarle un pedido a otra persona; y a quien se
    // le venció la sesión hay que pedirle que entre otra vez.
    if (cliente_id && !requerirDuenoOStaff(req, cliente_id)) {
      return NextResponse.json({ ok: false, sesion: false, mensaje: 'Tu sesión se cerró. Entra otra vez para agregarlo a tu cuenta.' }, { status: 401 })
    }

    const ids = items.map((it) => it.producto_id)
    const { data: productos, error: errProductos } = await supabase
      .from('productos_tienda')
      .select('id, nombre, precio_venta, stock, activo, mostrar_en_mercadito')
      .in('id', ids)
    if (errProductos) return NextResponse.json({ ok: false, mensaje: errProductos.message })

    const productosPorId = Object.fromEntries((productos || []).map((p) => [p.id, p]))

    const descontados = []
    for (const it of items) {
      const producto = productosPorId[it.producto_id]
      if (!producto || !producto.activo || !producto.mostrar_en_mercadito) {
        await revertir(descontados)
        return NextResponse.json({ ok: false, mensaje: 'Uno de los productos ya no está a la venta. Actualiza tu carrito.' })
      }
      const { data: exito, error: errRpc } = await supabase.rpc('mercadito_descontar_stock', {
        p_producto_id: it.producto_id,
        p_cantidad: it.cantidad,
      })
      if (errRpc || !exito) {
        await revertir(descontados)
        return NextResponse.json({ ok: false, mensaje: `Ya no hay suficiente stock de "${producto.nombre}". Actualiza tu carrito.` })
      }
      descontados.push({ producto_id: it.producto_id, cantidad: it.cantidad })
    }

    const itemsSnapshot = items.map((it) => {
      const producto = productosPorId[it.producto_id]
      return {
        producto_id: it.producto_id,
        nombre: producto.nombre,
        precio_unitario: Number(producto.precio_venta) || 0,
        cantidad: it.cantidad,
        apartado_fragil: false,
      }
    })

    // Cómo lo quiere recibir se guarda en el historial, que el equipo ya ve.
    const actorLabel = (cliente_id ? 'Pedido recibido desde el sitio web' : 'Pedido recibido desde el sitio web (invitado)')
      + (RECIBIR[body.recibir] ? `. ${RECIBIR[body.recibir]}` : '')

    // Si es invitado, se vincula (o se crea) su cliente automáticamente para
    // que el pedido no quede fuera del alcance del punto de venta.
    const clienteIdFinal = cliente_id || (invitado ? await obtenerOCrearClientePorTelefono(invitado.telefono, invitado.nombre) : null)

    const { data: pedido, error: errInsert } = await supabase
      .from('pedidos_mercadito')
      .insert([{
        cliente_id: clienteIdFinal,
        invitado_nombre: invitado?.nombre || null,
        invitado_telefono: invitado?.telefono || null,
        items: itemsSnapshot,
        estado: 'nuevo',
        historial: [{ ts: new Date().toISOString(), label: actorLabel, actor_id: null }],
        notas_internas: [],
        domicilio_id: domicilio_id || null,
      }])
      .select()
      .single()

    if (errInsert) {
      await revertir(descontados)
      return NextResponse.json({ ok: false, mensaje: errInsert.message })
    }

    after(() => avisarPedidoMercadito(supabase, pedido))
    return NextResponse.json({ ok: true, pedido })
  } catch (err) {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}

async function revertir(descontados) {
  for (const d of descontados) {
    await supabase.rpc('mercadito_restituir_stock', { p_producto_id: d.producto_id, p_cantidad: d.cantidad })
  }
}
