'use client'
import { useState } from 'react'
import { Check, CircleCheck, MessageCircle, Search, TriangleAlert } from 'lucide-react'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { contenido, corta, grupo, ordenar, plural, recado, seEntrego } from '@/lib/bodega/lista'
import { paraWaMe } from '@/lib/whatsapp/telefono'
import { Renglon, Tienda, buscarEn } from './Partes'

export function Caja({ titulo, onCerrar, encima, ancha, children }) {
  return <Ventana titulo={titulo} encima={encima} ancha={ancha} onCerrar={onCerrar}><div className="dm-ven"><div className="dm-top"><h2>{titulo}</h2><Cerrar onClick={onCerrar} /></div>{children}</div></Ventana>
}
const Mini = ({ x }) => <div className="ng-mini"><Tienda x={x} /><div className="dm-q"><b>{x.tienda}</b><span className="ng-su">{contenido(x)}</span></div></div>

export function Recibir({ x, ocupado, onGuardar, onCerrar }) {
  const [mal, setMal] = useState(false)
  const [nota, setNota] = useState('')
  return (
    <Caja titulo="¿Cómo llegó?" encima onCerrar={onCerrar}>
      <Mini x={x} />
      <div className="ng-ops">
        <button type="button" aria-pressed={!mal} onClick={() => setMal(false)}><CircleCheck size={24} aria-hidden />Llegó bien</button>
        <button type="button" aria-pressed={mal} onClick={() => setMal(true)}><TriangleAlert size={24} aria-hidden />Dañado</button>
      </div>
      {mal && <label className="ct-ec">¿Qué le pasó?<input autoFocus maxLength={200} value={nota} onChange={e => setNota(e.target.value)} placeholder="Caja aplastada, mojada, abierta" /></label>}
      <button type="button" className="pv-btn dm-g ve" disabled={ocupado} onClick={() => onGuardar(mal ? nota.trim() || 'Sin detalle.' : '')}><Check size={21} aria-hidden />{ocupado ? 'Guardando…' : 'Guardar en bodega'}</button>
      <p className="cj-su">Queda anotado que se marcó a mano, no con el escáner.</p>
    </Caja>
  )
}

export function Viejos({ lista, ocupado, onGuardar, onCerrar }) {
  const uno = lista.length === 1
  return (
    <Caja titulo={uno ? '¿Ya llegó este?' : `¿Ya llegaron estos ${lista.length}?`} encima onCerrar={onCerrar}>
      <p>La tienda avisó la entrega hace más de una semana. {uno ? 'Se marca como recibido.' : 'Se marcan juntos como recibidos.'}</p>
      <div className="ng-rol">{lista.map(x => <div key={x.id} className="ng-re"><Mini x={x} /><span className="cj-su">{corta(seEntrego(x))}</span></div>)}</div>
      <button type="button" className="pv-btn dm-g ve" disabled={ocupado} onClick={onGuardar}><Check size={21} aria-hidden />{ocupado ? 'Guardando…' : uno ? 'Sí, ya llegó' : 'Sí, ya llegaron todos'}</button>
      <button type="button" className="pv-claro dm-g" onClick={onCerrar}>{uno ? 'Todavía no' : 'Revisarlos uno por uno'}</button>
    </Caja>
  )
}

export function Preguntar({ x, hoy, bodega, onCerrar }) {
  const nombre = String(bodega?.nombre || '').trim().split(/\s+/)[0].toLowerCase().replace(/^./, c => c.toUpperCase())
  const texto = recado(x, hoy, nombre), tel = bodega?.telefono ? paraWaMe(bodega.telefono) : ''
  return (
    <Caja titulo={nombre ? `Preguntarle a ${nombre}` : 'Preguntar a la bodega'} encima onCerrar={onCerrar}>
      <p className="ng-msj">{texto}</p>
      <a className="pv-btn dm-g ve" href={`https://wa.me/${tel || ''}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" onClick={onCerrar}><MessageCircle size={21} aria-hidden />Abrir WhatsApp</a>
      {!tel && <p className="cj-su">La bodega no tiene teléfono guardado. Elige el chat en WhatsApp.</p>}
    </Caja>
  )
}

export function Ligar({ x, lista, hoy, ocupado, onElegir, onCerrar }) {
  const [q, setQ] = useState('')
  const sirve = lista.filter(y => !y.recibido && grupo(y) !== 'fuera')
  const ver = ordenar(q.trim() ? buscarEn(sirve, q) : sirve).sort((a, b) => (b.tienda === x.tienda) - (a.tienda === x.tienda))
  return (
    <Caja titulo="¿De qué pedido es?" encima onCerrar={onCerrar}>
      <Mini x={x} />
      <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Tienda, pedido o artículo" aria-label="Buscar pedido" /></label>
      <p className="cj-su">{plural(ver.length, 'pedido sin llegar', 'pedidos sin llegar')}</p>
      <fieldset className="ng-rol" disabled={ocupado}>{ver.map(y => <Renglon key={y.id} x={y} hoy={hoy} onElegir={onElegir} />)}</fieldset>
    </Caja>
  )
}
