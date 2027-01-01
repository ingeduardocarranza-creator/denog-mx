'use client'
import { useState } from 'react'
import { CalendarDays, Send } from 'lucide-react'
import { Interruptor } from '@/app/components/catalogo/Piezas'
import { Caja } from '@/app/components/domicilios/Partes'
import { fecha } from '@/app/components/pedidos/Piezas'
import { sugerirFechaLimite } from '@/lib/entregas/fechaLimite'
import { fmt } from '@/lib/estadosCuenta/dibujar'
import { coincide, plural } from '@/lib/estadosCuenta/lista'
import { diaLargo } from './Partes'

const masDias = (f, n) => { const d = new Date(`${String(f).slice(0, 10)}T12:00:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') }

// Se guarda al elegirla: antes, si no se tocaba "Guardar fecha", el mensaje
// salía con la anterior.
export function FechaLimite({ entrega, enviados, ocupado, onGuardar, onCerrar }) {
  const base = entrega.fecha_entrega
  const opciones = [[sugerirFechaLimite(base), '7 días, sin domingos'], [masDias(base, 7), 'Una semana exacta'], [masDias(base, 14), 'Dos semanas']]
    // El domingo no se abre: no se propone.
    .filter(([f], i, l) => f && new Date(`${f}T12:00:00`).getDay() !== 0 && l.findIndex(o => o[0] === f) === i)
  const [otra, setOtra] = useState(entrega.fecha_limite || '')
  return (
    <Caja titulo="¿Hasta cuándo recogen?" onCerrar={onCerrar}>
      <p className="cj-su">Sale en la imagen y en el mensaje de todos los de esta entrega.</p>
      <div className="dm-ops">
        {opciones.map(([f, t]) => <button key={f} type="button" className="dm-op" aria-pressed={entrega.fecha_limite === f} disabled={ocupado} onClick={() => onGuardar(f)}><b>{diaLargo(f)}</b>{t}</button>)}
      </div>
      <form className="dm-pin" style={{ alignItems: 'end' }} onSubmit={e => { e.preventDefault(); onGuardar(otra) }}>
        <label className="dm-campo" style={{ flex: '1 1 180px' }}>Otra fecha<input className="dm-tx" type="date" min={base} value={otra} onChange={e => setOtra(e.target.value)} /></label>
        <button className="pv-btn" disabled={ocupado || !otra || otra === entrega.fecha_limite}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </form>
      {enviados > 0 && <p className="dm-msg ojo">{plural(enviados, 'cliente ya lo recibió', 'clientes ya lo recibieron')} con la fecha anterior.</p>}
    </Caja>
  )
}

const suma = l => l.reduce((s, x) => s + x.saldo, 0)
export function EnviarTodos({ lista, entrega, onLimite, onArrancar, onCerrar }) {
  const [pagados, setPagados] = useState(true)
  const faltan = lista.filter(x => x.falta), deben = faltan.filter(x => x.saldo > 0), otros = faltan.filter(x => !(x.saldo > 0))
  const van = pagados ? faltan : deben
  const ya = lista.filter(x => x.enviado).length, sinTel = lista.filter(x => !x.conTel && !x.recogioEsta).length
  const plantilla = otros.filter(x => !x.libre).length
  return (
    <Caja titulo={`Enviar a ${plural(van.length, 'cliente', 'clientes')}`} onCerrar={onCerrar}>
      <div className="ec-res">
        <div>Deben<b>{deben.length}</b>{fmt(suma(deben))}</div>
        <div>No deben<b>{otros.length}</b>solo recogen</div>
        <div>Recogen hasta<b>{entrega.fecha_limite ? fecha(entrega.fecha_limite).slice(0, -5) : 'Falta'}</b>{entrega.fecha_limite ? diaLargo(entrega.fecha_limite).split(' ')[0] : 'pon la fecha'}</div>
      </div>
      {!entrega.fecha_limite && <div className="ec-avi am"><CalendarDays size={20} aria-hidden /><span>Sin fecha, el mensaje dice «por confirmar»</span><button type="button" className="pv-claro" onClick={onLimite}>Ponerla</button></div>}
      {otros.length > 0 && <Interruptor puesto={pagados} onCambiar={setPagados} titulo="También a los que no deben" detalle={plantilla ? `A ${plantilla} ${plantilla === 1 ? 'le' : 'les'} llega «liquidar este saldo» con $0, porque WhatsApp solo permite ese texto cuando no nos han escrito en 24 horas.` : 'Les llega que su pedido ya está pagado.'} />}
      <p className="cj-su">Van uno por uno. Deja esta página abierta hasta que termine.{ya > 0 && ` ${plural(ya, 'ya lo recibió', 'ya lo recibieron')} y no se les repite.`}{sinTel > 0 && ` ${plural(sinTel, 'no tiene', 'no tienen')} teléfono.`}</p>
      <button type="button" className="pv-btn dm-g ve" disabled={!van.length} onClick={() => onArrancar(van.map(x => x.id))}><Send size={21} aria-hidden />Enviar ahora</button>
    </Caja>
  )
}

export function Telefono({ cliente, ocupado, onGuardar, onCerrar }) {
  const [tel, setTel] = useState(cliente.telefono || '')
  const n = tel.replace(/\D/g, '')
  return (
    <Caja encima titulo={`Teléfono de ${cliente.nombre}`} onCerrar={onCerrar}>
      <form className="dm-grupo" onSubmit={e => { e.preventDefault(); if (n.length === 10) onGuardar(n) }}>
        <label className="dm-campo">Diez dígitos<input className="dm-tx gr" autoFocus type="tel" inputMode="numeric" value={tel} placeholder="662 000 0000" onChange={e => setTel(e.target.value)} /></label>
        <button className="pv-btn dm-g" disabled={ocupado || n.length !== 10}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </Caja>
  )
}

export function BuscarCliente({ clientes, ocupado, onElegir, onCerrar }) {
  const [q, setQ] = useState('')
  const hay = q.trim().length > 1 ? clientes.filter(c => coincide(q, c.nombre, c.telefono)) : []
  return (
    <Caja titulo="Buscar cliente" onCerrar={onCerrar}>
      <input className="dm-tx" type="search" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o teléfono" aria-label="Nombre o teléfono" />
      {q.trim().length < 2 ? <p className="cj-su">Busca en todas las entregas. No importan los acentos.</p> : (
        <div className={ocupado ? 'dm-espera' : ''}>
          {hay.slice(0, 12).map(c => <button key={c.id} type="button" className="ec-cl" onClick={() => onElegir(c)}><span className="dm-q"><b>{c.nombre}</b><span className="ec-no">{c.telefono || 'Sin teléfono'}</span></span></button>)}
          {!hay.length && <p className="ct-nada">Nadie con ese nombre o teléfono.</p>}
          {hay.length > 12 && <p className="cj-su">Hay {hay.length - 12} más. Escribe otro poco.</p>}
        </div>
      )}
    </Caja>
  )
}
