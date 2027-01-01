'use client'
import { useState } from 'react'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { CAMBIO, MOTIVOS_RETIRO } from '@/lib/caja/motivos'
import { pesos } from './Piezas'

export function Chips({ opciones, valor, onElegir }) {
  return <div className="cj-chips">{opciones.map(m => <button key={m} type="button" className="ct-cat" aria-pressed={valor === m} onClick={() => onElegir(m)}>{m}</button>)}</div>
}

export default function SacarDinero({ inicial, saldo, enCaja, onCerrar, onSacar }) {
  const [monto, setMonto] = useState(inicial ? String(inicial) : '')
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const n = Number(monto) || 0
  const queda = saldo - n
  const listo = n > 0 && motivo.trim()
  const enviar = async e => {
    e.preventDefault()
    if (!listo || enviando) return
    setEnviando(true)
    await onSacar(n, motivo.trim())
    setEnviando(false)
  }
  return (
    <Ventana titulo="Sacar dinero de la caja" onCerrar={onCerrar}>
      <form className="ct-ficha" onSubmit={enviar}>
        <div className="cj-pie"><h2 className="ct-h2">Sacar dinero de la caja</h2><Cerrar onClick={onCerrar} /></div>
        <label className="cj-din">$<input type="number" inputMode="decimal" min="0" step="any" autoFocus placeholder="0" aria-label="Cuánto sale" value={monto} onChange={e => setMonto(e.target.value)} /></label>
        <h3 className="cj-h3">¿Para qué?</h3>
        <Chips opciones={MOTIVOS_RETIRO} valor={motivo} onElegir={setMotivo} />
        <input className="cj-tx" aria-label="Motivo" placeholder="O escribe el motivo" value={motivo} onChange={e => setMotivo(e.target.value)} />
        {n > 0 && (
          <div className={`pv-cambio ${queda < 0 ? 'falta' : queda < CAMBIO ? 'sobra' : 'listo'}`}>
            <span style={{ fontWeight: 700 }}>{queda < 0 ? 'Es más de lo que debe haber' : queda < CAMBIO ? 'Queda poco cambio' : 'Quedan en caja'}</span>
            <b className="tabular-nums" style={{ fontSize: 26, fontWeight: 800 }}>{pesos(queda)}</b>
          </div>
        )}
        <button type="submit" className="pv-btn pv-cobrar" disabled={!listo || enviando}>{enviando ? 'Registrando…' : !n ? 'Escribe cuánto sale' : !motivo.trim() ? 'Falta el motivo' : `Sacar ${pesos(n)}`}</button>
        <p className="cj-su" style={{ textAlign: 'center' }}>{enCaja ? `Se descuenta al instante. A ${enCaja} le sale en el punto de venta para que lo autorice.` : 'Se descuenta al instante y queda confirmado.'}</p>
      </form>
    </Ventana>
  )
}
