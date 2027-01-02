'use client'
// Las tres portadas grandes del Mercadito. Se arman con lo que hay en la tienda:
// si se acaba el producto de una, esa portada no sale.
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { fotoDe } from '../../../lib/mercadito/estudio'
import { presentar } from '../../../lib/mercadito/nombres'
import { dinero, Imagen } from './Piezas'

const menor = (l) => Math.min(...l.map((p) => Number(p.precio_venta) || 0))

export function armarPortadas(productos) {
  const de = (marca, re) => productos.filter((p) => { const x = presentar(p.nombre); return x.marca === marca && (!re || re.test(x.nombre)) })
  const oso = de('Owala', /bear hug/i)
  const aromas = [...de('Bath & Body Works', /^body mist/i)]
  const stanley = de('Stanley', /^termo/i)
  const nuevo = productos[0]
  const r = []
  if (oso.length) r.push({ k: 'oso', clase: '', est: ['#1f4437', '#fbf3e6', '#fbf3e6', '#1f4437', 0.2], arriba: 'Edición especial', titulo: ['Owala', 'Bear Hug'], abajo: `24 oz, ${dinero(menor(oso))}`, ver: 'Verlo', fotos: [oso[0]], ir: oso[0].id })
  if (aromas.length >= 3) r.push({ k: 'aromas', clase: 'tri', est: ['#f3cfc8', '#4a1d17', '#4a1d17', '#fff', 0.55], arriba: 'Bath & Body Works', titulo: ['Aromas que', 'se quedan'], abajo: `Body mist, ${dinero(menor(aromas))}`, ver: 'Ver aromas', fotos: aromas.slice(0, 3), buscar: 'body mist' })
  if (stanley.length) { const f = stanley.find((p) => /rojo/i.test(p.nombre)) || stanley[0]; r.push({ k: 'stanley', clase: '', est: ['#a3422a', '#fff4ec', '#fff4ec', '#8f3219', 0.24], arriba: 'Stanley', titulo: ['Frío todo', 'el día'], abajo: `Termos desde ${dinero(menor(stanley))}`, ver: 'Ver termos', fotos: [f], buscar: 'stanley' }) }
  if (!r.length && nuevo) { const x = presentar(nuevo.nombre); r.push({ k: 'nuevo', clase: '', est: ['#1f4437', '#fbf3e6', '#fbf3e6', '#1f4437', 0.2], arriba: 'Recién llegado', titulo: [x.marca || x.nombre], abajo: `${x.marca ? `${x.nombre}, ` : ''}${dinero(nuevo.precio_venta)}`, ver: 'Verlo', fotos: [nuevo], ir: nuevo.id }) }
  return r
}

export function Portada({ p, onClick, primera }) {
  const [f, c, b, bt, l] = p.est
  return (
    <button type="button" className={`lam ${p.clase}`} onClick={onClick} style={{ '--f': f, '--c': c, '--b': b, '--bt': bt, '--l': l }}>
      {p.fotos.map((x) => <Imagen key={x.id} foto={fotoDe(x.id, x.imagen_url)} {...(primera ? { loading: 'eager', fetchPriority: 'high' } : {})} />)}
      <span className="tx"><small>{p.arriba}</small><strong>{p.titulo[0]}{p.titulo[1] && <><br />{p.titulo[1]}</>}</strong><em>{p.abajo}</em><span className="ver">{p.ver}</span></span>
    </button>
  )
}

export default function Portadas({ productos, onBuscar }) {
  const router = useRouter()
  const caja = useRef(null)
  const [en, setEn] = useState(0)
  const l = armarPortadas(productos)
  if (!l.length) return null
  const ancho = () => caja.current.scrollWidth / l.length
  return (
    <>
      <div><div className="por" ref={caja} onScroll={() => setEn(Math.round(caja.current.scrollLeft / ancho()))}>
        {l.map((p, i) => <Portada key={p.k} p={p} primera={i === 0} onClick={() => (p.ir ? router.push(`/mercadito/producto/${p.ir}`) : onBuscar(p.buscar))} />)}
      </div></div>
      {l.length > 1 && <div className="pun">{l.map((p, i) => <button key={p.k} type="button" className={i === en ? 'on' : ''} aria-label={`Portada ${i + 1}`} onClick={() => caja.current.scrollTo({ left: i * ancho(), behavior: 'smooth' })}><i /></button>)}</div>}
    </>
  )
}
