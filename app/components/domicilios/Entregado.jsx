'use client'
// Al entregar: la misma gota con sonido del punto de venta, con el cambio a la
// vista, el ticket de WhatsApp y quién sigue. No se cierra sola.
import { useEffect, useRef } from 'react'
import { pesos } from '@/app/components/caja/Piezas'
import { nombreDe } from '@/lib/domicilios/cuentas'
import { sonarCobro } from '@/lib/pos/sonidoCobro'
import { Numero } from './Partes'

const TICKET = { enviando: 'Confirmando que le llegue el ticket…', ok: 'Ticket confirmado por WhatsApp', error: 'El ticket no le llegó por WhatsApp' }

export default function Entregado({ venta, sigue, orden, ticket, onReenviar, onCerrar }) {
  const boton = useRef(null)
  useEffect(() => {
    sonarCobro()
    const t = setTimeout(() => boton.current?.focus({ preventScroll: true }), 1200)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { clearTimeout(t); document.body.style.overflow = antes }
  }, [])
  const { nombre, total, cambio, problema, desde } = venta
  return (
    <div className="pv-velo pv-listo dm-listo" role="dialog" aria-modal="true" aria-label="Entregado" style={desde && { '--x': `${desde.x}px`, '--y': `${desde.y}px` }}>
      <div className="pv-listo-marco">
        <div className="pv-listo-arte" aria-hidden>
          <i className="pv-listo-onda" /><i className="pv-listo-onda dos" />
          <div className="pv-listo-gota"><svg viewBox="0 0 60 60" fill="none" stroke="#8f3219" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"><path pathLength="100" d="M14 32l11 11 22-25" /></svg></div>
          <div className="pv-listo-lema">Entregado</div>
        </div>
        <div className="pv-listo-tarjeta">
          <h2>{nombre}</h2>
          <p>{total > 0 ? `Cobrado: ${pesos(total)}` : 'Nada por cobrar'}</p>
          {cambio > 0 && <div className="pv-listo-cambio"><span>Cambio a entregar</span><b className="tabular-nums">{pesos(cambio)}</b></div>}
          {problema && <p className="ct-error" role="alert">{problema}</p>}
          {ticket && (
            <div className={`pv-listo-ticket ${ticket === 'error' ? 'falla' : ''}`} role="status">
              {TICKET[ticket]}{ticket === 'error' && <button type="button" className="pv-claro" onClick={onReenviar}>Reintentar</button>}
            </div>
          )}
          {sigue && <div className="dm-sig"><Numero n={orden ?? '?'} fuerte /><div><small>Sigue</small><b>{nombreDe(sigue)}</b><span>{sigue.colonia}</span></div></div>}
          <button ref={boton} type="button" className="pv-btn pv-cobrar" onClick={onCerrar}>{sigue ? 'Continuar' : 'Terminar'}</button>
        </div>
      </div>
    </div>
  )
}
