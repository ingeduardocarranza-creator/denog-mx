'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Clock, ExternalLink, Send, TriangleAlert } from 'lucide-react'
import { Caja } from '@/app/components/domicilios/Partes'
import { METODOS } from '@/lib/enviosForaneos/cuentas'
import { pesos } from './Partes'

const Video = () => <video src="/assets/envio-en-camino.mp4" autoPlay loop muted playsInline aria-label="Chapo lleva el pedido en su camioneta" />

// Antes de mandar: el mensaje tal como le llega.
export function Confirmar({ e, falta, ocupado, onCerrar, onSi }) {
  return (
    <Caja titulo={`Así le llega a ${e.nombre.split(' ')[0]}`} onCerrar={onCerrar}>
      <div className="ec-hoja ef-wa"><div className="ec-glo"><Video /><p>{`Hola ${e.nombre}, tu pedido ya se encuentra enviado 📦\nPaquetería: `}<b>{e.paqueteria}</b>{'\nNúmero de guía: '}<b>{e.guia}</b></p><span><ExternalLink size={18} aria-hidden />Rastrear mi envío</span></div></div>
      {!e.telefono && <div className="ec-avi ro"><TriangleAlert size={20} aria-hidden /><span>No tiene teléfono guardado: el aviso no va a salir.</span></div>}
      {falta > 0 && <div className="ec-avi am"><Clock size={20} aria-hidden /><span>Le faltan {pesos(falta)} por pagar. Puedes mandarlo y cobrarle después.</span></div>}
      <button type="button" className="pv-btn dm-g ve" disabled={ocupado} onClick={onSi}><Send size={21} aria-hidden />{ocupado ? 'Mandando…' : 'Aprobar y avisarle'}</button>
    </Caja>
  )
}

export function Listo({ r, onCerrar }) {
  return (
    <Caja titulo={`¡El paquete de ${r.nombre.split(' ')[0]} va en camino!`} onCerrar={onCerrar}>
      <div className="ef-listo"><Video /></div>
      <p>{r.aviso?.ok ? 'Ya se le avisó por WhatsApp. ' : ''}{r.piezas ? 'Sus piezas ya salieron de la tienda. ' : ''}{r.pendiente > 0 ? `Del envío le faltan ${pesos(r.pendiente)}.` : 'El envío quedó pagado.'}</p>
      {!r.aviso?.ok && <div className="ec-avi ro"><TriangleAlert size={20} aria-hidden /><span>El aviso de WhatsApp no salió. Mándalo otra vez desde Enviados.</span></div>}
      {r.avisoDinero && <div className="ec-avi am"><TriangleAlert size={20} aria-hidden /><span>{r.avisoDinero}</span></div>}
      <button type="button" className="pv-btn dm-g" onClick={onCerrar}>Listo</button>
    </Caja>
  )
}

export function Pago({ e, ocupado, onCerrar, onGuardar }) {
  const [monto, setMonto] = useState(String(e.falta))
  const [metodo, setMetodo] = useState('')
  const [comprobantes, setComprobantes] = useState(0)
  useEffect(() => {
    let vivo = true
    fetch(`/api/envios-foraneos/pago?cliente_id=${e.cliente_id}`).then(r => r.json()).then(d => { if (vivo && d.ok) setComprobantes(d.comprobantes) }).catch(() => {})
    return () => { vivo = false }
  }, [e.cliente_id])
  const n = Number(monto), mal = n > e.falta + 0.005
  return (
    <Caja titulo="Registrar su pago" onCerrar={onCerrar}>
      <p className="cj-su">{e.nombre}, envío de {pesos(e.costo)}</p>
      {comprobantes > 0 && <div className="ec-avi am"><Clock size={20} aria-hidden /><span>{comprobantes === 1 ? 'Mandó un comprobante que no se ha aplicado' : `Mandó ${comprobantes} comprobantes que no se han aplicado`}. Si es de este envío, aplícalo en <Link href="/admin/anticipos">Anticipos</Link> y aquí saldrá pagado solo.</span></div>}
      <div><label className="ef-lb" htmlFor="ef-monto">Cuánto pagó</label><input id="ef-monto" className="dm-tx gr" type="number" inputMode="decimal" min="0" step="0.01" value={monto} onChange={x => setMonto(x.target.value)} /></div>
      {mal && <p className="dm-msg mal">De este envío solo faltan {pesos(e.falta)}.</p>}
      <div className="dm-chips">{METODOS.map(m => <button key={m} type="button" className="dm-chip" aria-pressed={metodo === m} onClick={() => setMetodo(m)}>{m}</button>)}</div>
      <button type="button" className="pv-btn dm-g ve" disabled={ocupado || !(n > 0) || mal || !metodo} onClick={() => onGuardar(n, metodo)}>{metodo ? 'Guardar pago' : 'Elige cómo pagó'}</button>
    </Caja>
  )
}
