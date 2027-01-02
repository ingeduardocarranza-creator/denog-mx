'use client'
// La sección de Chapo para el colaborador: su lista del turno, con el avance al
// momento, y cómo va su semana.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import ChapoOrbe from '../ChapoOrbe'
import { MessageCircle } from 'lucide-react'
import { PanelConfirmar } from '@/app/admin/jarvis/EnTienda'
import { Elegir, Falla, Hacer, Tarea, pedir, pedirTurno, textoComentario } from './Piezas'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const diaDe = f => DIAS[new Date(`${f}T12:00:00Z`).getUTCDay()]

export default function MiTurno({ nombre, tarjeta, children }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [clientes, setClientes] = useState(null) // null = lista cerrada
  const [eligiendo, setEligiendo] = useState(false)

  const cargar = useCallback(async () => {
    const r = await pedirTurno()
    if (r.ok) { setD(r); setError('') } else setError(r.mensaje || 'No se pudo cargar')
  }, [])
  useEffect(() => {
    const ver = () => { if (!document.hidden) cargar() }
    ver()
    const t = setInterval(ver, 30000)
    document.addEventListener('visibilitychange', ver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ver) }
  }, [cargar])

  const verClientes = async () => {
    const r = await pedir('/api/jarvis/seguimiento', null, 15000)
    if (r.ok) setClientes(r); else setError(r.mensaje || 'No se pudo cargar')
  }
  const elegir = async id => {
    setEligiendo(true)
    const r = await pedirTurno({ accion: 'elegir', id })
    setEligiendo(false)
    if (r.ok) cargar(); else setError(r.mensaje)
  }
  const leido = async () => { await pedir('/api/jarvis/revision', { accion: 'leido', id: d.mensaje.id }); cargar() }

  const tareas = d?.turno?.tareas || []
  const hechas = tareas.filter(t => t.hecha).length
  const titulo = !d ? `Hola, ${nombre}` : !d.turno ? 'Aún no abres tu caja' : !tareas.length ? 'Tu turno está abierto' : hechas === tareas.length ? '¡Terminaste todo!' : `Llevas ${hechas} de ${tareas.length}`
  const sub = !d ? 'Cargando tu turno…' : !d.turno ? 'Tus tareas salen al abrirla.' : !tareas.length ? 'No hay tareas en tu lista.' : hechas === tareas.length ? 'Ya puedes cerrar tranquilo.' : 'Empieza por la primera. Lo demás puede esperar.'
  return (
    <div className="pv tn">
      <div className="pv-marco">
        <header className="pv-vidrio pv-cab"><div className="tn-cab"><ChapoOrbe tamano={88} trabajando={false} /><div><h1>{titulo}</h1><p>{sub}</p></div></div></header>
        <Falla>{error}</Falla>
        <div className="tn-dos">
          <div className="tn-col">
            {d?.mensaje && (
              <section className="pv-vidrio cj-ta"><div className="tn-no"><MessageCircle size={22} aria-hidden /><div><small>Te contestaron tu cierre</small>{textoComentario(d.mensaje)}</div></div><button type="button" className="pv-claro" onClick={leido}>Entendido</button></section>
            )}
            {d && !d.turno && <section className="pv-vidrio cj-ta"><Link className="pv-btn pv-cobrar" href="/pos/caja">Abrir mi caja</Link></section>}
            {d?.turno && (
              <section className="pv-vidrio cj-ta">
                {tareas.map(t => (
                  <Tarea key={t.id} t={t} barra>
                    {t.hecha ? null : t.verif === 'seguimientos' && clientes ? (
                      clientes.clientes.length
                        ? <PanelConfirmar key={clientes.clientes[0].cliente_id} seguim={clientes} tarjeta={tarjeta} meta={t.meta} restan={t.meta - t.actual} alTerminar={() => Promise.all([verClientes(), cargar()])} />
                        : <p className="cj-su">Ya no quedan clientes por confirmar.</p>
                    ) : <Hacer t={t} onTurno={r => setD(x => ({ ...x, turno: r.turno }))} onClientes={verClientes} />}
                  </Tarea>
                ))}
                {d.ideas.length > 0 && <><h2 style={{ marginTop: 8 }}>Elige una más, la que tú quieras</h2><Elegir ideas={d.ideas} onElegir={elegir} disabled={eligiendo} /></>}
                <Link className="pv-btn pv-cobrar" href="/pos/caja">Ir a mi caja</Link>
              </section>
            )}
          </div>
          <div className="tn-col">
            {d?.semana?.length > 0 && (
              <section className="pv-vidrio cj-ta"><h2>Tu semana</h2>
                {d.semana.map(s => <div key={s.fecha}><div className="cj-re" style={{ padding: '4px 0', border: 0 }}><span>{diaDe(s.fecha)}</span><b>{s.hechas} de {s.total}</b></div><div className="tn-pts">{Array.from({ length: s.total }, (_, i) => <i key={i} className={i < s.hechas ? 's' : ''} />)}</div></div>)}
              </section>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
