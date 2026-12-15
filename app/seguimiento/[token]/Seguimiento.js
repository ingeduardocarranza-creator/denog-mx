'use client'

import { useEffect, useRef, useState } from 'react'

const ESTILO = 'https://tiles.openfreemap.org/styles/positron'
let promesaMapa = null
function cargarMapa() {
  if (promesaMapa) return promesaMapa
  promesaMapa = new Promise((resolve, reject) => {
    const listo = () => { window.maplibregl.setWorkerUrl('/vendor/maplibre/maplibre-gl-csp-worker.js'); resolve(window.maplibregl) }
    if (window.maplibregl) return listo()
    if (!document.getElementById('maplibre-css')) {
      const l = document.createElement('link')
      l.id = 'maplibre-css'; l.rel = 'stylesheet'; l.href = '/vendor/maplibre/maplibre-gl.css'
      document.head.appendChild(l)
    }
    const s = document.createElement('script')
    s.src = '/vendor/maplibre/maplibre-gl-csp.js'
    s.onload = listo
    s.onerror = () => { promesaMapa = null; reject(new Error('maplibre')) }
    document.body.appendChild(s)
  })
  return promesaMapa
}

const cssMov = `.maplibregl-ctrl-attrib{font-size:10px!important;opacity:.7}`
const fondo = { minHeight: '100vh', background: '#FFF6E9', fontFamily: "Poppins, system-ui, -apple-system, 'Segoe UI', sans-serif", color: '#2a2118', display: 'flex', flexDirection: 'column' }

export default function Seguimiento({ token, compacto = false }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const mapaRef = useRef(null)
  const mapa = useRef({ map: null, rep: null, dest: null, listo: false, actual: null, raf: 0, ajustado: false })

  // Pregunta la posición cada 8 segundos. Con el token "demo" no consulta nada:
  // simula un repartidor que va llegando, para ver cómo se ve en localhost.
  useEffect(() => {
    let vivo = true
    if (token === 'demo') {
      const destino = { lat: 29.0892, lng: -110.9613 }
      const DURACION = 60 // segundos que tarda en "llegar"
      let seg = 0
      let t = null
      fetch('/api/seguimiento/demo', { cache: 'no-store' }).then((x) => x.json()).then((r) => {
        if (!vivo) return
        const ruta = r.ruta && r.ruta.length > 1 ? r.ruta : [[-110.9560, 29.0950], [destino.lng, destino.lat]]
        const acum = [0]
        for (let i = 1; i < ruta.length; i++) acum.push(acum[i - 1] + Math.hypot(ruta[i][0] - ruta[i - 1][0], (ruta[i][1] - ruta[i - 1][1])))
        const total = acum[acum.length - 1] || 1
        const puntoEn = (p) => {
          const objetivo = p * total
          let i = 1
          while (i < acum.length - 1 && acum[i] < objetivo) i++
          const f = (objetivo - acum[i - 1]) / ((acum[i] - acum[i - 1]) || 1)
          return [ruta[i - 1][0] + (ruta[i][0] - ruta[i - 1][0]) * f, ruta[i - 1][1] + (ruta[i][1] - ruta[i - 1][1]) * f]
        }
        const paso = () => {
          const p = Math.min(1, seg / DURACION)
          const [lng, lat] = puntoEn(p)
          const km = (1 - p) * 0.9
          const entregado = seg > DURACION + 8
          setDatos({
            ok: true, nombre: 'Abelardo', destino, ruta,
            estado: entregado ? 'entregado' : 'en_camino',
            repartidor: entregado ? null : { lat, lng, hace_seg: 2 },
            distanciaKm: Math.round(km * 10) / 10, etaMin: Math.max(1, Math.round((km / 25) * 60)),
          })
          seg = seg > DURACION + 14 ? 0 : seg + 1
        }
        paso()
        t = setInterval(paso, 1000)
      }).catch(() => {})
      return () => { vivo = false; if (t) clearInterval(t) }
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

  // Carga el mapa una sola vez.
  const [L, setL] = useState(null)
  const [mapaError, setMapaError] = useState(false)
  const [mapaListo, setMapaListo] = useState(false)
  useEffect(() => {
    cargarMapa().then(setL).catch(() => setMapaError(true))
  }, [])

  const hayMapa = datos?.estado === 'en_camino' && !!datos?.destino

  // Si el mapa deja de verse (entregado), lo limpia para poder crearlo de nuevo.
  useEffect(() => {
    const m = mapa.current
    if (!hayMapa && m.map) {
      cancelAnimationFrame(m.raf)
      m.map.remove()
      Object.assign(m, { map: null, rep: null, dest: null, listo: false, actual: null, ajustado: false })
      setMapaListo(false)
    }
  }, [hayMapa])

  // Crea el mapa: fondo claro, sin letreros ni negocios (solo calles suaves).
  useEffect(() => {
    if (!L || !hayMapa || !mapaRef.current || mapa.current.map) return
    const m = mapa.current
    const dest = [datos.destino.lng, datos.destino.lat]
    m.map = new L.Map({
      container: mapaRef.current,
      style: ESTILO,
      center: dest,
      zoom: 15,
      interactive: !compacto,
      attributionControl: { compact: true },
    })
    m.map.on('load', () => {
      for (const capa of m.map.getStyle().layers) {
        const id = capa.id.toLowerCase()
        if (capa.type === 'symbol' && /^highway-name-(minor|major)$/.test(id)) {
          m.map.setLayerZoomRange(capa.id, 11, 24)
          m.map.setPaintProperty(capa.id, 'text-color', '#8d857b')
          m.map.setPaintProperty(capa.id, 'text-halo-color', '#ffffff')
          m.map.setPaintProperty(capa.id, 'text-halo-width', 1.5)
        } else if (capa.type === 'symbol' || /path|service|track|pedestrian|footway|rail|transit|aeroway|boundary/.test(id)) {
          m.map.setLayoutProperty(capa.id, 'visibility', 'none')
        } else if (capa.type === 'line' && /minor/.test(id)) {
          m.map.setPaintProperty(capa.id, 'line-opacity', 0.55)
        }
      }
      m.map.addSource('ruta', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.map.addLayer({ id: 'ruta-borde', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 11, 'line-opacity': 0.95 } })
      m.map.addLayer({ id: 'ruta', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#C2603A', 'line-width': 6 } })
      const casa = document.createElement('div')
      casa.style.cssText = 'font-size:34px;line-height:34px'
      casa.textContent = '🏠'
      m.dest = new L.Marker({ element: casa, anchor: 'bottom' }).setLngLat(dest).addTo(m.map)
      m.listo = true
      setMapaListo(true)
    })
  }, [L, hayMapa, datos])

  // Mueve a Chapo (con deslizamiento continuo) y acerca la cámara.
  useEffect(() => {
    const m = mapa.current
    if (!L || !m.map || !m.listo || !datos?.repartidor || !datos?.destino) return
    const dest = [datos.destino.lng, datos.destino.lat]
    const aPos = [datos.repartidor.lng, datos.repartidor.lat]
    if (!m.rep) {
      const img = document.createElement('img')
      img.src = '/assets/portada/chapo-moto.webp'
      img.style.cssText = 'width:96px;height:96px;object-fit:contain;filter:drop-shadow(0 5px 5px rgba(0,0,0,.3));pointer-events:none'
      const cont = document.createElement('div')
      cont.style.cssText = 'width:96px;height:96px'
      cont.appendChild(img)
      m.imgRep = img
      m.rep = new L.Marker({ element: cont, anchor: 'bottom' }).setLngLat(aPos).addTo(m.map)
      m.actual = aPos
    }
    // Chapo en moto mira a la izquierda: si va hacia el este se voltea.
    if (m.imgRep) m.imgRep.style.transform = dest[0] > aPos[0] ? 'scaleX(-1)' : 'none'
    const desde = m.actual
    const DUR = token === 'demo' ? 1000 : 7000
    const t0 = performance.now()
    // Ruta por calles (si el servidor la dio); si no, línea recta.
    const ruta = datos.ruta && datos.ruta.length > 1 ? [...datos.ruta, dest] : [aPos, dest]
    m.ruta = ruta
    const restante = (cur) => {
      let mejor = 0, dMin = Infinity
      for (let i = 0; i < ruta.length; i++) {
        const dd = (ruta[i][0] - cur[0]) ** 2 + (ruta[i][1] - cur[1]) ** 2
        if (dd < dMin) { dMin = dd; mejor = i }
      }
      return [cur, ...ruta.slice(mejor + 1)]
    }
    cancelAnimationFrame(m.raf)
    const paso = (ahora) => {
      const k = Math.min(1, (ahora - t0) / DUR)
      const cur = [desde[0] + (aPos[0] - desde[0]) * k, desde[1] + (aPos[1] - desde[1]) * k]
      m.actual = cur
      m.rep.setLngLat(cur)
      const src = m.map && m.map.getSource('ruta')
      if (src) src.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: restante(cur) } })
      if (k < 1) m.raf = requestAnimationFrame(paso)
    }
    m.raf = requestAnimationFrame(paso)

    // Encuadre: que quepa lo que falta de la ruta, bien cerrado.
    const pts = restante(aPos)
    const sw = [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1]))]
    const ne = [Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))]
    const opciones = { padding: compacto ? { top: 70, bottom: 30, left: 50, right: 50 } : 90, maxZoom: 17.5 }
    if (!m.ajustado) {
      m.map.fitBounds([sw, ne], { ...opciones, duration: 0 })
      m.ajustado = true
    } else if (!m.map.getBounds().contains(aPos)) {
      m.map.fitBounds([sw, ne], { ...opciones, duration: 1200 })
    }
  }, [L, datos, mapaListo])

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

  const { estado, nombre, repartidor, etaMin, distanciaKm, articulos } = datos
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
        <div ref={mapaRef} style={{ height: 300, background: '#EADFCF' }}>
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
        {articulos > 0 && (
          <div style={{ marginTop: 8, fontSize: 13, color: '#a08a76' }}>📦 Tu pedido de Denog USA Compras · {articulos} {articulos === 1 ? 'artículo' : 'artículos'}</div>
        )}
        {estado === 'en_camino' && (
          <a
            href={`https://wa.me/526625486432?text=${encodeURIComponent(`Hola, soy ${nombre || 'cliente'}. Sobre mi pedido que va en camino: `)}`}
            target="_blank" rel="noopener noreferrer"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14, minHeight: 48, borderRadius: 14, background: '#25D366', color: '#fff', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}
          >
            💬 Escribir al repartidor por WhatsApp
          </a>
        )}
      </div>
    </div>
  )
}
