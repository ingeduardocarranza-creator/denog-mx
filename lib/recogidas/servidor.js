import { randomBytes } from 'crypto'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { comoRecibe } from '@/lib/mercadito/recibir'
import { CONFIRMADOS } from '@/lib/cliente/cuenta'
import { fechaLocal } from './horario'

export const VIVAS = ['avisado', 'preparando', 'listo']
const num = (n) => Number(n) || 1

// Qué hay que traer al mostrador, por cliente. Un "bulto" es lo que se carga de
// un jalón: la bolsa de cada entrega es uno; lo frágil y lo de tienda van solos.
// Mismos filtros que /api/punto-venta/cliente, menos lo que ya va en un domicilio.
// Regresa { [cliente]: [{ k, tipo, fecha, empaque, piezas, fragiles, bultos }] }.
export async function armarBultos(supabase, clienteIds, { fotos = false } = {}) {
  const ids = [...new Set(clienteIds)]
  const sale = Object.fromEntries(ids.map((id) => [id, []]))
  if (!ids.length) return sale
  const respuestas = await Promise.all([
    supabase.from('pedidos').select('id, cliente_id, entrega_id, descripcion, cantidad, tipo_empaque, apartado_fragil, imagen_url, entregas(fecha_entrega, estado)')
      .in('cliente_id', ids).eq('pendiente_aprobacion', false).not('estado', 'in', '("Pagado","Entregado","Cancelado","no_llego","pendiente","descartado")').order('creado_en').order('id'),
    supabase.from('apartados_tienda').select('id, cliente_id, nombre_producto, cantidad, domicilio_id, productos_tienda!apartados_tienda_producto_id_fkey(imagen_url), pedidos_mercadito!apartados_tienda_pedido_mercadito_id_fkey(historial)').in('cliente_id', ids).eq('estado', 'apartado'),
    supabase.from('pedidos_mercadito').select('id, cliente_id, items, domicilio_id, historial').in('cliente_id', ids).in('estado', CONFIRMADOS),
    supabase.from('domicilios').select('id, cliente_id, entrega_ids').in('cliente_id', ids).in('estado', ['pendiente', 'confirmado', 'en_camino']).gte('fecha_preferida', fechaLocal()),
  ])
  const mal = respuestas.find((r) => r.error)
  if (mal) throw new Error(mal.error.message)
  const [pedidos, apartados, mercadito, domicilios] = respuestas.map((r) => r.data || [])
  const aCasa = new Set(domicilios.flatMap((d) => (d.entrega_ids || []).map((e) => d.cliente_id + e)))
  const domVivos = new Set(domicilios.map((d) => d.id))

  const aqui = pedidos.filter((p) => p.entregas?.estado === 'en_tienda' && !aCasa.has(p.cliente_id + p.entrega_id))
  const enTienda = [
    // Lo pedido en línea para llevar a su casa no se junta, aunque ya esté apartado.
    ...apartados.filter((a) => !domVivos.has(a.domicilio_id) && comoRecibe(a.pedidos_mercadito?.historial) !== 'domicilio').map((a) => ({ cliente_id: a.cliente_id, id: `ap:${a.id}`, items: [{ nombre: a.nombre_producto, cantidad: num(a.cantidad), foto: a.productos_tienda?.imagen_url || null }] })),
    ...mercadito.filter((m) => !domVivos.has(m.domicilio_id) && comoRecibe(m.historial) !== 'domicilio')
      .map((m) => ({ cliente_id: m.cliente_id, id: m.id, items: (m.items || []).map((i) => ({ nombre: i.nombre, cantidad: num(i.cantidad), producto_id: i.producto_id, fragil: !!i.apartado_fragil, foto: null })) })),
  ]
  let firmadas = {}, delCatalogo = {}
  if (fotos) {
    const prods = [...new Set(mercadito.flatMap((m) => (m.items || []).map((i) => i.producto_id)).filter(Boolean))]
    const [f, c] = await Promise.all([
      urlsFirmadas(supabase, aqui.map((p) => p.imagen_url), 3600),
      prods.length ? supabase.from('productos_tienda').select('id, imagen_url').in('id', prods) : { data: [] },
    ])
    firmadas = f
    delCatalogo = Object.fromEntries((c.data || []).map((p) => [p.id, p.imagen_url]))
  }
  const item = (p) => ({ nombre: p.descripcion, cantidad: num(p.cantidad), fragil: !!p.apartado_fragil, foto: p.imagen_url?.startsWith('http') ? p.imagen_url : firmadas[p.imagen_url] || null })
  const contar = (l) => l.reduce((n, i) => n + i.cantidad, 0)

  for (const id of ids) {
    const grupos = new Map()
    for (const p of aqui) if (p.cliente_id === id) grupos.set(p.entrega_id, [...(grupos.get(p.entrega_id) || []), p])
    sale[id] = [...grupos].map(([e, lista]) => {
      const bolsa = lista.filter((p) => !p.apartado_fragil)
      const bultos = [
        ...(bolsa.length ? [{ id: `e:${e}`, tipo: 'bolsa', pedidos: bolsa.map((p) => p.id), items: bolsa.map(item) }] : []),
        ...lista.filter((p) => p.apartado_fragil).map((p) => ({ id: `p:${p.id}`, tipo: 'fragil', pedidos: [p.id], items: [item(p)] })),
      ].map((b) => ({ ...b, piezas: contar(b.items) }))
      return { k: e, tipo: 'entrega', fecha: lista[0].entregas?.fecha_entrega || '', empaque: bolsa.find((p) => p.tipo_empaque)?.tipo_empaque || null, piezas: contar(lista.map(item)), fragiles: contar(lista.filter((p) => p.apartado_fragil).map(item)), bultos }
    }).sort((a, b) => a.fecha.localeCompare(b.fecha))
    const sueltos = enTienda.filter((x) => x.cliente_id === id && x.items.length)
      .map((x) => ({ id: x.id.startsWith('ap:') ? x.id : `m:${x.id}`, tipo: 'tienda', pedidos: [x.id], items: x.items.map((i) => ({ ...i, foto: i.foto || delCatalogo[i.producto_id] || null })), piezas: contar(x.items) }))
    if (sueltos.length) sale[id].push({ k: 'tienda', tipo: 'tienda', fecha: '', empaque: null, piezas: sueltos.reduce((n, b) => n + b.piezas, 0), fragiles: 0, bultos: sueltos })
  }
  return sale
}

// Pone en cada bulto si ya está en el mostrador. Una marca solo vale si el bulto
// trae las mismas piezas que cuando se marcó: si llegó algo más, se revisa otra vez.
export function conMarcas(grupos, marcas) {
  const g = grupos.map((x) => ({ ...x, bultos: x.bultos.map((b) => ({ ...b, marca: marcas?.[b.id]?.n === b.piezas ? marcas[b.id].e : null })) }))
  const todos = g.flatMap((x) => x.bultos)
  const no = todos.filter((b) => b.marca === 'no')
  return {
    grupos: g,
    resumen: {
      piezas: todos.reduce((n, b) => n + b.piezas, 0), bultos: todos.length,
      aqui: todos.filter((b) => b.marca === 'ok').length, falta: todos.filter((b) => !b.marca).length,
      bolsas: todos.filter((b) => b.tipo === 'bolsa' && b.marca === 'ok').length,
      sueltas: todos.filter((b) => b.tipo !== 'bolsa' && b.marca === 'ok').reduce((n, b) => n + b.piezas, 0),
      buscando: no.reduce((n, b) => n + b.piezas, 0), noEncontrados: no.flatMap((b) => b.pedidos), nombresNo: no.flatMap((b) => b.items.map((i) => i.nombre)),
    },
  }
}

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
// P + 10 letras: la pistola del mostrador lo lee igual que el D-XXXXX del cliente.
const nuevoPase = () => ({ pase_token: randomBytes(24).toString('base64url'), pase_codigo: 'P' + [...randomBytes(10)].map((b) => LETRAS[b % LETRAS.length]).join('') })

export async function recogidaViva(supabase, clienteId) {
  const { data, error } = await supabase.from('recogidas').select('*').eq('cliente_id', clienteId).in('estado', VIVAS).maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

// Crea el aviso o actualiza el que ya tenía (cambió la hora o quién recoge).
export async function avisar(supabase, { clienteId, llegaEn, otro = false, agregoId = null }) {
  const grupos = (await armarBultos(supabase, [clienteId]))[clienteId]
  if (!grupos.length) return { ok: false, mensaje: 'Todavía no hay nada listo para recoger.' }
  const antes = await recogidaViva(supabase, clienteId)
  const pase = !otro ? { pase_token: null, pase_codigo: null } : antes?.pase_token && antes.fecha === fechaLocal() ? {} : nuevoPase()
  const campos = { fecha: fechaLocal(), llega_en: llegaEn, recoge_otro: otro, ...pase }
  const r = antes
    ? await supabase.from('recogidas').update({ ...campos, version: antes.version + 1, ...(antes.fecha !== fechaLocal() ? { visto_en: null, llego_en: null } : {}) }).eq('id', antes.id).in('estado', VIVAS).select('*').maybeSingle()
    : await supabase.from('recogidas').insert({ ...campos, cliente_id: clienteId, agrego_id: agregoId, visto_en: agregoId ? new Date().toISOString() : null }).select('*').maybeSingle()
  // Dos toques seguidos: el segundo encuentra el aviso del primero.
  if (r.error?.code === '23505') return { ok: true, recogida: await recogidaViva(supabase, clienteId) }
  if (r.error || !r.data) return { ok: false, mensaje: 'No se pudo guardar. Intenta otra vez.' }
  return { ok: true, recogida: r.data }
}
