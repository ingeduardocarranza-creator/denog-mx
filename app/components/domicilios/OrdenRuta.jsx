'use client'
// Orden de la ruta: acomodar desde donde estoy, arrastrar una parada o usar las
// flechas. Cada cambio se guarda al momento.
import { useRef, useState } from 'react'
import { ChevronDown, ChevronUp, GripVertical, LocateFixed } from 'lucide-react'
import { nombreDe } from '@/lib/domicilios/cuentas'
import { Caja, Numero } from './Partes'

export default function OrdenRuta({ paradas, manual, guardando, onOrden, onCerca, onCerrar }) {
  const [jala, setJala] = useState(null) // { desde, sobre, y, dy, alto }
  const lista = useRef(null)
  const mover = (desde, sobre) => {
    if (sobre < 0 || sobre >= paradas.length || sobre === desde) return
    const ids = paradas.map(d => d.id)
    ids.splice(sobre, 0, ...ids.splice(desde, 1))
    onOrden(ids, false)
  }
  // El dedo lo sigue la lista, no el renglón: así no se suelta al moverse.
  const agarrar = (i, e) => {
    if (guardando) return
    e.preventDefault()
    lista.current.setPointerCapture?.(e.pointerId)
    setJala({ desde: i, sobre: i, y: e.clientY, dy: 0, alto: e.currentTarget.closest('.dm-or').offsetHeight })
  }
  const arrastrar = e => {
    if (!jala) return
    const dy = e.clientY - jala.y
    setJala({ ...jala, dy, sobre: Math.min(paradas.length - 1, Math.max(0, jala.desde + Math.round(dy / jala.alto))) })
  }
  const soltar = () => { if (!jala) return; setJala(null); mover(jala.desde, jala.sobre) }
  const corre = i => {
    if (!jala) return undefined
    if (i === jala.desde) return { transform: `translateY(${jala.dy}px)`, zIndex: 2, position: 'relative' }
    const paso = i > jala.desde && i <= jala.sobre ? -1 : i < jala.desde && i >= jala.sobre ? 1 : 0
    return { transform: `translateY(${paso * jala.alto}px)`, transition: 'transform .18s' }
  }
  return (
    <Caja titulo="Orden de la ruta" onCerrar={onCerrar}>
      <button type="button" className="pv-btn dm-g" disabled={guardando} onClick={onCerca}><LocateFixed size={22} aria-hidden />{guardando ? 'Acomodando…' : 'Acomodar desde donde estoy'}</button>
      <p className="cj-su">Pone primero lo más cercano, sin fijarse en el horario. También puedes arrastrar una parada o usar las flechas.</p>
      <div ref={lista} onPointerMove={arrastrar} onPointerUp={soltar} onPointerCancel={() => setJala(null)}>
        {paradas.map((d, i) => (
          <div key={d.id} className={`dm-or ${jala?.desde === i ? 'va' : ''}`} style={corre(i)}>
            <span className="dm-aga" aria-hidden onPointerDown={e => agarrar(i, e)}><GripVertical size={24} /></span>
            <Numero n={i + 1} />
            <span className="dm-q"><b>{nombreDe(d)}</b><span className="cj-su">{d.colonia}</span></span>
            <button type="button" disabled={guardando || i === 0} aria-label={`Subir a ${nombreDe(d)}`} onClick={() => mover(i, i - 1)}><ChevronUp aria-hidden /></button>
            <button type="button" disabled={guardando || i === paradas.length - 1} aria-label={`Bajar a ${nombreDe(d)}`} onClick={() => mover(i, i + 1)}><ChevronDown aria-hidden /></button>
          </div>
        ))}
      </div>
      {manual && <button type="button" className="ct-liga" disabled={guardando} onClick={() => onOrden(paradas.map(d => d.id), true)}>Volver al orden automático</button>}
    </Caja>
  )
}
