'use client'
// Resumen del turno, antes de contar el dinero: qué faltó y por qué. Nunca
// impide cerrar la caja: si no carga o no se guarda, se sigue al corte.
import { useEffect, useRef, useState } from 'react'
import { Check, Lock } from 'lucide-react'
import { MOTIVOS } from '@/lib/jarvis/motivos'
import { Falla, Hacer, Tarea, pedir, pedirTurno } from './Piezas'

export default function AlCerrar({ onSeguir, onCancelar }) {
  const [turno, setTurno] = useState(null)
  const [motivos, setMotivos] = useState({})
  const [pidieron, setPidieron] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const seguir = useRef(onSeguir)

  useEffect(() => {
    let vivo = true
    pedir('/api/jarvis/turno?cierre=1', null, 8000).then(r => {
      if (!vivo) return
      if (!r.ok || !r.turno?.tareas.length) return seguir.current()
      setTurno(r.turno)
      setPidieron(r.turno.pidieron || '')
      setMotivos(Object.fromEntries(r.turno.tareas.filter(t => t.motivo).map(t => [t.id, t.motivo])))
    })
    return () => { vivo = false }
  }, [])

  if (!turno) return <div className="pv-vidrio cj-espera">Revisando cómo quedó tu turno…</div>

  const hechas = turno.tareas.filter(t => t.hecha)
  const faltan = turno.tareas.filter(t => !t.hecha)
  const sinMotivo = faltan.filter(t => !motivos[t.id]).length
  const guardar = async () => {
    setGuardando(true); setError('')
    const r = await pedirTurno({ accion: 'cerrar', motivos, pidieron }, 8000)
    setGuardando(false)
    if (r.ok) onSeguir(); else setError(r.mensaje || 'No se pudo guardar el resumen')
  }
  return (
    <div className="tn tn-dos">
      <section className="pv-vidrio cj-ta">
        {faltan.length ? <h2>{faltan.length === 1 ? 'Te faltó 1' : `Te faltaron ${faltan.length}`}</h2>
          : <div className="cj-bien"><Check size={22} aria-hidden /> Hiciste todo. Hoy no dejas nada pendiente.</div>}
        {faltan.map(t => (
          <Tarea key={t.id} t={t}>
            <div className="tn-ancho tn-mot">
              ¿Qué pasó?
              <div className="tn-chs" role="group" aria-label={`Qué pasó con: ${t.titulo}`}>
                {MOTIVOS.map(m => <button key={m.v} type="button" className="tn-ch" aria-pressed={motivos[t.id] === m.v} onClick={() => setMotivos(x => ({ ...x, [t.id]: m.v }))}>{m.t}</button>)}
              </div>
              <div className="tn-chs"><Hacer t={t} etiqueta="Mejor la hago ahorita" onTurno={r => setTurno(r.turno)} /></div>
            </div>
          </Tarea>
        ))}
        <label className="tn-et">¿Qué te pidieron y no había?
          <input className="tn-tx" placeholder="Por ejemplo: cargador tipo C" maxLength={500} value={pidieron} onChange={e => setPidieron(e.target.value)} />
        </label>
        <Falla>{error}</Falla>
        <button type="button" className="pv-btn pv-cobrar" disabled={guardando || sinMotivo > 0} onClick={guardar}>
          {guardando ? 'Guardando…' : sinMotivo ? `Falta decir qué pasó con ${sinMotivo}` : <><Lock size={19} aria-hidden /> Seguir al corte de caja</>}
        </button>
        {error && <button type="button" className="pv-claro" onClick={onSeguir}>Seguir al corte de todos modos</button>}
        <button type="button" className="pv-claro" onClick={onCancelar}>Todavía no cierro</button>
      </section>
      <aside className="pv-vidrio cj-ta">
        <div className="tn-gr"><b>{hechas.length}</b> de {turno.tareas.length} hechas</div>
        <div className="tn-pts">{turno.tareas.map((t, i) => <i key={t.id} className={i < hechas.length ? 's' : ''} />)}</div>
        {hechas.map(t => <div key={t.id} className="tn-li tn-ok"><Check size={21} aria-hidden /><div>{t.titulo}</div></div>)}
      </aside>
    </div>
  )
}
