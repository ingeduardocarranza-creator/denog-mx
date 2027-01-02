'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { Gift, LayoutGrid, MessageCircle, Package, Search, Sparkles, Store, Truck, Wallet } from 'lucide-react'
import Marco, { useMarco } from '../components/tienda/Marco'
import Portadas from '../components/tienda/Portadas'
import { cuantos, Imagen, Seccion, TarjetaProducto } from '../components/tienda/Piezas'
import { useCarrito } from '../components/tienda/useCarrito'
import { agruparPublicaciones } from '../../lib/mercadito/variantes'
import { COLUMNAS_PUBLICAS } from '../../lib/mercadito/columnas'
import { fotoDe } from '../../lib/mercadito/estudio'
import { presentar } from '../../lib/mercadito/nombres'

// Invitación al grupo de ventas. Si cambia el enlace, cambiarlo también en app/pantalla/page.js.
const LINK_GRUPO_WHATSAPP = 'https://chat.whatsapp.com/IV2gJFYKrnX0eWYMk4xoB9'
const POR_TANDA = 24

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')
const plano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Mercadito() {
  return <Marco tab="mercadito" titulo="Mercadito"><Tienda /></Marco>
}

function Tienda() {
  const { avisar, agregado } = useMarco()
  const router = useRouter()
  const { agregar, cantidadDe } = useCarrito()
  const [productos, setProductos] = useState(null)
  const [falla, setFalla] = useState(false)
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState('')
  const [ver, setVer] = useState(POR_TANDA)

  // Se puede llegar con ?categoria=Nombre ya filtrado (portada, ligas).
  useEffect(() => {
    const leer = () => setCategoria(new URLSearchParams(window.location.search).get('categoria') || '')
    leer()
    window.addEventListener('popstate', leer)
    supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0).order('id', { ascending: false })
      .then(({ data, error }) => { setFalla(!!error); setProductos(agruparPublicaciones(data || [])) })
    return () => window.removeEventListener('popstate', leer)
  }, [])

  // Con foto primero; lo que todavía no tiene foto va al final.
  const todos = useMemo(() => {
    const l = (productos || []).map((p) => ({ ...p, _b: plano([p.nombre, p.categoria, ...Object.values(presentar(p.nombre)), ...(p.variantes || []).map((v) => v.nombre)].join(' ')), _e: !!fotoDe(p.id, p.imagen_url)?.linda }))
    return [...l.filter((p) => p.imagen_url), ...l.filter((p) => !p.imagen_url)]
  }, [productos])
  const categorias = useMemo(() => {
    const c = {}
    todos.forEach((p) => { if (p.categoria) (c[p.categoria] ||= []).push(p) })
    return Object.entries(c).sort((a, b) => b[1].length - a[1].length).map(([nombre, l]) => ({ nombre, foto: l.find((p) => p._e) || l.find((p) => p.imagen_url) }))
  }, [todos])

  const q = plano(texto.trim())
  const palabras = q.split(/\s+/).filter(Boolean)
  const lista = todos.filter((p) => (q ? palabras.every((w) => p._b.includes(w)) : !categoria || p.categoria === categoria))

  const elegir = (c) => {
    setTexto(''); setVer(POR_TANDA)
    if (c !== categoria) window.history.pushState(null, '', c ? `/mercadito?categoria=${encodeURIComponent(c)}` : '/mercadito')
    setCategoria(c)
    window.scrollTo({ top: 0 })
  }
  const buscar = (t) => { setTexto(t); setVer(POR_TANDA) }
  const poner = (p) => {
    if (p.variantes) { router.push(`/mercadito/producto/${p.id}`); return }
    if (agregar(p)) agregado(p)
    else avisar(Number(p.stock) === 1 ? 'Es la última pieza y ya está en tu carrito' : `Solo hay ${p.stock} en la tienda`)
  }
  const tarjeta = (p) => <TarjetaProducto key={p.id} producto={p} enCarrito={cantidadDe(p)} onAgregar={poner} />

  const busqueda = (
    <label className="bus"><Search size={20} />
      <input type="search" value={texto} onChange={(e) => buscar(e.target.value)} placeholder="Busca una marca o un producto" aria-label="Buscar en el Mercadito" enterKeyHint="search" />
    </label>
  )
  const fichas = (
    <div className="chs">{['', ...categorias.map((c) => c.nombre)].map((c) => (
      <button key={c} type="button" className="ch" aria-pressed={!q && c === categoria} onClick={() => elegir(c)}>{c || 'Todo'}</button>
    ))}</div>
  )
  const rejilla = (
    <>
      <div className="gri">{lista.slice(0, ver).map(tarjeta)}</div>
      {lista.length > ver && <button type="button" className="cla" style={{ maxWidth: 320, margin: '8px auto 0' }} onClick={() => setVer((v) => v + POR_TANDA)}>Ver más productos</button>}
    </>
  )

  if (!productos) return <>{busqueda}<div className="esq" style={{ height: 410 }} /><div className="gri">{[1, 2, 3, 4].map((i) => <div key={i} className="esq" style={{ aspectRatio: '.7' }} />)}</div></>
  if (!todos.length) return <>{busqueda}<p className="vac">{falla ? 'No pudimos cargar los productos. Revisa tu internet y vuelve a abrir la página.' : 'Por ahora no hay productos publicados.'}</p></>

  if (q || categoria) {
    return <>{busqueda}<Seccion titulo={q ? 'Resultados' : categoria} nota={cuantos(lista.length, 'producto', 'productos')}>{fichas}{lista.length ? rejilla : <p className="vac">No encontramos ese producto. Prueba con la marca.</p>}</Seccion></>
  }

  // Las repisas solo llevan productos con foto de estudio, para que se vean parejas.
  const lindos = todos.filter((p) => p._e)
  const bbw = lindos.filter((p) => presentar(p.nombre).marca === 'Bath & Body Works')
  const regalos = lindos.filter((p) => Number(p.precio_venta) >= 80 && Number(p.precio_venta) <= 300 && /cuidado|velas|accesorios|tazas|juguetes/i.test(plano(p.categoria)))
  return (
    <>
      {busqueda}
      <Portadas productos={lindos} onBuscar={buscar} />
      <Seccion icono={LayoutGrid} titulo="Explora">
        <div className="cats">{categorias.slice(0, 6).map(({ nombre, foto }) => {
          const f = foto && fotoDe(foto.id, foto.imagen_url)
          return <button key={nombre} type="button" className="cat" onClick={() => elegir(nombre)}><span style={f?.tono ? { '--t': f.tono } : { '--t': '#efe5d8', position: 'relative' }}>{f ? <Imagen foto={f} /> : <span className="sinf"><Package size={36} strokeWidth={1.3} /></span>}</span>{nombre}</button>
        })}</div>
      </Seccion>
      {lindos.length > 0 && <Seccion icono={Sparkles} titulo="Recién llegado" nota="Ya está en la tienda"><div className="riel">{lindos.slice(0, 10).map(tarjeta)}</div></Seccion>}
      {bbw.length > 3 && (
        <section className="rep">
          <div><h2>Bath & Body Works</h2><p>Body mist, cremas y antibacteriales.</p><button type="button" className="mas" onClick={() => buscar('bath & body')}>Ver la marca</button></div>
          <div className="fil">{repisa(bbw).map((p) => <a key={p.id} href={`/mercadito/producto/${p.id}`} aria-label={presentar(p.nombre).nombre}><Imagen foto={fotoDe(p.id, p.imagen_url)} /></a>)}</div>
        </section>
      )}
      <a className="grupo-wa" href={LINK_GRUPO_WHATSAPP} target="_blank" rel="noopener noreferrer"><MessageCircle size={34} strokeWidth={1.7} /><span><b>Únete al grupo de WhatsApp</b>Ahí publicamos las ventas en línea.</span><em>Unirme</em></a>
      {regalos.length > 3 && <Seccion icono={Gift} titulo="Para regalar" nota="Todo de $300 o menos"><div className="riel">{regalos.slice(0, 10).map(tarjeta)}</div></Seccion>}
      <div className="ofr">
        <div><Wallet size={26} /><span><b>No pagas al pedir</b>Primero confirmamos que esté.</span></div>
        <div><Store size={26} /><span><b>Recoge en la tienda</b>Solo o junto con tu entrega.</span></div>
        <div><Truck size={26} /><span><b>A domicilio</b>Desde $50, el día que elijas.</span></div>
      </div>
      <Seccion icono={Store} titulo="Todo el Mercadito" nota={cuantos(todos.length, 'producto', 'productos')}>{fichas}{rejilla}</Seccion>
    </>
  )
}

// Cuatro distintos para la repisa: un body mist, un spray, una vela, una crema…
function repisa(l) {
  const tipos = new Map()
  l.forEach((p) => { const t = presentar(p.nombre).nombre.split(' ')[0]; if (!tipos.has(t)) tipos.set(t, p) })
  const unos = [...tipos.values()].slice(0, 4)
  return [...unos, ...l.filter((p) => !unos.includes(p))].slice(0, 4)
}
