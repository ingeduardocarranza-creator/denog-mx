'use client'

import './chapo.css'
import { useState } from 'react'
import { Camera, Check, X } from 'lucide-react'
import FotoPedido from '../../components/FotoPedido'
import { Falla } from '../../components/turno/Piezas'
import { subirFoto } from '@/lib/jarvis/subirFoto'
import { diaLargo } from './Piezas'

// Pedidos "empacados" que el sistema cree en tienda: se confirma, con foto, si
// la bolsa sigue ahí. Una tarjeta por cliente, del más viejo al más nuevo.

const nom = n => String(n || '').trim().split(/\s+/).slice(0, 2).join(' ')

export function PanelConfirmar({ seguim, alTerminar, meta, restan }) {
  const cliente = seguim?.clientes?.[0]
  const [dec, setDec] = useState({})
  const [foto, setFoto] = useState('')
  const [subiendo, setSubiendo] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [ampliada, setAmpliada] = useState('')
  const [error, setError] = useState('')

  if (!cliente) return null
  const hayEnTienda = Object.values(dec).includes('en_tienda')
  const completo = cliente.entregas.every(e => dec[e.entrega_id]) && (!hayEnTienda || !!foto)

  const onFoto = async (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    setSubiendo(true); setError('')
    try { setFoto(await subirFoto(f)) } catch (err) { setError(err.message) } finally { setSubiendo(false) }
  }
  const confirmar = async () => {
    setEnviando(true); setError('')
    try {
      const res = await fetch('/api/jarvis/seguimiento', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_id: cliente.cliente_id, foto_url: hayEnTienda ? foto : null,
          decisiones: cliente.entregas.map(e => ({ entrega_id: e.entrega_id, resultado: dec[e.entrega_id] })),
        }),
      }).then(r => r.json())
      if (!res.ok) setError(res.mensaje || 'No se pudo guardar')
      else await alTerminar()
    } catch { setError('No se pudo guardar') } finally { setEnviando(false) }
  }

  return (
    <div className="ch-conf">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ampliada && <button type="button" className="ch-zoom" aria-label="Cerrar foto" onClick={() => setAmpliada('')}><img src={ampliada} alt="Foto ampliada" /></button>}
      <div className="cj-quien"><span className="cj-ini">{nom(cliente.nombre)[0]}</span><div><b>{nom(cliente.nombre)}</b><span className="cj-su">Cliente {Math.max(1, (meta || 3) - (restan ?? 0) + 1)} de {meta || 3}</span></div><span className={`cj-sello ${cliente.dias > 60 ? 'mal' : 'ojo'}`}>Hace {cliente.dias} días</span></div>
      {cliente.entregas.length > 1 && <button type="button" className="pv-claro" onClick={() => setDec(Object.fromEntries(cliente.entregas.map(e => [e.entrega_id, 'en_tienda'])))}><Check size={19} aria-hidden />Las {cliente.entregas.length} siguen en tienda</button>}
      {cliente.entregas.map(e => (
        <div key={e.entrega_id} className="ch-ent">
          <div className="cj-pie"><b>Entrega del {diaLargo(e.fecha)}</b><span className="cj-sello">{e.piezas} {e.piezas === 1 ? 'pieza' : 'piezas'}</span></div>
          {e.items.slice(0, 2).map((it, i) => (
            <div key={i} className="ch-it"><FotoPedido url={it.imagen} descripcion={it.descripcion} tam={52} onAmpliar={it.imagen ? () => setAmpliada(it.imagen) : undefined} /><span>{it.descripcion}</span>{it.cantidad > 1 && <span className="cj-sello ojo">×{it.cantidad}</span>}</div>
          ))}
          {e.items.length > 2 && <span className="cj-su">y {e.items.length - 2} más</span>}
          <div className="ch-sino">{[['en_tienda', 'Sigue en tienda', Check, '#0b6e4f'], ['no_esta', 'No está', X, '#a3241b']].map(([v, t, I, c]) => (
            <button key={v} type="button" style={{ '--c': c }} aria-pressed={dec[e.entrega_id] === v} onClick={() => setDec(d => ({ ...d, [e.entrega_id]: v }))}><I size={20} aria-hidden />{t}</button>
          ))}</div>
        </div>
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {hayEnTienda && foto && <img src={foto} alt="Foto de la bolsa" />}
      {hayEnTienda && <label className="pv-claro" aria-disabled={subiendo}><Camera size={19} aria-hidden />{subiendo ? 'Subiendo…' : foto ? 'Cambiar la foto' : `Foto de la bolsa de ${nom(cliente.nombre).split(' ')[0]}`}
        <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={subiendo} onChange={onFoto} /></label>}
      <Falla>{error}</Falla>
      <button type="button" className="pv-btn pv-cobrar" disabled={!completo || enviando} onClick={confirmar}>{enviando ? 'Guardando…' : 'Confirmar y seguir'}</button>
    </div>
  )
}
