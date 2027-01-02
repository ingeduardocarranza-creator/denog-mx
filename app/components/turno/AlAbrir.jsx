'use client'
// Lo primero que ve el colaborador al abrir la caja: sus 3 tareas y una que
// elige. Si algo falla o tarda, lo deja pasar al punto de venta.
import { useEffect, useRef, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { Elegir, Tarea, pedir, pedirTurno, textoComentario } from './Piezas'

export default function AlAbrir({ onSeguir }) {
  const [d, setD] = useState(null)
  const [elegida, setElegida] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const seguir = useRef(onSeguir)

  useEffect(() => {
    let vivo = true
    pedirTurno(null, 8000).then(r => {
      if (!vivo) return
      if (r.ok && r.turno?.tareas.length) setD(r); else seguir.current()
    })
    return () => { vivo = false }
  }, [])

  if (!d) return <div className="pv-vidrio cj-espera">Caja abierta. Preparando tus tareas…</div>

  const empezar = async () => {
    setGuardando(true)
    await Promise.all([
      elegida && pedirTurno({ accion: 'elegir', id: elegida }, 8000),
      d.mensaje && pedir('/api/jarvis/revision', { accion: 'leido', id: d.mensaje.id }, 8000),
    ])
    onSeguir()
  }
  const falta = d.ideas.length > 0 && !elegida
  return (
    <div className="tn">
      <section className="pv-vidrio cj-ta" style={{ maxWidth: 820, margin: '0 auto' }}>
        {d.mensaje && <div className="tn-no"><MessageCircle size={22} aria-hidden /><div><small>Te contestaron tu cierre anterior</small>{textoComentario(d.mensaje)}</div></div>}
        <h2>Lo de hoy</h2>
        {d.turno.tareas.map(t => <Tarea key={t.id} t={t} />)}
        {d.ideas.length > 0 && <><h2 style={{ marginTop: 8 }}>Y una que elijas tú</h2><Elegir ideas={d.ideas} valor={elegida} onElegir={setElegida} disabled={guardando} /></>}
        <button type="button" className="pv-btn pv-cobrar" disabled={falta || guardando} onClick={empezar}>{guardando ? 'Un momento…' : falta ? 'Elige una para empezar' : 'Empezar mi turno'}</button>
      </section>
    </div>
  )
}
