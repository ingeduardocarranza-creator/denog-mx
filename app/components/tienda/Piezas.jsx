'use client'
// Piezas que comparten todas las pantallas del cliente.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Package, Plus, X } from 'lucide-react'
import { fotoDe } from '../../../lib/mercadito/estudio'
import { presentar } from '../../../lib/mercadito/nombres'
import { separarTalla } from '../../../lib/tallas'

export const dinero = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(Math.round((Number(n) || 0) * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })
export const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const esFecha = (f) => /^\d{4}-\d{2}-\d{2}/.test(f || '')
const aDia = (f) => new Date(f.slice(0, 10) + 'T12:00:00')
export const diaMes = (f) => (esFecha(f) ? `${aDia(f).getDate()} de ${MESES[aDia(f).getMonth()]}` : 'Sin fecha')
export const diaLargo = (f) => (esFecha(f) ? `${DIAS[aDia(f).getDay()]} ${diaMes(f)}` : 'Sin fecha')
export const quedan = (n) => (n === 1 ? 'Última pieza' : n > 0 && n < 4 ? `Quedan ${n}` : '')

// La imagen chica la hace Vercel; si falla, se usa la original.
export function Imagen({ foto, alt = '', ...resto }) {
  const [rota, setRota] = useState(null)
  const src = rota === foto.src && foto.original ? foto.original : foto.src
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => foto.original && rota !== foto.src && setRota(foto.src)} {...resto} />
}

export function Foto({ producto, url, pronto }) {
  const f = fotoDe(producto.id, url || producto.imagen_url)
  return (
    <span className={`foto ${f && !f.estudio ? 'orig' : ''}`} style={f?.tono ? { '--t': f.tono } : undefined}>
      {f ? <Imagen foto={f} {...(pronto ? { loading: 'eager', fetchPriority: 'high' } : {})} /> : <span className="sinf"><Package size={44} strokeWidth={1.3} /></span>}
    </span>
  )
}

// Cuadrito de un producto. `id` solo si es del catálogo (tiene foto de estudio).
export function Mini({ id, url, cantidad = 1, onClick, nombre = '' }) {
  const f = id ? fotoDe(id, url, true) : url ? { src: url } : null
  const C = onClick && f ? 'button' : 'span'
  return (
    <C className={`min ${f?.estudio ? 'g' : ''} ${onClick && f ? 'zoom' : ''}`} style={f?.tono ? { '--t': f.tono } : undefined} {...(onClick && f ? { type: 'button', onClick, 'aria-label': `Ver la foto de ${nombre}` } : {})}>
      {f ? <Imagen foto={f} /> : <span className="sinf"><Package size={26} strokeWidth={1.4} /></span>}
      {cantidad > 1 && <b>{cantidad}</b>}
    </C>
  )
}

export function TarjetaProducto({ producto: p, enCarrito = 0, onAgregar, href }) {
  const { marca, nombre } = presentar(p.nombre)
  const stock = Number(p.stock) || 0
  const [toco, setToco] = useState(false) // el número solo brinca si lo tocó, no al abrir la página
  const cuerpo = (
    <>
      <Foto producto={p} />
      <span className="ma">{marca || '\u00a0'}</span>
      <span className="no">{nombre}</span>
      <span className="pr">{p.precioVaria ? `Desde ${dinero(p.precio_venta)}` : dinero(p.precio_venta)}{quedan(stock) && <small>{quedan(stock)}</small>}</span>
    </>
  )
  return (
    <article className="pro">
      {href === null ? <button type="button" onClick={() => onAgregar(p)}>{cuerpo}</button> : <Link href={href || `/mercadito/producto/${p.id}`} prefetch={false}>{cuerpo}</Link>}
      {onAgregar && (
        <button type="button" className={`agr ${enCarrito ? 'ya' : ''}`} onClick={() => { setToco(true); onAgregar(p) }} aria-label={`Agregar ${nombre} al carrito`}>
          {enCarrito ? <span key={enCarrito} className={toco ? 'brinca' : undefined}>{enCarrito}</span> : <Plus size={22} strokeWidth={2} />}
        </button>
      )}
    </article>
  )
}

export function Seccion({ titulo, nota, icono: Icono, mas, children, ...resto }) {
  return (
    <section className="sec" {...resto}>
      <div className="cabs titu">{Icono && <span className="ico" aria-hidden="true"><Icono size={27} strokeWidth={2} /></span>}<div><h2>{titulo}</h2>{nota && <p>{nota}</p>}</div>{mas}</div>
      {children}
    </section>
  )
}

export const VerMas = ({ href, children = 'Ver todo' }) => <Link className="mas" href={href}>{children}<ChevronRight size={18} /></Link>

// Renglón de un artículo: foto, piezas, talla en etiqueta y precio.
export function Renglon({ id, foto, nombre, cantidad = 1, precio, fragil, nota, onFoto }) {
  const t = separarTalla(nombre || '')
  const p = presentar(t.nombre || nombre)
  const limpio = id ? [p.nombre, p.medida].filter(Boolean).join(', ') : t.nombre || nombre
  return (
    <div>
      <Mini id={id} url={foto} cantidad={cantidad} nombre={limpio} onClick={onFoto && foto ? () => onFoto({ url: foto, nombre: limpio }) : undefined} />
      <span className="q">
        <b>{limpio}</b>
        {id && p.marca && <span className="chica">{p.marca}</span>}
        {nota && <span className="chica">{nota}</span>}
        {(t.talla || fragil) && <span style={{ display: 'block' }}>{t.talla && <span className="tal">Talla {t.talla}</span>}{fragil && <span className="tal f">Frágil</span>}</span>}
      </span>
      {precio != null && <span className="m">{dinero(precio)}</span>}
    </div>
  )
}

export const Pasos = ({ van, pasos = ['Comprado', 'En camino', 'En la tienda'] }) => (
  <div className="pas">{pasos.map((x, i) => <span key={x} className={i < van ? 'si' : ''}>{x}</span>)}</div>
)

export const Hojita = ({ fecha }) => (esFecha(fecha) ? <span className="hojita" aria-hidden="true"><i>{MESES[aDia(fecha).getMonth()].slice(0, 3)}</i><b>{aDia(fecha).getDate()}</b></span> : null)

export const Elegir = ({ on, icono: Icono, titulo, children, ...resto }) => (
  <button type="button" className={`ele ${on ? 'on' : ''}`} aria-pressed={on} {...resto}>
    {Icono && <Icono size={24} strokeWidth={1.8} />}
    <span className="q"><b>{titulo}</b>{children}</span>
    <span className="rad">{on && <Check size={14} strokeWidth={3} />}</span>
  </button>
)

// Ventana: en celular sale de abajo; en computadora queda al centro.
export function Ventana({ titulo, onCerrar, children }) {
  const caja = useRef(null)
  const cerrar = useRef(onCerrar)
  useEffect(() => { cerrar.current = onCerrar })
  useEffect(() => {
    const antes = document.activeElement
    const over = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    caja.current?.focus({ preventScroll: true })
    const tecla = (e) => { if (e.key === 'Escape') cerrar.current() }
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = over; antes?.focus?.({ preventScroll: true }) }
  }, [])
  return (
    <div className="velo" onClick={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="ven" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={caja} style={{ outline: 0 }}>
        <div className="top"><h2>{titulo}</h2><button type="button" className="x" onClick={onCerrar} aria-label="Cerrar"><X size={22} /></button></div>
        {children}
      </div>
    </div>
  )
}
