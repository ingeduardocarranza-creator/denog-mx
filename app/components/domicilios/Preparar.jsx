'use client'
// Preparar: para quien empaca. Cada domicilio con sus piezas por entrega, su
// bolsa y lo frágil primero. Sin precios (decisión de Lalo).
import { Check } from 'lucide-react'
import { nombreDe } from '@/lib/domicilios/cuentas'
import { Entregas, Numero, Sello } from './Partes'

function Tarjeta({ d, v, onMarcar }) {
  const listo = !!v.prep[d.id].preparado
  const items = v.prep[d.id].items
  return (
    <article className="pv-vidrio dm-fi">
      <div className="dm-ar">
        <Numero n={v.paradas[d.id]?.orden ?? '?'} />
        <div className="dm-q"><h2>{nombreDe(d)}</h2><span className="cj-su">{d.horario ? `Sale en el horario de ${d.horario}` : 'Sin horario'}</span></div>
        {listo && <Sello tono="ok"><Check size={15} aria-hidden />Preparado</Sello>}
      </div>
      {items.length ? <Entregas items={items} /> : <p className="cj-su">Este domicilio no tiene piezas por preparar.</p>}
      <button type="button" className={`${listo ? 'pv-claro' : 'pv-btn'} dm-g`} onClick={() => onMarcar(d.id, !listo)}>{listo ? 'Deshacer' : <><Check size={22} aria-hidden />Ya está preparado</>}</button>
    </article>
  )
}

export default function Preparar({ v, onMarcar }) {
  const con = v.activos.filter(d => v.prep[d.id])
  const faltan = con.filter(d => !v.prep[d.id].preparado)
  const listos = con.filter(d => v.prep[d.id].preparado)
  return (
    <div className="pv-entra cj-col">
      <h2 className="dm-sec">{faltan.length ? `Por preparar, ${faltan.length}` : listos.length ? 'Todo está preparado' : 'No hay nada por preparar este día'}</h2>
      {faltan.length > 0 && <div className="dm-tarj">{faltan.map(d => <Tarjeta key={d.id} d={d} v={v} onMarcar={onMarcar} />)}</div>}
      {listos.length > 0 && <><h2 className="dm-sec">Ya preparados, {listos.length}</h2><div className="dm-tarj">{listos.map(d => <Tarjeta key={d.id} d={d} v={v} onMarcar={onMarcar} />)}</div></>}
    </div>
  )
}
