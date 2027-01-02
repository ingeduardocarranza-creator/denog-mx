'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { Check, ChevronRight, Heart, Minus, Package, Plus, Ruler, Share2, Star, Store, Truck } from 'lucide-react'
import Marco, { useMarco } from '../../../components/tienda/Marco'
import { dinero, Foto, Imagen, quedan, Seccion, TarjetaProducto } from '../../../components/tienda/Piezas'
import { useCarrito } from '../../../components/tienda/useCarrito'
import { leerCarrito, guardarCarrito, actualizarCantidad } from '../../../../lib/mercadito/carritoUtils'
import { tituloDe, agruparPublicaciones } from '../../../../lib/mercadito/variantes'
import { COLUMNAS_PUBLICAS } from '../../../../lib/mercadito/columnas'
import { presentar } from '../../../../lib/mercadito/nombres'
import { fotoDe } from '../../../../lib/mercadito/estudio'
import { miniatura } from '../../../../lib/fotos/miniatura'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')

export default function FichaProducto() {
  const { id } = useParams()
  return <Ficha key={id} id={id} />
}

function Ficha({ id }) {
  const [producto, setProducto] = useState(undefined) // el artículo principal del grupo (o el único)
  const [variantes, setVariantes] = useState([])
  const [selId, setSelId] = useState(null)
  const [resenas, setResenas] = useState([])
  const [relacionados, setRelacionados] = useState([])

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { data } = await supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('id', id).eq('mostrar_en_mercadito', true).maybeSingle()
      if (!vivo) return
      if (!data) { setProducto(null); return }
      // ¿Es parte de un grupo de variantes? Se cargan las hermanas publicadas y con
      // stock: lo agotado no se muestra (y vuelve solo cuando se repone).
      const grupo = data.grupo_id ?? data.id
      const { data: hermanas } = await supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS)
        .or(`id.eq.${grupo},grupo_id.eq.${grupo}`).eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0).order('id', { ascending: true })
      const lista = hermanas || []
      if (!vivo) return
      if (!lista.length) { setProducto(null); return }
      // El artículo principal da el título, la descripción y las fotos extra,
      // aunque él mismo esté agotado.
      let cabeza = lista.find((m) => m.grupo_id == null)
      if (!cabeza) cabeza = (await supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('id', grupo).maybeSingle()).data || lista[0]
      if (!vivo) return
      setVariantes(lista)
      setSelId((lista.find((m) => String(m.id) === String(id)) || lista[0]).id)
      setProducto(cabeza)

      const [r, rel] = await Promise.all([
        supabase.from('mercadito_resenas').select('estrellas, comentario, clientes(nombre)').in('producto_id', [...new Set([...lista.map((m) => m.id), cabeza.id])]).order('creado_en', { ascending: false }),
        cabeza.categoria ? supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('categoria', cabeza.categoria).eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0).order('id', { ascending: false }).limit(60) : { data: [] },
      ])
      if (!vivo) return
      setResenas(r.data || [])
      // De la misma marca o del mismo tipo primero, y con foto.
      const yo = presentar(tituloDe(cabeza))
      const cerca = (p) => { const x = presentar(p.nombre); return (x.nombre.split(' ')[0] === yo.nombre.split(' ')[0] ? 2 : 0) + (yo.marca && x.marca === yo.marca ? 1 : 0) + (fotoDe(p.id, p.imagen_url)?.estudio ? 1 : 0) + (p.imagen_url ? 2 : 0) }
      setRelacionados(agruparPublicaciones((rel.data || []).filter((p) => (p.grupo_id ?? p.id) !== grupo)).sort((a, b) => cerca(b) - cerca(a)).slice(0, 8))
    })()
    return () => { vivo = false }
  }, [id])

  const sel = variantes.find((m) => m.id === selId) || producto
  return (
    <Marco tab="mercadito" ficha pie={sel && <Boton sel={sel} />}>
      {producto === undefined ? <div className="fic"><div className="foto" /><div className="inf"><div className="esq" style={{ height: 220 }} /></div></div>
        : producto === null ? <div className="vacio" style={{ paddingTop: 110 }}><Package size={54} strokeWidth={1.2} /><h2>Ya no está disponible</h2><p className="nota">Se acabó o dejamos de tenerlo.</p><Link className="btn" href="/mercadito" style={{ maxWidth: 320 }}>Ver el Mercadito</Link></div>
          : <Detalle key={sel.id} {...{ producto, variantes, sel, setSelId, resenas, relacionados }} />}
    </Marco>
  )
}

// Agregar, y si ya está en el carrito, más o menos piezas y ver el carrito.
function Boton({ sel }) {
  const { abrirCarrito } = useMarco()
  const { agregar, cantidadDe } = useCarrito()
  const [recien, setRecien] = useState(false) // acaba de tocar Agregar
  useEffect(() => {
    if (!recien) return
    const t = setTimeout(() => setRecien(false), 1200)
    return () => clearTimeout(t)
  }, [recien])
  const n = cantidadDe({ id: sel.id })
  const stock = Number(sel.stock) || 0
  if (!n) return <button type="button" className="btn" onClick={() => { if (agregar(sel)) setRecien(true) }}>Agregar al carrito</button>
  return (
    <div className="gde">
      <span className="cua">
        <button type="button" onClick={() => guardarCarrito(actualizarCantidad(leerCarrito(), sel.id, n - 1))} aria-label="Quitar una pieza"><Minus size={20} /></button>
        <b>{n}</b>
        <button type="button" disabled={n >= stock} onClick={() => agregar(sel)} aria-label="Agregar una pieza"><Plus size={20} /></button>
      </span>
      <button type="button" className={`btn cambia ${recien ? 'recien' : ''}`} onClick={abrirCarrito}><span aria-hidden={recien}>Ver carrito</span><span role="status">{recien && <><Check size={20} strokeWidth={2.6} />Agregado</>}</span></button>
    </div>
  )
}

function Detalle({ producto, variantes, sel, setSelId, resenas, relacionados }) {
  const { avisar, agregado } = useMarco()
  const { agregar, cantidadDe } = useCarrito()
  const principal = sel.imagen_url || producto.imagen_url
  const [foto, setFoto] = useState(principal)
  const fotos = [...new Set([principal, ...(producto.galeria || [])].filter(Boolean))]
  const { marca, nombre, medida } = presentar(tituloDe(producto))
  const stock = Number(sel.stock) || 0
  const promedio = resenas.length ? resenas.reduce((a, r) => a + r.estrellas, 0) / resenas.length : 0

  const compartir = async () => {
    const url = window.location.href
    const text = `Mira este producto en el Mercadito de Denog: ${[marca, nombre].filter(Boolean).join(' ')}, ${dinero(sel.precio_venta)}`
    if (navigator.share) { try { await navigator.share({ text, url }) } catch { /* lo cerró */ } return }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank', 'noopener')
  }

  return (
    <>
      <nav className="ruta solo" aria-label="Ruta" style={{ marginBottom: -20 }}><Link className="link" href="/mercadito">Mercadito</Link>{producto.categoria && <><ChevronRight size={16} /><Link className="link" href={`/mercadito?categoria=${encodeURIComponent(producto.categoria)}`}>{producto.categoria}</Link></>}</nav>
      <div className="fic">
        <div>
          <Foto producto={sel.imagen_url ? sel : producto} url={foto} pronto />
          {fotos.length > 1 && <div className="tirita">{fotos.map((u, i) => <button key={u} type="button" className={u === foto ? 'on' : ''} onClick={() => setFoto(u)} aria-label={`Foto ${i + 1}`}><Imagen foto={{ src: miniatura(u, 256), original: u }} /></button>)}</div>}
        </div>
        <div className="inf">
          <div><span className="ma">{marca}</span><h2>{nombre}</h2></div>
          <div className="cabs" style={{ alignItems: 'center' }}><span className="pre">{dinero(sel.precio_venta)}</span><span className={`est ${stock < 4 ? '' : 'v'}`}>{quedan(stock) || 'En la tienda'}</span></div>
          {resenas.length > 0 && <div className="ruta"><Star size={18} fill="#c98a1b" color="#c98a1b" /><b>{promedio.toFixed(1)}</b>{resenas.length === 1 ? '1 opinión' : `${resenas.length} opiniones`}</div>}
          {variantes.length > 1 && <div className="chs" style={{ flexWrap: 'wrap' }} role="group" aria-label="Elige una opción">{variantes.map((m) => <button key={m.id} type="button" className="ch" aria-pressed={m.id === sel.id} onClick={() => setSelId(m.id)}>{m.variante || m.nombre}</button>)}</div>}
          <div className="solo"><Boton sel={sel} /></div>
          {producto.descripcion && <p className="desc">{producto.descripcion}</p>}
          <div className="lis">
            {medida && <div><Ruler size={24} /><span className="q"><b>{medida}</b>Presentación</span></div>}
            <div><Store size={24} /><span className="q"><b>Recógelo en la tienda</b>Solo o junto con tu entrega</span></div>
            <div><Truck size={24} /><span className="q"><b>O te lo llevamos</b>Domicilio desde $50</span></div>
          </div>
          <button type="button" className="link" onClick={compartir}><Share2 size={18} />Compartir</button>
        </div>
      </div>
      {relacionados.length > 0 && (
        <Seccion icono={Heart} titulo="También te puede gustar"><div className="riel">{relacionados.map((p) => (
          <TarjetaProducto key={p.id} producto={p} enCarrito={cantidadDe(p)} onAgregar={p.variantes ? null : (x) => (agregar(x) ? agregado(x) : avisar(`Solo hay ${x.stock} en la tienda`))} />
        ))}</div></Seccion>
      )}
      {resenas.length > 0 && (
        <Seccion icono={Star} titulo="Opiniones"><div className="lis">{resenas.map((r, i) => <div key={i}><span className="q"><b>{r.clientes?.nombre?.split(' ')[0] || 'Cliente'}</b>{r.comentario}</span><span className="m">{r.estrellas} de 5</span></div>)}</div></Seccion>
      )}
    </>
  )
}
