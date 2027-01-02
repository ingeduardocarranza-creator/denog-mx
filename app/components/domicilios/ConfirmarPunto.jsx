'use client'
import { MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'

// Mapa para confirmar el punto exacto de la dirección, como en Uber o Rappi:
// el pin se queda fijo al centro, se mueve el mapa hasta la casa y se toca
// "Confirmar este punto". Lo usan el cliente, el admin (Domicilios) y el POS.
//
// Props:
//   lat, lng        punto actual (vacío si todavía no hay)
//   confirmado      true si ese punto ya se confirmó
//   direccion, colonia, cp, entre_calles   para ubicarla cuando se escribió a mano
//   onConfirmar({ lat, lng })   al tocar "Confirmar este punto"
//   onMover()                   cuando mueven el mapa después de confirmar
//   claro           estilo claro (pantalla del cliente) o del admin
const CENTRO_HERMOSILLO = { lat: 29.0729, lng: -110.9559 }

export default function ConfirmarPunto({ lat, lng, confirmado, direccion, colonia, cp, entre_calles, onConfirmar, onMover, claro = false }) {
  const caja = useRef(null)
  const mapa = useRef(null)
  const moviendoYo = useRef(0)            // hora del último movimiento hecho por código, no por la persona
  const avisos = useRef({ onMover, confirmado })
  useEffect(() => { avisos.current = { onMover, confirmado } })

  const tienePunto = lat !== '' && lat != null && lng !== '' && lng != null && !isNaN(Number(lat))
  const [centro, setCentro] = useState(tienePunto ? { lat: Number(lat), lng: Number(lng) } : null)
  const [buscando, setBuscando] = useState(false)
  const [nota, setNota] = useState('')

  // Si el punto llega desde afuera (buscador o dirección guardada), centra ahí.
  useEffect(() => {
    if (!tienePunto) return
    const p = { lat: Number(lat), lng: Number(lng) }
    if (mapa.current) {
      const c = mapa.current.getCenter()
      if (Math.abs(c.lat - p.lat) < 1e-6 && Math.abs(c.lng - p.lng) < 1e-6) return   // es el punto que acaban de confirmar
    }
    setCentro(p)
    setNota('')
    if (mapa.current) { moviendoYo.current = Date.now(); mapa.current.setView([p.lat, p.lng], Math.max(mapa.current.getZoom(), 17)) }
  }, [lat, lng]) // eslint-disable-line react-hooks/exhaustive-deps

  // Crea el mapa una sola vez, cuando ya hay un centro.
  useEffect(() => {
    if (!centro || mapa.current || !caja.current) return
    let vivo = true
    import('leaflet').then((mod) => {
      if (!vivo || mapa.current) return
      const L = mod.default || mod
      const m = L.map(caja.current, { zoomControl: true, attributionControl: true }).setView([centro.lat, centro.lng], 17)
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
      }).addTo(m)
      m.on('moveend', () => {
        const c = m.getCenter()
        setCentro({ lat: c.lat, lng: c.lng })
        if (Date.now() - moviendoYo.current < 1000) return
        if (avisos.current.confirmado && avisos.current.onMover) avisos.current.onMover()
      })
      mapa.current = m
      setTimeout(() => m.invalidateSize(), 50)
    })
    return () => { vivo = false }
  }, [centro])

  useEffect(() => () => { if (mapa.current) { mapa.current.remove(); mapa.current = null } }, [])

  const ubicar = async () => {
    if (!direccion?.trim()) { setNota('Escribe primero la calle y el número.'); return }
    setBuscando(true); setNota('')
    try {
      const res = await fetch('/api/domicilios/geocodificar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direccion, colonia, codigo_postal: cp, entre_calles }),
      }).then((r) => r.json())
      const p = res.ok && res.lat != null ? { lat: res.lat, lng: res.lng } : CENTRO_HERMOSILLO
      if (!(res.ok && res.lat != null)) setNota('No la encontramos exacta. Mueve el mapa hasta la casa.')
      else if (!res.preciso) setNota('Solo ubicamos la zona. Mueve el mapa hasta la casa exacta.')
      setCentro(p)
      if (mapa.current) { moviendoYo.current = Date.now(); mapa.current.setView([p.lat, p.lng], res.preciso ? 17 : 15) }
    } catch {
      setNota('No se pudo ubicar. Mueve el mapa hasta la casa.')
      setCentro(CENTRO_HERMOSILLO)
    }
    setBuscando(false)
  }

  const tinta = claro ? '#2a2118' : 'var(--tinta)'
  const suave = claro ? 'rgba(42,33,24,0.6)' : 'var(--w50)'

  if (!centro) {
    return (
      <div style={{ margin: '4px 0 12px' }}>
        <button type="button" onClick={ubicar} disabled={buscando}
          style={{ width: '100%', background: claro ? '#fff' : 'var(--w05)', border: `2px dashed ${claro ? 'rgba(193,85,58,0.5)' : 'var(--w20)'}`, borderRadius: 14, padding: '14px 16px', color: tinta, fontSize: claro ? 16 : 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
          {buscando ? 'Buscando en el mapa…' : 'Ubicar en el mapa'}
        </button>
        <div style={{ color: suave, fontSize: claro ? 13 : 11, marginTop: 6 }}>Hay que confirmar el punto exacto en el mapa para guardar.</div>
        {nota && <div style={{ color: suave, fontSize: claro ? 13 : 11, marginTop: 4 }}>{nota}</div>}
      </div>
    )
  }

  return (
    <div style={{ margin: '4px 0 12px' }}>
      <div style={{ color: tinta, fontWeight: 800, fontSize: claro ? 15 : 12, marginBottom: 6 }}>
        {confirmado ? 'Punto confirmado' : 'Mueve el mapa hasta que el pin quede en la casa'}
      </div>
      <div style={{ position: 'relative', height: claro ? 280 : 240, borderRadius: 16, overflow: 'hidden', border: `2px solid ${confirmado ? '#3f9d5a' : 'rgba(193,85,58,0.55)'}` }}>
        <div ref={caja} style={{ position: 'absolute', inset: 0 }} />
        {/* Pin fijo al centro: la punta queda justo en el centro del mapa */}
        <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -100%)', zIndex: 500, pointerEvents: 'none', filter: 'drop-shadow(0 3px 3px rgba(0,0,0,0.35))' }}><MapPin size={42} fill="#c1553a" color="#fff" strokeWidth={1.6} style={{ display: 'block', marginBottom: -3 }} /></div>
      </div>
      {nota && <div style={{ color: suave, fontSize: claro ? 13 : 11, marginTop: 6 }}>{nota}</div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        {!confirmado && (
          <button type="button" onClick={() => onConfirmar && onConfirmar({ lat: centro.lat, lng: centro.lng })}
            style={{ flex: 1, minWidth: 180, background: 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', border: 'none', borderRadius: 14, padding: claro ? '14px 16px' : '10px 14px', fontSize: claro ? 16 : 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
            Confirmar este punto
          </button>
        )}
        <button type="button" onClick={ubicar} disabled={buscando}
          style={{ background: 'transparent', color: suave, border: `1px solid ${claro ? 'rgba(42,33,24,0.2)' : 'var(--w20)'}`, borderRadius: 14, padding: claro ? '12px 14px' : '9px 12px', fontSize: claro ? 14 : 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
          {buscando ? 'Buscando…' : 'Volver a ubicar con la dirección'}
        </button>
      </div>
    </div>
  )
}
