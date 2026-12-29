'use client'

// Admin → Tienda → Pantalla: los anuncios que salen entre los productos en la
// TV de la tienda (/pantalla), con sus días, horario, fechas y duración.

import { useCallback, useEffect, useRef, useState } from 'react'
import Anuncio from '../../pantalla/Anuncio'
import VideoYoutube from './VideoYoutube'
import { COLORES_ANUNCIO } from '@/lib/pantalla/colores'
import { ANIMACIONES } from '@/lib/pantalla/animaciones'
import { estadoAnuncio, PREDETERMINADOS_CADA, resumenHorario } from '@/lib/pantalla/programacion'

const NUEVO = {
  tipo: 'texto', nombre: '', arriba: '', mensaje: '', abajo: '', color: 'terracota', animacion: 'saludar', media_url: '',
  dias: [1, 2, 3, 4, 5, 6, 0], hora_inicio: '', hora_fin: '', fecha_inicio: '', fecha_fin: '',
  duracion_seg: 10, cada_productos: 5, activo: true,
}
const DIAS = [[1, 'L', 'Lunes'], [2, 'M', 'Martes'], [3, 'M', 'Miércoles'], [4, 'J', 'Jueves'], [5, 'V', 'Viernes'], [6, 'S', 'Sábado'], [0, 'D', 'Domingo']]
const TIPOS = [['texto', 'Texto'], ['foto', 'Foto'], ['video', 'Video']]
const FORMATOS = { foto: ['image/jpeg', 'image/png', 'image/webp'], video: ['video/mp4', 'video/webm'] }
const MAX_MB = 15 // tope del almacenamiento de Supabase para este espacio
const ESTADOS = {
  al_aire: ['Al aire', 'verde'], programado: ['Programado', 'azul'], en_espera: ['Fuera de horario', 'ambar'],
  pausado: ['Apagado', 'gris'], terminado: ['Terminado', 'gris'],
}

const tarjeta = { background: 'var(--sup)', border: '1px solid var(--w10)', borderRadius: 16, padding: 14 }
const campo = { width: '100%', background: 'var(--sup)', border: '1px solid var(--w18)', borderRadius: 10, padding: '10px 12px', fontSize: 16, color: 'var(--tinta)', minWidth: 0 }
const boton = { background: 'var(--marca)', color: 'white', border: 0, borderRadius: 12, padding: '12px 18px', fontWeight: 700, fontSize: 15, cursor: 'pointer' }
const botonSuave = { background: 'transparent', color: 'var(--marca-t)', border: 0, padding: '6px 8px', fontWeight: 600, fontSize: 14, cursor: 'pointer' }

function Campo({ titulo, children }) {
  return (
    <label style={{ display: 'block', marginTop: 14, minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 5 }}>{titulo}</span>
      {children}
    </label>
  )
}

function Opcion({ activa, children, ...resto }) {
  return (
    <button type="button" aria-pressed={activa} {...resto} style={{
      flex: 1, padding: '9px 0', borderRadius: 10, fontSize: 15, fontWeight: activa ? 700 : 500, cursor: 'pointer',
      background: activa ? 'var(--marca)' : 'var(--sup)', color: activa ? 'white' : 'var(--tinta)',
      border: `1px solid ${activa ? 'var(--marca)' : 'var(--w18)'}`,
    }}>{children}</button>
  )
}

function Miniatura({ anuncio, ancho, repetir }) {
  return (
    <div style={{ position: 'relative', width: ancho, aspectRatio: '9 / 16', flex: 'none', borderRadius: ancho / 14, overflow: 'hidden', containerType: 'inline-size', background: '#2a2118' }}>
      <Anuncio anuncio={anuncio} ligera quieto={!repetir} repetir={repetir} />
    </div>
  )
}

export default function PantallaAdmin() {
  const [anuncios, setAnuncios] = useState(null)
  const [form, setForm] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [porBorrar, setPorBorrar] = useState(null)
  const [, setMinuto] = useState(0)
  const formRef = useRef(null)

  const pedir = useCallback(async (metodo, cuerpo) => {
    try {
      const res = await fetch('/api/admin/pantalla', {
        method: metodo, cache: 'no-store',
        ...(cuerpo ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : {}),
      })
      return await res.json()
    } catch {
      return { ok: false, mensaje: 'No hay conexión. Intenta de nuevo.' }
    }
  }, [])

  const cargar = useCallback(async () => {
    const d = await pedir('GET')
    if (d.ok) setAnuncios(d.anuncios)
    else { setAnuncios((x) => x || []); setAviso({ error: true, texto: d.mensaje }) }
  }, [pedir])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar()
    const t = setInterval(() => setMinuto((m) => m + 1), 30000) // "Al aire" cambia solo con la hora
    return () => clearInterval(t)
  }, [cargar])

  const base = (anuncios || []).filter((a) => a.predeterminado).sort((a, b) => a.id - b.id)
  const propios = (anuncios || []).filter((a) => !a.predeterminado)

  const pon = (cambios) => setForm((f) => ({ ...f, ...cambios }))

  const abrir = (a) => {
    const limpio = { ...NUEVO }
    if (a) for (const k of Object.keys(NUEVO)) limpio[k] = a[k] ?? NUEVO[k]
    if (a) { limpio.id = a.id; limpio.predeterminado = a.predeterminado; limpio.hora_inicio = limpio.hora_inicio.slice(0, 5); limpio.hora_fin = limpio.hora_fin.slice(0, 5) }
    setForm(limpio)
    setAviso(null)
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const subir = async (e) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const tipo = form.tipo
    if (!FORMATOS[tipo].includes(archivo.type)) {
      return setAviso({ error: true, texto: tipo === 'foto' ? 'La foto debe ser JPG, PNG o WEBP.' : 'El video debe ser MP4 o WEBM. Si es de iPhone, expórtalo como MP4.' })
    }
    if (archivo.size > MAX_MB * 1024 * 1024) return setAviso({ error: true, texto: `El archivo pesa más de ${MAX_MB} MB. Usa uno más corto o más ligero.` })
    setOcupado(true); setAviso(null)
    try {
      const res = await fetch('/api/catalogo/subir-imagen', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: archivo.type, carpeta: 'pantalla' }),
      })
      const d = await res.json()
      if (!d.ok) throw new Error(d.mensaje)
      const datos = new FormData()
      datos.append('', archivo, archivo.name)
      const sube = await fetch(d.signedUrl, { method: 'PUT', body: datos })
      if (!sube.ok) throw new Error('el servidor no lo aceptó')
      pon({ media_url: d.publicUrl })
    } catch (err) {
      setAviso({ error: true, texto: 'No se pudo subir el archivo: ' + err.message })
    } finally { setOcupado(false) }
  }

  const guardar = async (e) => {
    e.preventDefault()
    setOcupado(true)
    const d = await pedir(form.id ? 'PATCH' : 'POST', form)
    setOcupado(false)
    if (!d.ok) return setAviso({ error: true, texto: d.mensaje })
    setForm(null)
    setAviso({ texto: 'Guardado. La pantalla lo toma en unos 2 minutos.' })
    cargar()
  }

  const alternar = async (a) => {
    const d = await pedir('PATCH', { id: a.id, activo: !a.activo })
    if (!d.ok) return setAviso({ error: true, texto: d.mensaje })
    setAnuncios((l) => l.map((x) => (x.id === a.id ? d.anuncio : x)))
  }

  const borrar = async (a) => {
    if (porBorrar !== a.id) return setPorBorrar(a.id)
    setPorBorrar(null)
    const d = await pedir('DELETE', { id: a.id })
    if (!d.ok) return setAviso({ error: true, texto: d.mensaje })
    setAnuncios((l) => l.filter((x) => x.id !== a.id))
    if (form?.id === a.id) setForm(null)
  }

  const alAire = (anuncios || []).filter((a) => estadoAnuncio(a) === 'al_aire').length

  const fila = (a) => {
    const [texto, tono] = ESTADOS[estadoAnuncio(a)]
    return (
      <div key={a.id} style={{ ...tarjeta, display: 'flex', gap: 14, marginBottom: 12 }}>
        <Miniatura anuncio={a} ancho={62} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
            <b style={{ fontSize: 17, overflowWrap: 'anywhere' }}>{a.nombre}</b>
            <button type="button" role="switch" aria-checked={a.activo} aria-label={`Mostrar ${a.nombre}`} onClick={() => alternar(a)}
              style={{ width: 46, height: 26, borderRadius: 20, border: 0, position: 'relative', flex: 'none', cursor: 'pointer', background: a.activo ? 'var(--verde)' : 'var(--gris)' }}>
              <span style={{ position: 'absolute', top: 3, left: a.activo ? 23 : 3, width: 20, height: 20, borderRadius: '50%', background: 'white', transition: 'left .2s' }} />
            </button>
          </div>
          <div style={{ fontSize: 14, color: 'var(--w70)', lineHeight: 1.5 }}>
            {resumenHorario(a)}<br />
            {a.tipo === 'video' ? 'Dura lo que dure el video' : `Dura ${a.duracion_seg} segundos`} · {a.predeterminado ? 'sale por turnos' : `sale cada ${a.cada_productos === 1 ? 'producto' : `${a.cada_productos} productos`}`}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 6 }}>
            <span style={{ background: `var(--${tono}-suave)`, color: `var(--${tono}-t)`, borderRadius: 20, padding: '3px 11px', fontSize: 13, fontWeight: 700, marginRight: 6 }}>{texto}</span>
            <button type="button" style={botonSuave} onClick={() => abrir(a)}>Editar</button>
            {!a.predeterminado && <button type="button" style={{ ...botonSuave, color: 'var(--rojo-t)' }} onClick={() => borrar(a)} onBlur={() => setPorBorrar(null)}>{porBorrar === a.id ? '¿Seguro? Borrar' : 'Borrar'}</button>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: '20px 16px 100px', maxWidth: 1180, margin: '0 auto', color: 'var(--tinta)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Pantalla de la tienda</h1>
          {anuncios && (
            <div style={{ fontSize: 15, color: 'var(--w70)', marginTop: 4 }}>
              En este horario: productos {alAire > 0 ? `y ${alAire} ${alAire === 1 ? 'anuncio' : 'anuncios'}` : 'sin anuncios'}
              {' · '}<a href="/pantalla" target="_blank" rel="noreferrer" style={{ color: 'var(--marca-t)', fontWeight: 600 }}>Abrir la pantalla</a>
              {' · '}<a href="/pantalla/video" target="_blank" rel="noreferrer" style={{ color: 'var(--marca-t)', fontWeight: 600 }}>Abrir con video</a>
            </div>
          )}
        </div>
        <button type="button" style={boton} onClick={() => abrir(null)}>+ Nuevo anuncio</button>
      </div>

      {aviso && (
        <div role="status" style={{ marginBottom: 14, padding: '11px 14px', borderRadius: 12, fontSize: 15, fontWeight: 600, background: aviso.error ? 'rgba(var(--rojo-rgb),0.10)' : 'var(--verde-suave)', color: aviso.error ? 'var(--rojo-t)' : 'var(--verde-t)' }}>{aviso.texto}</div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 440px', minWidth: 0 }}>
          <VideoYoutube />
          {anuncios === null && <div style={{ color: 'var(--w55)' }}>Cargando…</div>}
          {anuncios && (
            <>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 10px' }}>Tus anuncios</h2>
              {propios.length === 0 && (
                <div style={{ ...tarjeta, padding: 20, textAlign: 'center', color: 'var(--w70)' }}>
                  Todavía no agregas ninguno. Mientras tanto, la pantalla pasa la programación predeterminada.
                </div>
              )}
              {propios.map(fila)}

              <h2 style={{ fontSize: 18, fontWeight: 800, margin: '24px 0 2px' }}>Programación predeterminada</h2>
              <p style={{ fontSize: 14, color: 'var(--w70)', margin: '0 0 10px', lineHeight: 1.45 }}>
                Siempre está: los productos del Mercadito, la invitación al grupo de WhatsApp, Chapo entre los productos y uno de estos anuncios cada {PREDETERMINADOS_CADA} productos. Puedes cambiarlos o apagarlos.
              </p>
              {base.map(fila)}
            </>
          )}
        </div>

        {form && (
          <form ref={formRef} onSubmit={guardar} style={{ ...tarjeta, background: 'var(--sup-2)', flex: '1 1 400px', minWidth: 0, padding: 18, scrollMarginTop: 80 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>{form.id ? 'Editar anuncio' : 'Nuevo anuncio'}</h2>
              <button type="button" style={botonSuave} onClick={() => setForm(null)}>Cancelar</button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              {!form.predeterminado && TIPOS.map(([k, n]) => <Opcion key={k} activa={form.tipo === k} disabled={ocupado} onClick={() => form.tipo !== k && pon({ tipo: k, media_url: '' })}>{n}</Opcion>)}
            </div>

            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <div key={form.tipo} style={{ flex: 1, minWidth: 0 }}>
                {form.tipo === 'texto' ? (
                  <>
                    <Campo titulo="Arriba (opcional)"><input style={campo} maxLength={60} placeholder="Solo esta semana" value={form.arriba} onChange={(e) => pon({ arriba: e.target.value })} /></Campo>
                    <Campo titulo="Mensaje grande"><input style={campo} maxLength={60} placeholder="2 x $250" value={form.mensaje} onChange={(e) => pon({ mensaje: e.target.value })} /></Campo>
                    <Campo titulo="Abajo (opcional)"><input style={campo} maxLength={90} placeholder="en velas y aromas" value={form.abajo} onChange={(e) => pon({ abajo: e.target.value })} /></Campo>
                    <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                      {Object.entries(COLORES_ANUNCIO).map(([k, c]) => (
                        <button key={k} type="button" aria-label={c.nombre} aria-pressed={form.color === k} title={c.nombre} onClick={() => pon({ color: k })}
                          style={{ width: 34, height: 34, borderRadius: '50%', cursor: 'pointer', background: c.de, border: '3px solid var(--sup-2)', outline: form.color === k ? '3px solid var(--tinta)' : '1px solid var(--w18)' }} />
                      ))}
                    </div>
                    <Campo titulo="Chapo">
                      <select style={campo} value={form.animacion} onChange={(e) => pon({ animacion: e.target.value })}>
                        {Object.entries(ANIMACIONES).map(([k, x]) => <option key={k} value={k}>{x.nombre}</option>)}
                      </select>
                    </Campo>
                  </>
                ) : (
                  <>
                    <Campo titulo="Nombre para la lista"><input style={campo} maxLength={80} placeholder="Promoción de Reyes" value={form.nombre} onChange={(e) => pon({ nombre: e.target.value })} /></Campo>
                    <Campo titulo={form.tipo === 'foto' ? 'Foto vertical' : 'Video vertical'}>
                      <input type="file" accept={FORMATOS[form.tipo].join(',')} disabled={ocupado} onChange={subir} style={{ ...campo, fontSize: 14 }} />
                    </Campo>
                    <p style={{ fontSize: 13, color: 'var(--w60)', margin: '6px 0 0', lineHeight: 1.4 }}>
                      De 1080 x 1920, como una historia de Instagram. Máximo {MAX_MB} MB{form.tipo === 'video' ? ' y 90 segundos. Se ve sin sonido.' : '.'}
                    </p>
                  </>
                )}
              </div>
              <div style={{ marginTop: 14 }}><Miniatura key={form.tipo + form.media_url} anuncio={form} ancho={132} repetir /></div>
            </div>

            <div style={{ fontSize: 14, fontWeight: 700, margin: '16px 0 5px' }}>Días</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {DIAS.map(([d, letra, nombre]) => (
                <Opcion key={d} activa={form.dias.includes(d)} aria-label={nombre} onClick={() => pon({ dias: form.dias.includes(d) ? form.dias.filter((x) => x !== d) : [...form.dias, d] })}>{letra}</Opcion>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', columnGap: 12 }}>
              <Campo titulo="Desde las"><input type="time" style={campo} value={form.hora_inicio} onChange={(e) => pon({ hora_inicio: e.target.value })} /></Campo>
              <Campo titulo="Hasta las"><input type="time" style={campo} value={form.hora_fin} onChange={(e) => pon({ hora_fin: e.target.value })} /></Campo>
              <Campo titulo="Primer día"><input type="date" style={campo} value={form.fecha_inicio} onChange={(e) => pon({ fecha_inicio: e.target.value })} /></Campo>
              <Campo titulo="Último día"><input type="date" style={campo} value={form.fecha_fin} onChange={(e) => pon({ fecha_fin: e.target.value })} /></Campo>
              {form.tipo !== 'video' && (
                <Campo titulo="Duración"><select style={campo} value={form.duracion_seg} onChange={(e) => pon({ duracion_seg: Number(e.target.value) })}>{[5, 8, 10, 12, 15, 20, 30].map((n) => <option key={n} value={n}>{n} segundos</option>)}</select></Campo>
              )}
              {!form.predeterminado && <Campo titulo="Sale cada"><select style={campo} value={form.cada_productos} onChange={(e) => pon({ cada_productos: Number(e.target.value) })}>{[1, 2, 3, 5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n === 1 ? '1 producto' : `${n} productos`}</option>)}</select></Campo>}
            </div>
            <p style={{ fontSize: 13, color: 'var(--w60)', margin: '8px 0 0' }}>Deja vacías las horas para todo el día, y las fechas para que no tenga límite.</p>

            <button type="submit" disabled={ocupado} style={{ ...boton, width: '100%', marginTop: 16, opacity: ocupado ? 0.6 : 1 }}>{ocupado ? 'Espera…' : 'Guardar y mandar a la pantalla'}</button>
          </form>
        )}
      </div>
    </div>
  )
}
