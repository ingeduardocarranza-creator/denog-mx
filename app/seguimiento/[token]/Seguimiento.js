'use client'

import { useEffect, useRef, useState } from 'react'

const LEAFLET_JS = '/vendor/leaflet/leaflet.js'
const LEAFLET_CSS = '/vendor/leaflet/leaflet.css'

let promesaLeaflet = null
function cargarLeaflet() {
  if (promesaLeaflet) return promesaLeaflet
  promesaLeaflet = new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L)
    if (!document.getElementById('leaflet-css')) {
      const l = document.createElement('link')
      l.id = 'leaflet-css'; l.rel = 'stylesheet'; l.href = LEAFLET_CSS
      document.head.appendChild(l)
    }
    const s = document.createElement('script')
    s.src = LEAFLET_JS
    s.onload = () => resolve(window.L)
    s.onerror = () => { promesaLeaflet = null; reject(new Error('leaflet')) }
    document.body.appendChild(s)
  })
  return promesaLeaflet
}

const cssMov = `.chapo-mov{transition:transform 1s linear}.leaflet-zoom-anim .chapo-mov{transition:none}.leaflet-tile-pane{filter:grayscale(1) sepia(.25) contrast(.5) brightness(1.22)}.leaflet-container{background:#f4ece0}`
const fondo = { minHeight: '100vh', background: '#FFF6E9', fontFamily: "Poppins, system-ui, -apple-system, 'Segoe UI', sans-serif", color: '#2a2118', display: 'flex', flexDirection: 'column' }

export default function Seguimiento({ token, compacto = false }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const mapaRef = useRef(null)
  const mapa = useRef({ map: null, rep: null, dest: null, L: null })

  // Pregunta la posición cada 8 segundos. Con el token "demo" no consulta nada:
  // simula un repartidor que va llegando, para ver cómo se ve en localhost.
  useEffect(() => {
    let vivo = true
    if (token === 'demo') {
      const destino = { lat: 29.0892, lng: -110.9613 }
      const inicio = { lat: 29.1130, lng: -110.9290 }
      const DURACION = 60 // segundos que tarda en "llegar"
      let seg = 0
      const km = (a, b) => {
        const R = 6371, rad = (x) => (x * Math.PI) / 180
        const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
        return 2 * R * Math.asin(Math.sqrt(h))
      }
      const paso = () => {
        if (!vivo) return
        const p = Math.min(1, seg / DURACION)
        const rep = { lat: inicio.lat + (destino.lat - inicio.lat) * p, lng: inicio.lng + (destino.lng - inicio.lng) * p }
        const d = Math.round(km(rep, destino) * 10) / 10
        const entregado = seg > DURACION + 8
        setDatos({
          ok: true, nombre: 'Abelardo', destino,
          estado: entregado ? 'entregado' : 'en_camino',
          repartidor: entregado ? null : { lat: rep.lat, lng: rep.lng, hace_seg: 2 },
          distanciaKm: d, etaMin: Math.max(1, Math.round((d / 25) * 60)),
        })
        seg = seg > DURACION + 14 ? 0 : seg + 1
      }
      paso()
      const t = setInterval(paso, 1000)
      return () => { vivo = false; clearInterval(t) }
    }
    const pedir = async () => {
      try {
        const r = await fetch(`/api/seguimiento/${token}`, { cache: 'no-store' }).then((x) => x.json())
        if (!vivo) return
        if (r.ok) { setDatos(r); setError('') } else setError(r.mensaje || 'No encontramos este domicilio')
      } catch { /* sigue intentando */ }
    }
    pedir()
    const t = setInterval(pedir, 8000)
    return () => { vivo = false; clearInterval(t) }
  }, [token])

  // Carga Leaflet una sola vez.
  const [L, setL] = useState(null)
  const [mapaError, setMapaError] = useState(false)
  useEffect(() => {
    cargarLeaflet().then(setL).catch(() => setMapaError(true))
  }, [])

  const hayMapa = datos?.estado === 'en_camino' && !!datos?.destino

  // Si el mapa deja de verse (entregado), lo limpia para poder crearlo de nuevo.
  useEffect(() => {
    const m = mapa.current
    if (!hayMapa && m.map) { m.map.remove(); m.map = null; m.rep = null; m.dest = null; m.linea = null; m.ajustado = false }
  }, [hayMapa])

  // Crea el mapa cuando ya hay Leaflet y el contenedor existe.
  useEffect(() => {
    if (!L || !hayMapa || !mapaRef.current || mapa.current.map) return
    const m = mapa.current
    m.map = L.map(mapaRef.current, { zoomControl: false }).setView([datos.destino.lat, datos.destino.lng], 15)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m.map)
    m.dest = L.marker([datos.destino.lat, datos.destino.lng], {
      icon: L.divIcon({ className: '', html: '<div style="font-size:34px;line-height:34px;transform:translate(-50%,-100%)">🏠</div>', iconSize: [0, 0] }),
    }).addTo(m.map)
    setTimeout(() => { if (m.map) { m.map.invalidateSize(); m.ajustado = false } }, 300)
  }, [L, hayMapa, datos])

  // Mueve a Chapo con cada posición nueva.
  useEffect(() => {
    const m = mapa.current
    if (!L || !m.map || !datos?.repartidor || !datos?.destino) return
    const pos = [datos.repartidor.lat, datos.repartidor.lng]
    const destino = [datos.destino.lat, datos.destino.lng]
    if (!m.rep) {
      m.rep = L.marker(pos, {
        icon: L.divIcon({
          className: 'chapo-mov',
          html: '<img src="/assets/portada/caminar.webp" style="width:76px;height:76px;object-fit:contain;transform:translate(-50%,-72%);filter:drop-shadow(0 5px 5px rgba(0,0,0,.3))" />',
          iconSize: [0, 0],
        }),
        zIndexOffset: 1000,
      }).addTo(m.map)
      m.linea = L.polyline([pos, destino], { color: '#C2603A', weight: 5, opacity: 0.85, dashArray: '1 11', lineCap: 'round' }).addTo(m.map)
    } else {
      m.rep.setLatLng(pos)
      m.linea.setLatLngs([pos, destino])
    }
    const limites = L.latLngBounds([pos, destino])
    if (!m.ajustado) {
      m.map.fitBounds(limites, { padding: compacto ? [28, 40] : [80, 80], maxZoom: 17, animate: false })
      m.ajustado = true
    } else if (!m.map.getBounds().pad(-0.12).contains(pos)) {
      m.map.flyToBounds(limites, { padding: compacto ? [28, 40] : [80, 80], maxZoom: 17, duration: 1.2 })
    }
  }, [L, datos])

  if (compacto && (error || (datos && datos.estado !== 'en_camino'))) return null
  if (compacto && !datos) return null
  if (error) {
    return (
      <div style={{ ...fondo, alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 24 }}>
        <div style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>No encontramos este domicilio</div>
        <div style={{ fontSize: 14.5, lineHeight: 1.6, color: '#7a6a5a' }}>Revisa que hayas abierto el link completo del WhatsApp. Si sigue sin abrir, escríbenos por ese mismo chat.</div>
      </div>
    )
  }
  if (!datos) return <div style={{ ...fondo, alignItems: 'center', justifyContent: 'center' }}>Cargando…</div>

  const { estado, nombre, repartidor, etaMin, distanciaKm } = datos
  let titulo = 'Tu repartidor está en camino 🚚'
  let sub = repartidor
    ? (etaMin != null ? `Llega en aproximadamente ${etaMin} min` : 'Ya viene hacia ti')
    : 'En unos momentos verás aquí dónde va.'
  if (repartidor && distanciaKm != null && distanciaKm < 0.15) { titulo = '¡Tu repartidor ya llegó! 🏠'; sub = 'Está en tu puerta.' }
  if (estado === 'entregado') { titulo = 'Tu pedido ya fue entregado ✅'; sub = '¡Gracias por comprar con Denog!' }
  if (estado === 'cancelado') { titulo = 'Este domicilio fue cancelado'; sub = 'Escríbenos por WhatsApp y lo reagendamos.' }
  if (estado === 'pendiente' || estado === 'confirmado') { titulo = 'Tu domicilio está agendado 📦'; sub = 'Aquí podrás seguir a tu repartidor cuando salga.' }
  const verMapa = hayMapa

  if (compacto) {
    return (
      <div style={{ background: '#fff', borderRadius: 22, overflow: 'hidden', boxShadow: '0 10px 28px rgba(122,74,42,.14)', marginBottom: 18, fontFamily: fondo.fontFamily, color: '#2a2118' }}>
        <style>{cssMov}</style>
        <div ref={mapaRef} style={{ height: 230, background: '#EADFCF' }}>
          {mapaError && <div style={{ padding: 24, color: '#7a6a5a' }}>No se pudo cargar el mapa.</div>}
        </div>
        <div style={{ padding: '14px 18px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{titulo}</div>
            <div style={{ fontSize: 13.5, color: '#7a6a5a', marginTop: 2 }}>{sub}</div>
          </div>
          {repartidor && etaMin != null && distanciaKm >= 0.15 && (
            <div style={{ textAlign: 'center', background: '#FFF1E6', color: '#C2603A', borderRadius: 14, padding: '6px 12px', minWidth: 58 }}>
              <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1 }}>{etaMin}</div>
              <div style={{ fontSize: 11, fontWeight: 700 }}>min</div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={fondo}>
      <style>{cssMov}</style>
      {verMapa
        ? <div ref={mapaRef} style={{ flex: 1, minHeight: '60vh', background: '#EADFCF' }}>
            {mapaError && <div style={{ padding: 24, color: '#7a6a5a' }}>No se pudo cargar el mapa. Revisa tu internet.</div>}
          </div>
        : <div style={{ flex: 1 }} />}
      <div style={{ background: '#fff', borderRadius: '24px 24px 0 0', padding: '20px 22px 28px', boxShadow: '0 -8px 24px rgba(122,74,42,.12)', marginTop: verMapa ? -20 : 0, position: 'relative', zIndex: 500 }}>
        <div style={{ fontSize: 13, color: '#a08a76', fontWeight: 700, letterSpacing: .5 }}>DENOG{nombre ? ` · ${nombre.toUpperCase()}` : ''}</div>
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{titulo}</div>
        <div style={{ fontSize: 15, color: '#7a6a5a', marginTop: 6 }}>{sub}</div>
        {repartidor && distanciaKm != null && distanciaKm >= 0.15 && (
          <div style={{ marginTop: 12, fontSize: 13, color: '#a08a76' }}>A {distanciaKm} km de tu domicilio</div>
        )}
      </div>
    </div>
  )
}
