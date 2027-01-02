'use client'
import '@/app/components/pos/vidrio.css'
import '@/app/components/caja/caja.css'
import './turno.css'
import { useState } from 'react'
import Link from 'next/link'
import { Archive, Camera, Check, Lightbulb, PackageCheck, Phone, SearchCheck, Sparkles, Star, Tag, Video } from 'lucide-react'
import { subirFoto } from '@/lib/jarvis/subirFoto'

const ICONOS = { fotos: Camera, fotos3: Camera, seguimientos: Phone, conteos: Archive, codigos: Tag, ceros: SearchCheck, videos: Video, entregas: PackageCheck, idea: Lightbulb, foto: Sparkles }
export const IconoDe = ({ t, size = 25 }) => { const I = ICONOS[t.verif] || Star; return <I size={size} aria-hidden /> }

// Con tope de tiempo: con internet lento la caja no se puede quedar esperando.
export async function pedir(url, cuerpo, ms = 10000, metodo = 'POST') {
  const corta = new AbortController()
  const t = setTimeout(() => corta.abort(), ms)
  try {
    const r = await fetch(url, {
      signal: corta.signal, cache: 'no-store',
      ...(cuerpo ? { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : {}),
    })
    return await r.json()
  } catch { return { ok: false, mensaje: 'No hay conexión. Intenta otra vez.' } } finally { clearTimeout(t) }
}
export const pedirTurno = (cuerpo, ms) => pedir('/api/jarvis/turno', cuerpo, ms)

export const Falla = ({ children }) => children ? <div role="alert" className="pv-cambio falta" style={{ fontSize: 15, fontWeight: 700 }}>{children}</div> : null

export function Tarea({ t, children, barra }) {
  const nota = t.elegida ? 'La elegiste tú' : t.pasada > 1 ? `Pendiente desde hace ${t.pasada} turnos` : t.pasada ? 'Quedó pendiente tu turno anterior' : t.detalle
  return (
    <div className={`tn-t${t.hecha ? ' tn-ok' : ''}${t.elegida ? ' tn-mia' : ''}`}>
      <span className="tn-pi">{t.hecha ? <Check size={25} aria-hidden /> : <IconoDe t={t} />}</span>
      <div>
        <b>{t.titulo}</b>
        {nota && <small>{nota}</small>}
        {barra && t.meta > 1 && <div className="tn-pr"><i style={{ width: `${(t.actual / t.meta) * 100}%` }} /></div>}
      </div>
      <span className="tn-n">{t.hecha ? 'Hecha' : t.meta > 1 ? `${t.actual} de ${t.meta}` : ''}</span>
      {children && <div className="tn-ancho">{children}</div>}
    </div>
  )
}

// El botón para hacer una tarea, según cómo se comprueba.
// onTurno recibe la respuesta del servidor; onClientes abre la lista de clientes.
export function Hacer({ t, onTurno, onClientes, etiqueta }) {
  const [ocupado, setOcupado] = useState(false)
  const [texto, setTexto] = useState('')
  const [escribe, setEscribe] = useState(false)
  const [error, setError] = useState('')
  const marcar = async (extra = {}) => {
    setOcupado(true); setError('')
    try {
      const r = await pedirTurno({ accion: 'hecha', id: t.id, ...extra })
      if (r.ok) onTurno(r); else setError(r.mensaje || 'No se pudo guardar')
    } finally { setOcupado(false) }
  }
  const foto = async (archivo) => {
    if (!archivo) return
    setOcupado(true); setError('')
    try { await marcar({ foto_url: await subirFoto(archivo) }) }
    catch (e) { setError(e.message || 'No se pudo subir la foto'); setOcupado(false) }
  }
  let boton
  if (t.verif === 'foto') boton = (
    <label className="pv-claro" aria-disabled={ocupado}>
      <Camera size={19} aria-hidden /> {ocupado ? 'Subiendo…' : 'Tomar la foto'}
      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={ocupado} onChange={e => { foto(e.target.files?.[0]); e.target.value = '' }} />
    </label>
  )
  else if (t.verif === 'idea') boton = escribe ? (
    <form className="tn-ancho" onSubmit={e => { e.preventDefault(); marcar({ texto }) }}>
      <input className="tn-tx" autoFocus aria-label="Qué traerías de USA" placeholder="¿Qué producto traerías y por qué?" maxLength={500} value={texto} onChange={e => setTexto(e.target.value)} />
      <button type="submit" className="pv-btn" disabled={ocupado || texto.trim().length < 3}>{ocupado ? 'Enviando…' : 'Enviar mi idea'}</button>
    </form>
  ) : <button type="button" className="pv-claro" onClick={() => setEscribe(true)}>{etiqueta || 'Escribir mi idea'}</button>
  else if (!t.verif) boton = <button type="button" className="pv-claro" disabled={ocupado} onClick={() => marcar()}>{ocupado ? 'Guardando…' : 'Ya la hice'}</button>
  else if (t.verif === 'seguimientos' && onClientes) boton = <button type="button" className="pv-claro" onClick={onClientes}>{etiqueta || 'Ver a quién le toca'}</button>
  else boton = <Link className="pv-claro" href={t.verif === 'seguimientos' ? '/admin/jarvis' : t.enlace || '/admin/jarvis'}>{etiqueta || 'Ir a hacerla'}</Link>
  return <>{boton}<Falla>{error}</Falla></>
}

export const Elegir = ({ ideas, valor, onElegir, disabled }) => (
  <div className="tn-elige">
    {ideas.map(i => <button key={i.id} type="button" disabled={disabled} aria-pressed={valor === i.id} onClick={() => onElegir(i.id)}><IconoDe t={i} /><span>{i.titulo}</span></button>)}
  </div>
)

const CARAS = { 1: 'Esto urge', 2: 'Mañana lo vemos juntos', 3: 'Buen trabajo' }
export const textoComentario = (c) => c.comentario || CARAS[c.valoracion] || ''
