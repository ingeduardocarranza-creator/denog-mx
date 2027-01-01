'use client'
// Piezas chicas que comparten las pantallas y ventanas de Domicilios.
import { useState } from 'react'
import { Package, ShoppingBag, TriangleAlert } from 'lucide-react'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { diaCorto } from '@/app/components/caja/Piezas'
import { agrupar, contar, plural } from '@/lib/domicilios/cuentas'

const BOLSA = { chico: 'chica', mediano: 'mediana', grande: 'grande' }
const bolsa = items => BOLSA[items.find(i => i.tipo_empaque)?.tipo_empaque]

export const Sello = ({ tono = '', children }) => <span className={`dm-se ${tono}`}>{children}</span>
export const Numero = ({ n, fuerte }) => <span className={`dm-num ${fuerte ? 'on' : ''}`}>{n}</span>
export const Linea = ({ nombre, tono = '', children }) => <div className={`dm-li ${tono}`}><span>{nombre}</span><span>{children}</span></div>

export function Caja({ titulo, ancha, encima, onCerrar, children }) {
  return (
    <Ventana titulo={titulo} ancha={ancha} encima={encima} onCerrar={onCerrar}>
      <div className="dm-ven">
        <div className="dm-top"><h2>{titulo}</h2><Cerrar onClick={onCerrar} /></div>
        {children}
      </div>
    </Ventana>
  )
}

// Foto con su cantidad en el cuadrito. Sin foto, o si falla, queda un ícono.
export function Mini({ it, grande }) {
  const [fallo, setFallo] = useState(false)
  const n = it.cantidad || 1
  return (
    <span className={`dm-mi ${grande ? 'gr' : ''} ${it.fragil ? 'fr' : ''}`}>
      {it.foto && !fallo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={it.foto} alt="" loading="lazy" decoding="async" onError={() => setFallo(true)} />
        : <i><Package size={grande ? 30 : 22} aria-hidden /></i>}
      <b className={n > 1 ? 'v' : ''}>{n}</b>
    </span>
  )
}

// Botón con las fotos de lo que lleva; al tocarlo se abre la lista completa.
export function Tira({ items, nombre, onVer }) {
  if (!items.length) return null
  const fragiles = contar(items.filter(i => i.fragil))
  const bolsas = [...new Set(agrupar(items).map(g => bolsa(g.items)).filter(Boolean))]
  return (
    <button type="button" className="dm-lleva" onClick={onVer} aria-label={`Ver lo que lleva ${nombre}`}>
      <span className="dm-fts">
        {items.slice(0, 4).map(i => <Mini key={i.clave} it={i} />)}
        {items.length > 4 && <span className="dm-mi mas">+{items.length - 4}</span>}
      </span>
      <span className="dm-ll">
        <b>{plural(contar(items), 'pieza', 'piezas')}</b>
        {bolsas.map(b => <Sello key={b} tono="az"><ShoppingBag size={15} aria-hidden />Bolsa {b}</Sello>)}
        {fragiles > 0 && <Sello tono="ojo"><TriangleAlert size={15} aria-hidden />{plural(fragiles, 'frágil', 'frágiles')}</Sello>}
      </span>
    </button>
  )
}

// Las piezas por entrega, con foto grande. Tocando la foto se ve completa.
export function Entregas({ items }) {
  const [foto, setFoto] = useState(null)
  return (
    <>
      {agrupar(items).map(g => (
        <div key={g.k} className="dm-ent">
          <div className="dm-ec">
            <b>{g.fecha ? `Entrega del ${diaCorto(g.fecha)}` : g.titulo}</b>
            <Sello>{plural(contar(g.items), 'pieza', 'piezas')}</Sello>
            {bolsa(g.items) && <Sello tono="az"><ShoppingBag size={15} aria-hidden />Bolsa {bolsa(g.items)}</Sello>}
          </div>
          {g.items.map(i => (
            <div key={i.clave} className={`dm-pz ${i.fragil ? 'fr' : ''}`}>
              {i.foto ? <button type="button" aria-label={`Ver la foto de ${i.nombre}`} onClick={() => setFoto(i)}><Mini it={i} grande /></button> : <Mini it={i} grande />}
              <span>{i.nombre}{i.fragil && <em>Frágil, va aparte</em>}{i.empacado === false && <em>Falta empacar</em>}</span>
            </div>
          ))}
        </div>
      ))}
      {foto && (
        <Caja titulo={foto.nombre} encima onCerrar={() => setFoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="dm-foto" src={foto.foto} alt={foto.nombre} />
        </Caja>
      )}
    </>
  )
}
