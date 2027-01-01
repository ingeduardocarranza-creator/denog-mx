'use client'
// Le avisa a quien está en la caja que le retiraron dinero y le pide
// autorizarlo. Lo usan los dos puntos de venta y /pos/caja.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import './caja.css'
import { useEffect, useRef, useState } from 'react'
import { HandCoins } from 'lucide-react'
import { Ventana } from '@/app/components/catalogo/Piezas'
import { diaCorto, hora, nombreCorto, pesos } from './Piezas'
import { hoyLocal } from '@/app/components/pedidos/Piezas'

const CADA = 10000

// `ocupado`: hay un cobro a medias; la ventana espera a que termine.
export default function AvisoRetiro({ ocupado = false, onAutorizado }) {
  const [lista, setLista] = useState([])
  const [despues, setDespues] = useState([]) // los que dejó para después
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const hechos = useRef(new Set())

  useEffect(() => {
    let vivo = true
    const ver = async () => {
      if (document.hidden) return
      try {
        const d = await (await fetch('/api/retiros/por-autorizar')).json()
        if (vivo && d.ok) setLista(d.retiros.filter(r => !hechos.current.has(r.id)))
      } catch { /* sin conexión: se intenta en la siguiente vuelta */ }
    }
    ver()
    const reloj = setInterval(ver, CADA)
    document.addEventListener('visibilitychange', ver)
    return () => { vivo = false; clearInterval(reloj); document.removeEventListener('visibilitychange', ver) }
  }, [])

  const autorizar = async r => {
    setGuardando(true)
    setError('')
    const d = await fetch('/api/retiros/confirmar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id }) })
      .then(x => x.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta de nuevo.' }))
    setGuardando(false)
    if (!d.ok) { setError(d.mensaje || 'No se pudo autorizar'); return }
    hechos.current.add(r.id)
    setLista(l => l.filter(x => x.id !== r.id))
    onAutorizado?.()
  }

  const r = lista[0]
  if (!r) return null
  const cuando = `${r.creado_en.slice(0, 10) === hoyLocal() ? '' : `${diaCorto(r.creado_en)}, `}${hora(r.creado_en)}`
  const nueva = lista.find(x => !despues.includes(x.id))
  const luego = () => { setDespues(l => [...l, nueva.id]); setError('') }
  if (nueva && !ocupado) {
    return (
      <Ventana titulo="Retiraron dinero de tu caja" onCerrar={luego}>
        <div className="ct-ficha cj-aviso">
          <span className="cj-pi" style={{ '--c': '#98391f' }}><HandCoins size={26} aria-hidden /></span>
          <h2 className="ct-h2">{nombreCorto(nueva.saco)} retiró dinero de tu caja</h2>
          <div className="cj-gran cj-m tabular-nums">{pesos(nueva.monto)}</div>
          <p className="cj-su">{nueva.motivo || 'Sin motivo'}, {hora(nueva.creado_en)}. Ya está descontado de lo que debe haber en tu caja.</p>
          {error && <div role="alert" className="pv-cambio falta" style={{ fontWeight: 700 }}>{error}</div>}
          <button type="button" className="pv-btn pv-cobrar" disabled={guardando} onClick={() => autorizar(nueva)}>{guardando ? 'Guardando…' : 'Sí, lo autorizo'}</button>
          <button type="button" className="pv-claro" disabled={guardando} onClick={luego}>Ver después</button>
          <p className="cj-su">Si el monto no es correcto, acláralo antes de autorizar.</p>
        </div>
      </Ventana>
    )
  }
  return (
    <div className="pv-vidrio cj-franja" role="status">
      <span><b>Falta que autorices un retiro de {pesos(r.monto)}</b><span className="cj-su">{nombreCorto(r.saco)}, {cuando}{lista.length > 1 ? `. Hay ${lista.length} pendientes` : ''}{error ? `. ${error}` : ''}</span></span>
      <button type="button" className="pv-btn" disabled={guardando} onClick={() => autorizar(r)}>{guardando ? 'Guardando…' : 'Autorizar'}</button>
    </div>
  )
}
