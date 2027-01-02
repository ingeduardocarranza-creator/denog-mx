import { DE_NUEVO, VOLVER, diferencia, esperado, seMovio, yaVendidas } from './cuentas'

export class Aviso extends Error {}
const SIN = 'Sin categoría'
const bien = ({ data, error }) => { if (error) throw new Error(error.message); return data }

// Supabase entrega máximo 1000 renglones por consulta.
export async function todo(consulta) {
  const l = []
  for (let i = 0; ; i += 1000) {
    const d = bien(await consulta().range(i, i + 999)) || []
    l.push(...d)
    if (d.length < 1000) return l
  }
}
const enPartes = async (ids, f, n = 150) => { const l = []; for (let i = 0; i < ids.length; i += n) l.push(...await f(ids.slice(i, i + n))); return l }
const deSeccion = (q, c) => (c === SIN ? q.is('categoria', null) : q.eq('categoria', c))
const ahora = () => new Date().toISOString()

const productosDe = (sb, categoria) => todo(() => deSeccion(sb.from('productos_tienda').select('id, nombre, codigo_barras, stock, costo, imagen_url').eq('activo', true), categoria).order('nombre').order('id'))
const renglonesDe = (sb, id) => todo(() => sb.from('conteos_inventario_detalle').select('*').eq('conteo_id', id).order('id'))

export async function abierto(sb, id) {
  const c = bien(await sb.from('conteos_inventario').select('*').eq('id', id).maybeSingle())
  if (!c) throw new Aviso('Ese conteo ya no existe')
  if (c.estado !== 'abierto') throw new Aviso('Este conteo ya se terminó')
  return c
}

async function vendidas(sb) {
  const [apartados, domicilios, pedidos] = await Promise.all([
    // El que ya va en camino no está en la tienda.
    todo(() => sb.from('apartados_tienda').select('producto_id, cantidad, domicilio:domicilios(estado)').eq('estado', 'apartado').order('id')),
    todo(() => sb.from('domicilios').select('items_tienda').eq('es_externo', true).in('estado', ['pendiente', 'confirmado']).order('id')),
    todo(() => sb.from('pedidos_mercadito').select('items').not('estado', 'in', '(entregado,cancelado)').eq('en_apartados', false).order('id')),
  ])
  return yaVendidas({ apartados: apartados.filter(a => a.domicilio?.estado !== 'en_camino'), domicilios, pedidos })
}

// ── Leer ────────────────────────────────────────────────────────────────
export async function secciones(sb, admin) {
  const [productos, conteos, regresados] = await Promise.all([
    todo(() => sb.from('productos_tienda').select('id, categoria, stock').eq('activo', true).order('id')),
    todo(() => sb.from('conteos_inventario').select('id, categoria, estado, iniciado_en, cerrado_en').order('iniciado_en', { ascending: false }).order('id')),
    todo(() => sb.from('conteos_inventario_detalle').select('id, producto_id').eq('estado_revision', 'rechazado').eq('nota_revision', VOLVER).order('id')),
  ])
  const abiertos = conteos.filter(c => c.estado === 'abierto')
  const contados = abiertos.length ? await todo(() => sb.from('conteos_inventario_detalle').select('conteo_id, producto_id, stock_sistema').in('conteo_id', abiertos.map(c => c.id)).order('id')) : []
  const s = {}
  for (const p of productos) {
    const c = p.categoria || SIN
    const x = (s[c] ||= { categoria: c, articulos: 0, piezas: 0, productos: [] })
    x.productos.push(p)
    if (p.stock > 0) { x.articulos++; x.piezas += p.stock }
  }
  const lista = Object.values(s).map(({ productos: l, ...x }) => {
    const a = abiertos.find(c => c.categoria === x.categoria)
    const cerrados = conteos.filter(c => c.categoria === x.categoria && c.estado === 'cerrado')
    const de = a ? new Map(contados.filter(d => d.conteo_id === a.id).map(d => [d.producto_id, d])) : null
    const esp = de ? l.filter(p => esperado(p, de.get(p.id))) : []
    if (!admin) delete x.piezas
    return { ...x, ultima: cerrados.map(c => c.cerrado_en).sort().pop() || null, abierto: a ? { id: a.id, en: a.iniciado_en, total: esp.length, van: esp.filter(p => de.has(p.id)).length } : null }
  })
  // Primero lo que nunca se ha contado, luego lo más viejo.
  lista.sort((a, b) => String(a.ultima || '').localeCompare(String(b.ultima || '')) || b.articulos - a.articulos)
  const regresadosProd = regresados.length ? await enPartes(regresados.map(r => r.producto_id), async ids => bien(await sb.from('productos_tienda').select('id, nombre, categoria, imagen_url').in('id', ids))) : []
  return { secciones: lista, regresados: regresados.map(r => ({ id: r.id, producto: regresadosProd.find(p => p.id === r.producto_id) })).filter(r => r.producto) }
}

export async function conteo(sb, id) {
  const c = await abierto(sb, id)
  const [productos, filas, apartadas] = await Promise.all([productosDe(sb, c.categoria), renglonesDe(sb, id), vendidas(sb)])
  const de = new Map(filas.map(f => [f.producto_id, f]))
  // A quien cuenta nunca se le manda cuántas dice el sistema.
  const items = productos.map(p => {
    const r = de.get(p.id)
    return { id: p.id, nombre: p.nombre, codigo: p.codigo_barras || '', foto: p.imagen_url || null, esperado: esperado(p, r), contado: r ? r.cantidad_contada : null, en: r?.contado_en || null, apartadas: apartadas[p.id] || 0 }
  })
  return { sesion: { id: c.id, categoria: c.categoria }, items }
}

const pendientesDe = (productos, filas) => {
  const de = new Map(filas.map(f => [f.producto_id, f]))
  return {
    faltan: productos.filter(p => !de.has(p.id) && p.stock > 0),
    malos: productos.filter(p => de.get(p.id)?.diferencia).map(p => ({ p, r: de.get(p.id) })),
  }
}

// Lo que no cuadra, al terminar. El número del sistema, solo para el admin.
export async function revision(sb, id, admin) {
  const c = await abierto(sb, id)
  const { malos } = pendientesDe(await productosDe(sb, c.categoria), await renglonesDe(sb, id))
  return malos.map(({ p, r }) => ({ id: p.id, contado: r.cantidad_contada, movido: seMovio(p, r), ...(admin && { sistema: p.stock }) }))
}

export async function porRevisar(sb) {
  const filas = await todo(() => sb.from('conteos_inventario_detalle').select('id, conteo_id, producto_id, stock_sistema, cantidad_contada, diferencia, justificacion, contado_en, contador:clientes(nombre)').eq('estado_revision', 'pendiente').order('contado_en').order('id'))
  const productos = await enPartes([...new Set(filas.map(f => f.producto_id))], async ids => bien(await sb.from('productos_tienda').select('id, nombre, stock, costo, imagen_url, categoria').in('id', ids)))
  const de = new Map(productos.map(p => [p.id, p]))
  return filas.map(f => ({ ...f, producto: de.get(f.producto_id) || null }))
}

export async function historial(sb, admin) {
  const conteos = bien(await sb.from('conteos_inventario').select('id, categoria, cerrado_en, cerrador:clientes!conteos_inventario_cerrado_por_fkey(nombre)').eq('estado', 'cerrado').order('cerrado_en', { ascending: false }).limit(40))
  if (!conteos.length) return []
  const filas = await todo(() => sb.from('conteos_inventario_detalle').select('id, conteo_id, producto_id, stock_sistema, cantidad_contada, diferencia, justificacion, estado_revision, nota_revision').in('conteo_id', conteos.map(c => c.id)).order('id'))
  const malas = filas.filter(f => f.diferencia)
  const productos = await enPartes([...new Set(malas.map(f => f.producto_id))], async ids => bien(await sb.from('productos_tienda').select('id, nombre, costo').in('id', ids)))
  const de = new Map(productos.map(p => [p.id, p]))
  return conteos.map(c => ({
    id: c.id, categoria: c.categoria, en: c.cerrado_en, quien: c.cerrador?.nombre || '',
    articulos: filas.filter(f => f.conteo_id === c.id).length,
    diferencias: malas.filter(f => f.conteo_id === c.id).map(f => ({ id: f.id, nombre: de.get(f.producto_id)?.nombre || 'Artículo', sistema: f.stock_sistema, contado: f.cantidad_contada, motivo: f.justificacion, estado: f.estado_revision, nota: f.nota_revision, ...(admin && { costo: Number(de.get(f.producto_id)?.costo) || 0 }) })),
  }))
}

const normal = t => { const s = String(t || '').trim().toLowerCase(); return /^\d+$/.test(s) ? s.replace(/^0+/, '') : s }
export async function buscarCodigo(sb, codigo) {
  const c = normal(codigo)
  if (!c) return null
  const p = (await todo(() => sb.from('productos_tienda').select('nombre, codigo_barras, categoria, activo').order('id'))).find(x => normal(x.codigo_barras) === c)
  return p ? { nombre: p.nombre, categoria: p.categoria || SIN, activo: p.activo } : null
}

// ── Contar ──────────────────────────────────────────────────────────────
export async function empezar(sb, categoria, quien) {
  const abiertos = async () => bien(await sb.from('conteos_inventario').select('id').eq('categoria', categoria).eq('estado', 'abierto').order('iniciado_en').order('id'))
  const ya = (await abiertos())[0]
  if (ya) return ya.id
  const total = (await productosDe(sb, categoria)).filter(p => p.stock > 0).length
  const mio = bien(await sb.from('conteos_inventario').insert([{ categoria, iniciado_por: quien, total_productos: total }]).select('id').single())
  // Si dos personas empezaron al mismo tiempo, las dos siguen en el primero.
  const primero = (await abiertos())[0]
  if (primero && primero.id !== mio.id) { bien(await sb.from('conteos_inventario').delete().eq('id', mio.id)); return primero.id }
  return mio.id
}

const producto = async (sb, c, id) => {
  const p = bien(await deSeccion(sb.from('productos_tienda').select('id, stock').eq('id', id).eq('activo', true), c.categoria).maybeSingle())
  if (!p) throw new Aviso('Ese artículo ya no está en esta sección')
  return p
}

// Suma o quita piezas. Dos celulares pueden contar lo mismo a la vez: solo se
// escribe si nadie lo cambió desde que se leyó; si no, se vuelve a leer.
export async function sumar(sb, c, productoId, n, quien) {
  const p = await producto(sb, c, productoId)
  for (let i = 0; i < 8; i++) {
    const r = bien(await sb.from('conteos_inventario_detalle').select('*').eq('conteo_id', c.id).eq('producto_id', p.id).maybeSingle())
    if (!r) {
      if (n <= 0) return null
      const { error } = await sb.from('conteos_inventario_detalle').insert([{ conteo_id: c.id, producto_id: p.id, stock_sistema: p.stock, ...diferencia(n, p.stock), contado_por: quien }])
      if (!error) return n
      if (error.code !== '23505') throw new Error(error.message)
      continue
    }
    const van = r.cantidad_contada + n
    const q = van > 0
      ? sb.from('conteos_inventario_detalle').update({ ...diferencia(van, r.stock_sistema), justificacion: null, contado_por: quien, contado_en: ahora() })
      : sb.from('conteos_inventario_detalle').delete()   // quitar la única pieza lo regresa a "Faltan"
    const listo = bien(await q.eq('id', r.id).eq('cantidad_contada', r.cantidad_contada).eq('stock_sistema', r.stock_sistema).select('id'))
    if (listo.length) return van > 0 ? van : null
  }
  throw new Aviso('Alguien más está contando ese artículo. Intenta otra vez.')
}

// Al terminar se busca otra vez: lo que se diga aquí es lo que hay AHORA.
export async function fijar(sb, c, productoId, cantidad, quien) {
  const p = await producto(sb, c, productoId)
  bien(await sb.from('conteos_inventario_detalle').upsert({ conteo_id: c.id, producto_id: p.id, stock_sistema: p.stock, ...diferencia(cantidad, p.stock), justificacion: null, contado_por: quien, contado_en: ahora() }, { onConflict: 'conteo_id,producto_id' }))
}

export async function noHay(sb, c, ids, quien) {
  const { faltan } = pendientesDe(await productosDe(sb, c.categoria), await renglonesDe(sb, c.id))
  // Solo los que la persona vio en pantalla; si ya los contó alguien, se respetan.
  const l = faltan.filter(p => ids.includes(p.id)).map(p => ({ conteo_id: c.id, producto_id: p.id, stock_sistema: p.stock, ...diferencia(0, p.stock), contado_por: quien }))
  if (l.length) bien(await sb.from('conteos_inventario_detalle').upsert(l, { onConflict: 'conteo_id,producto_id', ignoreDuplicates: true }))
}

// Un conteo nuevo deja sin efecto lo que estaba por revisar del mismo
// artículo; si no, al aprobar los dos se descontaría dos veces.
async function reemplazar(sb, c, productos) {
  for (const [estado, nota] of [['pendiente', null], ['rechazado', VOLVER]]) {
    await enPartes(productos, async ids => {
      let q = sb.from('conteos_inventario_detalle').update({ estado_revision: 'rechazado', nota_revision: DE_NUEVO, revisado_en: ahora() }).eq('estado_revision', estado).neq('conteo_id', c.id).in('producto_id', ids)
      if (nota) q = q.eq('nota_revision', nota)
      bien(await q)
      return []
    })
  }
}

// Terminar: las diferencias quedan por revisar y, si terminó un admin, se
// aceptan de una vez. Aceptar SUMA la diferencia al stock de hoy, así que una
// venta a medio conteo no se pierde; y si algo falla, queda en Revisar.
export async function terminar(sb, c, motivos, quien, admin) {
  const productos = await productosDe(sb, c.categoria), filas = await renglonesDe(sb, c.id)
  const { faltan, malos } = pendientesDe(productos, filas)
  if (faltan.length) throw new Aviso(`Todavía faltan ${faltan.length} por contar`)
  const grupos = {}
  for (const { p, r } of malos) {
    if (seMovio(p, r)) throw new Aviso(`Hubo una venta o entrada de ${p.nombre}. Cuéntalo otra vez.`)
    const m = String(motivos?.[p.id] || '').trim().slice(0, 200)
    if (!m) throw new Aviso(`Falta decir qué pasó con ${p.nombre}`)
    ;(grupos[m] ||= []).push(r.id)
  }
  const cerrado = bien(await sb.from('conteos_inventario').update({ estado: 'cerrado', cerrado_por: quien, cerrado_en: ahora(), total_productos: filas.length }).eq('id', c.id).eq('estado', 'abierto').select('id'))
  if (!cerrado.length) throw new Aviso('Este conteo ya se terminó')
  try {
    await reemplazar(sb, c, filas.map(f => f.producto_id))
    for (const [m, ids] of Object.entries(grupos)) await enPartes(ids, async l => { bien(await sb.from('conteos_inventario_detalle').update({ justificacion: m, estado_revision: 'pendiente' }).in('id', l)); return [] })
  } catch (e) {
    await sb.from('conteos_inventario_detalle').update({ estado_revision: 'aplicado' }).eq('conteo_id', c.id).eq('estado_revision', 'pendiente')
    await sb.from('conteos_inventario').update({ estado: 'abierto', cerrado_por: null, cerrado_en: null }).eq('id', c.id)
    throw e
  }
  let quedaron = admin ? 0 : malos.length
  if (admin) for (const { r } of malos) { try { await resolver(sb, r.id, true, quien) } catch { quedaron++ } }
  return { diferencias: malos.length, quedaron }
}

// ── Revisar ─────────────────────────────────────────────────────────────
export async function resolver(sb, id, aprobar, quien) {
  const r = bien(await sb.from('conteos_inventario_detalle').select('producto_id, diferencia').eq('id', id).maybeSingle())
  const d = bien(await sb.rpc('resolver_diferencia_inventario', { p_detalle_id: id, p_aprobar: aprobar, p_revisado_por: quien, p_nota: aprobar ? null : VOLVER }))
  // Si ese artículo se está contando en este momento, su conteo partió del
  // stock de antes del ajuste: se pone al día para no ajustarlo dos veces.
  if (aprobar && r) {
    const otros = bien(await sb.from('conteos_inventario_detalle').select('id, stock_sistema, cantidad_contada, conteo:conteos_inventario!inner(estado)').eq('producto_id', r.producto_id).eq('conteo.estado', 'abierto'))
    for (const o of otros) { const s = o.stock_sistema + r.diferencia; bien(await sb.from('conteos_inventario_detalle').update({ stock_sistema: s, ...diferencia(o.cantidad_contada, s) }).eq('id', o.id)) }
  }
  return d?.[0]
}

// El admin lo regresó: se cuenta solo ese artículo y vuelve a Revisar.
export async function recontar(sb, id, cantidad, quien) {
  const r = bien(await sb.from('conteos_inventario_detalle').select('id, producto_id').eq('id', id).eq('estado_revision', 'rechazado').eq('nota_revision', VOLVER).maybeSingle())
  if (!r) throw new Aviso('Ese artículo ya se contó otra vez')
  const p = bien(await sb.from('productos_tienda').select('stock').eq('id', r.producto_id).single())
  const d = diferencia(cantidad, p.stock)
  const l = bien(await sb.from('conteos_inventario_detalle').update({ stock_sistema: p.stock, ...d, contado_por: quien, contado_en: ahora(), estado_revision: d.diferencia ? 'pendiente' : 'aplicado', nota_revision: null, revisado_por: null, revisado_en: null }).eq('id', id).eq('estado_revision', 'rechazado').select('id'))
  if (!l.length) throw new Aviso('Ese artículo ya se contó otra vez')
  return { cuadra: !d.diferencia }
}
