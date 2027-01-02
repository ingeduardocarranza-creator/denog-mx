'use client'
// Lo que acompaña al turno del colaborador: notas que le dejaron, la meta, sus
// comisiones y los avisos que manda.
import { useCallback, useEffect, useState } from 'react'
import { PackageX, ShoppingBag, StickyNote, TrendingDown } from 'lucide-react'
import MiTurno from '@/app/components/turno/MiTurno'
import { Falla, pedir } from '@/app/components/turno/Piezas'
import { MetaVenta, dinero } from './Piezas'

const TIPOS = [
  ['pidieron', 'Pidieron y no había', ShoppingBag, '¿Qué pidió el cliente? Producto, color y cuántos'],
  ['se_acaba', 'Se está acabando', TrendingDown, '¿Qué producto se acaba y cuántos quedan?'],
  ['danado', 'Llegó dañado', PackageX, '¿Qué producto llegó dañado y qué tiene?'],
  ['relevo', 'Nota para quien sigue', StickyNote, '¿Qué quedó pendiente o qué debe saber quien sigue?'],
]

export default function Colaborador({ datos }) {
  const [relevos, setRelevos] = useState([])
  const [monedero, setMonedero] = useState(null)
  const cargarRelevos = useCallback(async () => { const r = await pedir('/api/jarvis/avisos'); if (r.ok) setRelevos(r.relevos || []) }, [])
  useEffect(() => {
    cargarRelevos() // eslint-disable-line react-hooks/set-state-in-effect
    pedir('/api/jarvis/comisiones').then(r => { if (r.ok) setMonedero(r) })
  }, [cargarRelevos])
  const leer = async id => { await pedir('/api/jarvis/avisos', { accion: 'leer', id }); cargarRelevos() }
  return (
    <MiTurno nombre={(datos.usuario.nombre || '').split(' ')[0]}>
      {relevos.map(r => (
        <section key={r.id} className="pv-vidrio cj-ta"><div className="tn-no"><StickyNote size={22} aria-hidden /><div><small>Nota de {r.autor} para ti</small>{r.texto}</div></div>
          <button type="button" className="pv-claro" onClick={() => leer(r.id)}>Entendido</button></section>
      ))}
      {datos.venta && <MetaVenta venta={datos.venta} />}
      {monedero && <Monedero m={monedero} />}
      <Avisar onEnviar={cargarRelevos} />
    </MiTurno>
  )
}

function Monedero({ m }) {
  const [ver, setVer] = useState(false)
  return (
    <section className="pv-vidrio cj-ta">
      <h2>Mis comisiones</h2>
      <div className="cj-gran cj-m">{dinero(m.saldo)}</div>
      <span className="cj-su">{[m.en_revision > 0 && `${m.en_revision} en revisión.`, `Ya cobraste ${dinero(m.pagado)}.`].filter(Boolean).join(' ')}</span>
      <button type="button" className="pv-claro" aria-expanded={ver} onClick={() => setVer(!ver)}>{ver ? 'Cerrar' : 'Ver mis ventas'}</button>
      {ver && !m.historial.length && <p className="cj-su">Cuando vendas a alguien que tú conseguiste, activa &quot;Es mi cliente&quot; en el punto de venta.</p>}
      {ver && m.historial.length > 0 && <div className="cj-lista">{m.historial.map(h => (
        <div key={h.id} className="cj-re"><span>{h.origen === 'domicilio' ? 'Domicilio' : 'Venta'} de {dinero(h.total_venta)}<small className="cj-su ch-bl">{new Date(h.fecha).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Hermosillo' })}</small></span>
          {h.estado === 'pendiente' ? <span className="cj-sello ojo">En revisión</span> : h.estado === 'rechazada' ? <span className="cj-sello">No aplicó</span> : <span className="cj-sello ok">{dinero(h.monto)}{h.estado === 'pagada' && ', pagada'}</span>}</div>
      ))}</div>}
    </section>
  )
}

function Avisar({ onEnviar }) {
  const [tipo, setTipo] = useState(null)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState('')
  const [error, setError] = useState('')
  const elegido = TIPOS.find(t => t[0] === tipo)
  const enviar = async e => {
    e.preventDefault()
    setEnviando(true); setError('')
    const r = await pedir('/api/jarvis/avisos', { accion: 'crear', tipo, texto })
    setEnviando(false)
    if (!r.ok) return setError(r.mensaje || 'No se pudo enviar')
    setListo(tipo === 'relevo' ? 'Nota guardada para quien sigue' : 'Aviso enviado. Gracias')
    setTipo(null); setTexto('')
    onEnviar()
  }
  return (
    <section className="pv-vidrio cj-ta">
      <h2>Avisar</h2>
      <div className="tn-elige ch-avisa">{TIPOS.map(([v, t, I]) => <button key={v} type="button" aria-pressed={tipo === v} onClick={() => { setTipo(tipo === v ? null : v); setListo('') }}><I size={22} aria-hidden /><span>{t}</span></button>)}</div>
      {elegido && <form className="tn-ancho" onSubmit={enviar}><textarea className="tn-tx" autoFocus rows={3} maxLength={600} aria-label={elegido[1]} placeholder={elegido[3]} value={texto} onChange={e => setTexto(e.target.value)} /><button className="pv-btn" disabled={enviando || texto.trim().length < 3}>{enviando ? 'Enviando…' : 'Enviar'}</button></form>}
      {listo && <div className="cj-bien" role="status">{listo}</div>}
      <Falla>{error}</Falla>
    </section>
  )
}
