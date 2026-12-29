'use client'

// Admin → Pantalla: el video o la playlist de YouTube que corre abajo de la
// publicidad en la TV. Vacío o apagado = la publicidad ocupa toda la pantalla.
import { useEffect, useState } from 'react'

const tarjeta = { background: 'var(--sup)', border: '1px solid var(--w10)', borderRadius: 16, padding: 14, marginBottom: 18 }
const campo = { flex: 1, minWidth: 0, background: 'var(--sup)', border: '1px solid var(--w18)', borderRadius: 10, padding: '10px 12px', fontSize: 16, color: 'var(--tinta)' }
const boton = { background: 'var(--marca)', color: 'white', border: 0, borderRadius: 12, padding: '10px 16px', fontWeight: 700, fontSize: 15, cursor: 'pointer' }

export default function VideoYoutube() {
  const [config, setConfig] = useState(null)
  const [url, setUrl] = useState('')
  const [aviso, setAviso] = useState(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    fetch('/api/admin/pantalla/config', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
      if (d.ok) { setConfig(d.config); setUrl(d.config.youtube_url || '') }
      else setAviso({ error: true, texto: d.mensaje || 'No se pudo cargar' })
    }).catch(() => setAviso({ error: true, texto: 'No hay conexión' }))
  }, [])

  const guardar = async (cambios) => {
    setOcupado(true); setAviso(null)
    try {
      const res = await fetch('/api/admin/pantalla/config', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ youtube_url: url, youtube_activo: config?.youtube_activo !== false, youtube_sonido: !!config?.youtube_sonido, ...cambios }),
      })
      const d = await res.json()
      if (!d.ok) return setAviso({ error: true, texto: d.mensaje })
      setConfig(d.config); setUrl(d.config.youtube_url || '')
      setAviso({ texto: d.config.youtube_url && d.config.youtube_activo ? 'Listo. La TV lo pone en unos 2 minutos.' : 'Listo. La publicidad vuelve a ocupar toda la pantalla.' })
    } catch {
      setAviso({ error: true, texto: 'No hay conexión. Intenta de nuevo.' })
    } finally { setOcupado(false) }
  }

  if (!config && !aviso) return null
  const activo = config?.youtube_activo !== false
  return (
    <div style={tarjeta}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
        <b style={{ fontSize: 17 }}>Video de YouTube abajo</b>
        {config?.youtube_url && (
          <button type="button" role="switch" aria-checked={activo} aria-label="Mostrar el video" disabled={ocupado} onClick={() => guardar({ youtube_activo: !activo })}
            style={{ width: 46, height: 26, borderRadius: 20, border: 0, position: 'relative', flex: 'none', cursor: 'pointer', background: activo ? 'var(--verde)' : 'var(--gris)' }}>
            <span style={{ position: 'absolute', top: 3, left: activo ? 23 : 3, width: 20, height: 20, borderRadius: '50%', background: 'white', transition: 'left .2s' }} />
          </button>
        )}
      </div>
      <p style={{ fontSize: 14, color: 'var(--w70)', margin: '4px 0 10px', lineHeight: 1.45 }}>
        Pega el enlace de una playlist o de un video. Sale en <b>denog.mx/pantalla/video</b>: publicidad arriba y el video abajo, repitiéndose solo. <b>denog.mx/pantalla</b> sigue a pantalla completa.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); guardar({}) }} style={{ display: 'flex', gap: 8 }}>
        <input style={campo} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/playlist?list=…" inputMode="url" />
        <button type="submit" style={boton} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </form>
      {config?.youtube_url && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, fontSize: 15, cursor: 'pointer' }}>
          <input type="checkbox" checked={!!config?.youtube_sonido} disabled={ocupado} onChange={(e) => guardar({ youtube_sonido: e.target.checked })} style={{ width: 20, height: 20 }} />
          <span><b>Con sonido.</b> Al prender la TV sale un botón “Activar sonido”: tócalo una vez (o cualquier tecla) y ya suena entre canción y canción.</span>
        </label>
      )}
      {aviso && <div role="status" style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: aviso.error ? 'var(--rojo-t)' : 'var(--verde-t)' }}>{aviso.texto}</div>}
    </div>
  )
}
