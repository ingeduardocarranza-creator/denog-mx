'use client'
// Ventana para cobrar en la puerta. Solo arma con qué se paga: el registro del
// pago vive en admin/domicilios/page.js (registrarPago).
import { useState } from 'react'
import { Banknote, CircleCheck, Clock, CreditCard, Landmark } from 'lucide-react'
import TransferenciasPorAplicar from '@/app/components/cobro/TransferenciasPorAplicar'
import { diaCorto, pesos } from '@/app/components/caja/Piezas'
import { anticiposDe, contar, esperaPago, nombreDe, plural, totalAPagar } from '@/lib/domicilios/cuentas'
import { Caja, Linea, Mini } from './Partes'

const METODOS = [['Efectivo', Banknote, '#0b6e4f'], ['Transferencia', Landmark, '#3b5f8c'], ['Terminal', CreditCard, '#7a4a8c']]

const Metodos = ({ lista = METODOS, valor, onElegir }) => (
  <div className="dm-mets">
    {lista.map(([m, Icono, c]) => <button key={m} type="button" className="pv-metodo" style={{ '--c': c }} aria-pressed={valor === m} onClick={() => onElegir(m)}><Icono size={24} aria-hidden />{m}</button>)}
  </div>
)

export default function CobrarEntregar({ d, piezas, ocupado, onAplicado, onConfirmar, onDejar, onCerrar }) {
  const [metodo1, setMetodo1] = useState(esperaPago(d) ? 'Transferencia' : 'Efectivo')
  const [metodo2, setMetodo2] = useState('Transferencia')
  const [dos, setDos] = useState(false)
  const [monto, setMonto] = useState('')
  const [recibido, setRecibido] = useState('')

  const total = totalAPagar(d)
  const monto1 = parseFloat(monto) || (dos ? 0 : total)
  const resto = Math.max(0, total - monto1)
  const enEfectivo = dos ? monto1 : total
  const cambio = (parseFloat(recibido) || 0) - enEfectivo
  // No se cierra con dinero pendiente. Vacío es pago exacto, y la transferencia
  // no se detiene aquí: puede tardar y se confirma después.
  const corto = total > 0 && metodo1 === 'Efectivo' && recibido !== '' && Math.round(cambio * 100) < 0
  const falta = dos && (monto1 <= 0 || monto1 > total)
  const envio = d.costo_envio || 0
  const anticipos = d.es_externo ? (d.pago_anticipado_ext || 0) : anticiposDe(d)
  const elegir = m => { setMetodo1(m); setRecibido('') }

  return (
    <Caja titulo={total ? 'Cobrar y entregar' : 'Entregar'} onCerrar={() => !ocupado && onCerrar()}>
      <div className="dm-cq">
        <div><b>{nombreDe(d)}</b><span className="cj-su">{plural(contar(piezas), 'pieza', 'piezas')}</span></div>
        <div className="cj-gran cj-m">{total ? pesos(total) : 'Pagado'}</div>
      </div>
      {piezas.length > 0 && <div className="dm-fts">{piezas.map(i => <Mini key={i.clave} it={i} />)}</div>}
      <div className="dm-cta">
        <Linea nombre="Artículos">{pesos(Math.max(0, (d.total || 0) - envio))}</Linea>
        {envio > 0 && <Linea nombre="Envío">{pesos(envio)}</Linea>}
        {anticipos > 0 && <Linea nombre="Anticipos" tono="ok">−{pesos(anticipos)}</Linea>}
      </div>

      {/* Transferencias que ya mandó y no se han aplicado. Solo el dueño las ve
          (lo decide el servidor). Al aplicar una, el total de arriba baja solo. */}
      {!d.es_externo && d.cliente_id && total > 0 && (
        <TransferenciasPorAplicar clienteId={d.cliente_id} nombreCliente={nombreDe(d)}
          entregas={(d.entrega_ids || []).map(id => {
            const prods = (d.productos_detalle || []).filter(p => p.entrega_id === id)
            const fecha = prods.find(p => p.entregas?.fecha_entrega)?.entregas?.fecha_entrega
            const subtotal = prods.reduce((s, p) => s + Number(p.precio_venta || 0), 0)
            return { id, etiqueta: fecha ? `del ${diaCorto(fecha)}` : '', pendiente: Math.max(0, subtotal - Number((d.pagado_por_entrega || {})[id] || 0)) }
          })}
          onAplicado={() => { setMonto(''); setRecibido(''); onAplicado() }} />
      )}

      {total > 0 && (
        <>
          <h3>{dos ? 'Primer pago' : '¿Con qué paga?'}</h3>
          <Metodos valor={metodo1} onElegir={elegir} />
          {dos && <input className="dm-tx" type="number" inputMode="decimal" value={monto} aria-label="Monto del primer pago" placeholder="Cuánto del primer pago" onChange={e => setMonto(e.target.value)} />}
          {metodo1 === 'Efectivo' && (
            <>
              <div className="dm-bil">
                {[['Exacto', enEfectivo], ['$200', 200], ['$500', 500], ['$1,000', 1000]].map(([t, n]) => <button key={t} type="button" className="ct-cat" disabled={!n} aria-pressed={recibido !== '' && Number(recibido) === n} onClick={() => setRecibido(String(n))}>{t}</button>)}
              </div>
              <input className="dm-tx gr" type="number" inputMode="decimal" value={recibido} aria-label="Con cuánto pagó" placeholder="Con cuánto pagó" onChange={e => setRecibido(e.target.value)} />
            </>
          )}
          {dos && <><h3>El resto, {pesos(resto)}</h3><Metodos lista={METODOS.slice(1)} valor={metodo2} onElegir={setMetodo2} /></>}
          <button type="button" className="ct-liga" onClick={() => { setDos(!dos); setMonto(''); setRecibido('') }}>{dos ? 'Cobrar con un solo método' : 'Dividir en dos métodos'}</button>
        </>
      )}

      {/* El cambio va junto al botón, para que nunca quede tapado. */}
      <div className="pv-pie">
        {total > 0 && metodo1 === 'Efectivo' && Number(recibido) > 0 && (
          <div className={`pv-cambio ${cambio < 0 ? 'falta' : 'listo'}`}><span>{cambio < 0 ? 'Falta' : cambio ? 'Dale de cambio' : 'Pago exacto'}</span>{cambio !== 0 && <b>{pesos(Math.abs(cambio))}</b>}</div>
        )}
        <button type="button" className="pv-btn dm-g ve" disabled={falta || corto || ocupado}
          onClick={e => onConfirmar({ metodo1, monto1: dos ? monto1 : total, metodo2: dos ? metodo2 : null, monto2: dos ? resto : 0, recibido }, e.currentTarget)}>
          <CircleCheck size={24} aria-hidden />{ocupado ? 'Guardando…' : total ? 'Confirmar cobro' : 'Confirmar entrega'}
        </button>
        {falta && <p className="cj-su dm-cen" role="status">{monto1 > total ? 'El primer pago no puede ser mayor al total' : 'Escribe cuánto es el primer pago'}</p>}
        {corto && !falta && <p className="cj-su dm-cen" role="status">{dos ? 'El efectivo no alcanza para el primer pago' : 'Si el resto es con otro método, toca Dividir en dos métodos'}</p>}
        {total > 0 && metodo1 === 'Transferencia' && onDejar && <button type="button" className="pv-claro dm-g dm-dejar" disabled={ocupado} onClick={onDejar}><Clock size={22} aria-hidden />Todavía no llega, dejarlo pendiente</button>}
      </div>
    </Caja>
  )
}
