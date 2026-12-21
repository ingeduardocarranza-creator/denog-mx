'use client'
import { useState, useEffect, useRef } from 'react'
import { minutosATexto, horariosDelDia } from '../../../../lib/domicilios/horarios'

const hoyHermosillo = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Hermosillo' }).format(new Date())
// Siguiente día con entregas (no domingo), para proponerlo al aplazar.
const siguienteDiaEntrega = (desde) => {
  const d = new Date(desde + 'T12:00:00')
  do { d.setDate(d.getDate() + 1) } while (horariosDelDia(d.toISOString().slice(0, 10)).length === 0)
  return d.toISOString().slice(0, 10)
}
// Ubicación del celular (máx. ~6 s). Si no hay permiso, null.
const miUbicacion = () => new Promise((resolve) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null)
  navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    () => resolve(null),
    { enableHighAccuracy: true, maximumAge: 30000, timeout: 6000 }
  )
})

const fmt = (n) => `$${(Number(n) || 0).toLocaleString('es-MX')}`

export default function RutaDelDia() {
  const [fecha, setFecha] = useState(hoyHermosillo())
  const [domicilios, setDomicilios] = useState([])
  const [ruta, setRuta] = useState({ paradas: [], sin_ubicar: [], enlaces: [] })
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [enlacePin, setEnlacePin] = useState({})   // { [id]: texto }
  const [msg, setMsg] = useState('')
  const [aviso, setAviso] = useState('')
  const [aplazando, setAplazando] = useState(null)   // { id, fecha }
  const [arrastre, setArrastre] = useState(null)     // { desde, sobre }
  const listaRef = useRef(null)

  const [recarga, setRecarga] = useState(0)
  const cargar = () => setRecarga((n) => n + 1)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const [lista, r] = await Promise.all([
        fetch(`/api/domicilios/listar?fecha=${fecha}`).then((x) => x.json()),
        fetch(`/api/domicilios/ruta?fecha=${fecha}`).then((x) => x.json()),
      ])
      if (!vivo) return
      if (lista.ok) setDomicilios(lista.domicilios)
      if (r.ok) setRuta(r)
      setCargando(false)
    })()
    return () => { vivo = false }
  }, [fecha, recarga])

  const porId = Object.fromEntries(domicilios.map((d) => [d.id, d]))
  const nombre = (d) => (d.es_externo ? d.nombre_externo : d.clientes?.nombre) || 'Cliente'
  const cobrar = (d) => {
    if (d.es_externo) return Math.max(0, (d.total || 0) - (d.pago_anticipado_ext || 0))
    const ant = (d.anticipos_detalle || []).reduce((s, a) => s + (a.monto || 0), 0)
    return Math.max(0, (d.total || 0) - ant)
  }

  const guardarOrden = async (ids, auto = false) => {
    setGuardando(true)
    await fetch('/api/domicilios/orden', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, auto }),
    })
    cargar()
    setGuardando(false)
  }

  const mover = (i, delta) => {
    const ids = ruta.paradas.map((p) => p.id)
    const j = i + delta
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    guardarOrden(ids)
  }

  const ubicar = async (id, enlace) => {
    setMsg('')
    const res = await fetch('/api/domicilios/ubicar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, enlace: enlace || undefined }),
    }).then((r) => r.json())
    if (!res.ok) setMsg(res.mensaje || 'No se pudo ubicar')
    cargar()
  }

  // Reacomodar desde aquí: toma la ubicación del celular y ordena lo que falta
  // de la más cercana a la más lejana, sin fijarse en el horario.
  const reacomodar = async () => {
    setMsg(''); setAviso(''); setGuardando(true)
    const pos = await miUbicacion()
    const r = await fetch('/api/domicilios/reacomodar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fecha, ...(pos || {}) }),
    }).then((x) => x.json()).catch(() => ({ ok: false }))
    setGuardando(false)
    if (!r.ok) return setMsg(r.mensaje || 'No se pudo reacomodar')
    setAviso(r.fuente === 'ubicacion'
      ? 'Listo: reacomodé por cercanía desde donde estás.'
      : 'No pude leer tu ubicación (revisa el permiso del navegador), así que reacomodé por cercanía desde la tienda.')
    cargar()
  }

  // Aplazar: pasa la parada a otro día sin cancelarla.
  const aplazar = async () => {
    if (!aplazando) return
    setMsg(''); setAviso(''); setGuardando(true)
    const r = await fetch('/api/domicilios/aplazar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: aplazando.id, fecha: aplazando.fecha }),
    }).then((x) => x.json()).catch(() => ({ ok: false }))
    setGuardando(false)
    if (!r.ok) return setMsg(r.mensaje || 'No se pudo aplazar')
    const [y, m, d] = r.fecha.split('-').map(Number)
    const dia = new Date(y, m - 1, d).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
    setAviso(`Aplazado al ${dia}${r.horario ? `, ${r.horario}` : ''}. Sigue pendiente; no se le avisó al cliente.`)
    setAplazando(null)
    cargar()
  }

  // Arrastrar con el dedo (o el mouse) desde la manita ☰ para mover una parada.
  const iniciarArrastre = (i) => (e) => {
    if (guardando) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setArrastre({ desde: i, sobre: i })
  }
  const moverArrastre = (e) => {
    if (!arrastre || !listaRef.current) return
    const filas = [...listaRef.current.querySelectorAll('[data-parada]')]
    let sobre = arrastre.sobre
    filas.forEach((f) => {
      const r = f.getBoundingClientRect()
      if (e.clientY >= r.top && e.clientY <= r.bottom) sobre = Number(f.dataset.parada)
    })
    if (sobre !== arrastre.sobre) setArrastre({ ...arrastre, sobre })
  }
  const soltarArrastre = () => {
    if (!arrastre) return
    const { desde, sobre } = arrastre
    setArrastre(null)
    if (desde === sobre) return
    const ids = ruta.paradas.map((p) => p.id)
    const [id] = ids.splice(desde, 1)
    ids.splice(sobre, 0, id)
    guardarOrden(ids)
  }
  // Mientras arrastras, la lista se ve ya reacomodada.
  const paradasVista = (() => {
    if (!arrastre || arrastre.desde === arrastre.sobre) return ruta.paradas.map((p, i) => ({ p, i }))
    const l = ruta.paradas.map((p, i) => ({ p, i }))
    const [x] = l.splice(arrastre.desde, 1)
    l.splice(arrastre.sobre, 0, x)
    return l
  })()

  const hayManual = ruta.paradas.some((p) => p.manual)
  const inp = { background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 10, padding: '8px 10px', color: 'var(--tinta)', fontSize: 12, outline: 'none', boxSizing: 'border-box' }
  const btn = { background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 10, padding: '6px 10px', color: 'var(--tinta)', fontSize: 12, cursor: 'pointer' }

  return (
    <div style={{ padding: 20, maxWidth: 760, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <a href="/admin/domicilios" style={{ color: 'var(--w40)', fontSize: 12, textDecoration: 'none' }}>← Domicilios</a>
        <h1 style={{ margin: 0, fontSize: 20, color: 'var(--tinta)' }}>Ruta del día</h1>
        <input type="date" value={fecha} onChange={(e) => { setCargando(true); setFecha(e.target.value) }} style={{ ...inp, marginLeft: 'auto' }} />
      </div>

      {aviso && <div style={{ background: 'rgba(74,222,128,0.12)', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 10, padding: '8px 12px', fontSize: 12, color: 'var(--tinta)', marginBottom: 12 }}>{aviso}</div>}
      {msg && <div style={{ background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 10, padding: '8px 12px', fontSize: 12, color: 'var(--tinta)', marginBottom: 12 }}>{msg}</div>}

      {cargando ? (
        <div style={{ textAlign: 'center', color: 'var(--w30)', padding: 40 }}>Cargando...</div>
      ) : ruta.paradas.length + ruta.sin_ubicar.length === 0 ? (
        <div style={{ background: 'var(--w02)', border: '1px solid var(--w05)', borderRadius: 16, padding: 40, textAlign: 'center', color: 'var(--w30)', fontSize: 13 }}>No hay domicilios activos para este día</div>
      ) : (
        <>
          <div style={{ background: 'var(--w03)', border: '1px solid var(--w08)', borderRadius: 16, padding: 14, marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ color: 'var(--tinta)', fontSize: 13 }}>
                Sales de la tienda · {ruta.paradas.length} parada{ruta.paradas.length === 1 ? '' : 's'}
                {ruta.sin_ubicar.length > 0 && <span style={{ color: 'var(--rojo-t)' }}> · {ruta.sin_ubicar.length} sin ubicar</span>}
              </div>
              {hayManual && (
                <button style={btn} disabled={guardando} onClick={() => guardarOrden(ruta.paradas.map((p) => p.id), true)}>Volver al orden automático</button>
              )}
            </div>
            {ruta.paradas.length > 1 && (
              <button disabled={guardando} onClick={reacomodar}
                style={{ width: '100%', marginTop: 12, background: 'var(--marca)', border: 'none', borderRadius: 12, padding: '13px 14px', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: guardando ? 0.6 : 1 }}>
                📍 {guardando ? 'Reacomodando…' : 'Reacomodar desde aquí'}
              </button>
            )}
            {ruta.paradas.length > 1 && <div style={{ color: 'var(--w40)', fontSize: 11, marginTop: 6 }}>Ordena lo que falta por cercanía desde donde estás, sin fijarse en el horario. También puedes arrastrar una parada desde ☰.</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              {ruta.enlaces.map((e) => (
                <a key={e.numero} href={e.url} target="_blank" rel="noreferrer"
                  style={{ background: 'rgba(193,85,58,0.2)', border: '1px solid rgba(193,85,58,0.3)', borderRadius: 10, padding: '9px 14px', color: 'var(--marca)', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
                  Abrir en Google Maps{ruta.enlaces.length > 1 ? ` · tramo ${e.numero} (${e.paradas} paradas)` : ''}
                </a>
              ))}
            </div>
            {ruta.enlaces.length > 1 && <div style={{ color: 'var(--w40)', fontSize: 11, marginTop: 8 }}>Google Maps acepta hasta 10 paradas por enlace; abre los tramos en orden.</div>}
          </div>


          <div ref={listaRef} onPointerMove={moverArrastre} onPointerUp={soltarArrastre} onPointerCancel={() => setArrastre(null)}>
          {paradasVista.map(({ p, i }, pos) => {
            const d = porId[p.id]
            if (!d) return null
            const deber = cobrar(d)
            const arrastrando = arrastre && arrastre.desde === i
            return (
              <div key={p.id} data-parada={pos} style={{ background: 'var(--w03)', border: `1px solid ${arrastrando ? 'var(--marca)' : p.tarde ? 'rgba(248,113,113,0.35)' : 'var(--w08)'}`, borderRadius: 14, padding: 12, marginBottom: 8, opacity: arrastrando ? 0.85 : 1, boxShadow: arrastrando ? '0 6px 18px rgba(0,0,0,0.18)' : 'none' }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <div onPointerDown={iniciarArrastre(i)} aria-label="Arrastrar para mover"
                  style={{ flex: 'none', alignSelf: 'center', touchAction: 'none', cursor: 'grab', color: 'var(--w40)', fontSize: 18, padding: '4px 2px', userSelect: 'none' }}>☰</div>
                <div style={{ flex: 'none', width: 28, height: 28, borderRadius: 14, background: 'rgba(193,85,58,0.18)', color: 'var(--marca)', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{pos + 1}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: 'var(--tinta)', fontSize: 14, fontWeight: 600 }}>{nombre(d)} · {d.colonia}</div>
                  <div style={{ color: 'var(--w60)', fontSize: 12, marginTop: 2 }}>
                    {d.direccion}{d.entre_calles ? ` (entre ${d.entre_calles})` : ''}
                  </div>
                  <div style={{ color: p.tarde ? 'var(--rojo-t)' : 'var(--w40)', fontSize: 12, marginTop: 4 }}>
                    {d.hora_exacta ? `Hora exacta ${minutosATexto(parseInt(d.hora_exacta.slice(0, 2), 10) * 60 + parseInt(d.hora_exacta.slice(3, 5), 10))}` : d.horario}
                    {' · '}llegada estimada {minutosATexto(p.llegadaMin)}{p.tarde ? ' · llegarías tarde' : ''}
                  </div>
                  {(d.recibe_nombre || d.instrucciones_acceso) && (
                    <div style={{ color: 'var(--w40)', fontSize: 11, marginTop: 3 }}>
                      {d.recibe_nombre ? `Recibe: ${d.recibe_nombre}` : ''}{d.recibe_nombre && d.instrucciones_acceso ? ' · ' : ''}{d.instrucciones_acceso || ''}
                    </div>
                  )}
                  {d.referencias && <div style={{ color: 'var(--w40)', fontSize: 11, marginTop: 2 }}>{d.referencias}</div>}
                </div>
                <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                  <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 8, background: deber > 0 ? 'rgba(251,191,36,0.15)' : 'rgba(74,222,128,0.15)', color: 'var(--tinta)', fontWeight: 600 }}>
                    {d.total == null ? 'Costo sin confirmar' : deber > 0 ? `Cobrar ${fmt(deber)}` : 'Ya pagado'}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button style={btn} disabled={guardando || i === 0} onClick={() => mover(i, -1)} aria-label="Subir">↑</button>
                    <button style={btn} disabled={guardando || i === ruta.paradas.length - 1} onClick={() => mover(i, 1)} aria-label="Bajar">↓</button>
                  </div>
                  <button style={btn} disabled={guardando} onClick={() => setAplazando(aplazando?.id === p.id ? null : { id: p.id, fecha: siguienteDiaEntrega(fecha) })}>Aplazar</button>
                </div>
              </div>
              {aplazando?.id === p.id && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--w08)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ color: 'var(--w60)', fontSize: 12 }}>Pasar a otro día (no se cancela):</span>
                  <input type="date" value={aplazando.fecha}
                    onChange={(e) => setAplazando({ ...aplazando, fecha: e.target.value })} style={inp} />
                  <button style={{ ...btn, background: 'rgba(193,85,58,0.2)', borderColor: 'rgba(193,85,58,0.35)', color: 'var(--marca)', fontWeight: 600 }} disabled={guardando} onClick={aplazar}>Aplazar a ese día</button>
                  <button style={btn} onClick={() => setAplazando(null)}>No</button>
                </div>
              )}
              </div>
            )
          })}
          </div>

          {ruta.sin_ubicar.map((id) => {
            const d = porId[id]
            if (!d) return null
            return (
              <div key={id} style={{ background: 'var(--w03)', border: '1px solid rgba(251,191,36,0.35)', borderRadius: 14, padding: 12, marginBottom: 8 }}>
                <div style={{ color: 'var(--tinta)', fontSize: 14, fontWeight: 600 }}>{nombre(d)} · sin ubicar</div>
                <div style={{ color: 'var(--w60)', fontSize: 12, marginTop: 2 }}>{d.direccion}, {d.colonia}</div>
                <div style={{ color: 'var(--w40)', fontSize: 11, marginTop: 4 }}>Google no encontró la dirección, así que no entra en la ruta. Reintenta o pega el pin del cliente (enlace de Google Maps).</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <button style={btn} onClick={() => ubicar(id)}>Reintentar ubicación</button>
                  <input style={{ ...inp, flex: 1, minWidth: 180 }} placeholder="Pegar enlace de Google Maps" value={enlacePin[id] || ''} onChange={(e) => setEnlacePin({ ...enlacePin, [id]: e.target.value })} />
                  <button style={btn} onClick={() => ubicar(id, enlacePin[id])}>Usar enlace</button>
                </div>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
