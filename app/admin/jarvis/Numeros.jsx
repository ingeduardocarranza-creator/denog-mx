'use client'
// La tienda contra la meta y cómo va cada colaborador.
import { useEffect, useState } from 'react'
import { Falla, pedir } from '@/app/components/turno/Piezas'
import { diaNombre, momento, pesos } from './Piezas'

export default function Numeros() {
  const [dias, setDias] = useState(14)
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let vivo = true
    pedir(`/api/jarvis/estadisticas?dias=${dias}`, null, 20000).then(r => { if (!vivo) return; if (r.ok) { setD(r); setError('') } else setError(r.mensaje || 'No se pudo cargar') })
    return () => { vivo = false }
  }, [dias])
  const rango = <div className="tn-chs ch-fil">{[7, 14, 30].map(n => <button key={n} type="button" className="tn-ch" aria-pressed={dias === n} onClick={() => setDias(n)}>{n} días</button>)}</div>
  if (!d) return <>{rango}{error ? <Falla>{error}</Falla> : <div className="pv-vidrio cj-espera">Cargando los números…</div>}</>
  const tope = Math.max(d.meta || 0, ...d.tienda.map(x => x.total), 1) * 1.08
  const conVenta = d.tienda.filter(x => x.total > 0)
  const total = d.tienda.reduce((s, x) => s + x.total, 0)
  return (
    <>
      {rango}
      <Falla>{error}</Falla>
      <section className="pv-vidrio cj-ta">
        <div><h2 className="ch-h">{d.meta ? `${conVenta.filter(x => x.total >= d.meta).length} de ${conVenta.length} días llegaron a la meta` : `Vendiste ${pesos(total)} en tienda`}</h2><span className="cj-su">Venta de tienda por día, sin encargos</span></div>
        <div className="ch-bar">
          {d.tienda.map(x => <i key={x.fecha} className={d.meta && x.total >= d.meta ? 's' : ''} style={{ height: `${x.total / tope * 100}%` }} title={`${diaNombre(x.fecha)}: ${pesos(x.total)}`} />)}
          {d.meta > 0 && <span style={{ bottom: `${d.meta / tope * 100}%` }}><em>Meta {pesos(d.meta)}</em></span>}
        </div>
        <div className="ch-ejes"><span>{diaNombre(d.tienda[0].fecha)}</span><span>Hoy</span></div>
        <div className="cj-re"><span>Total</span><b>{pesos(total)}</b></div>
      </section>
      <div className="ch-cols">
        {d.colaboradores.map(c => (
          <section key={c.usuario_id} className="pv-vidrio cj-ta">
            <div className="cj-quien"><span className="cj-ini">{c.nombre[0]}</span><div><b>{c.nombre}</b><span className="cj-su">{c.ultima_apertura ? `Abrió Chapo: ${momento(c.ultima_apertura)}` : 'No ha abierto Chapo'}</span></div></div>
            {c.cumplimiento_pct === null ? <p className="cj-su">Todavía no tiene turnos con tareas en estos días.</p> : <>
              <div className="ch-marc"><span className="cj-gran cj-m">{c.cumplimiento_pct}%</span><span>de sus tareas</span></div>
              <div className="ch-prog"><i className={c.cumplimiento_pct >= 70 ? 'v' : ''} style={{ width: `${c.cumplimiento_pct}%` }} /></div></>}
            <div>
              <div className="cj-re"><span>Vendió a su nombre</span><b>{pesos(c.vendido)}</b></div>
              <div className="cj-re"><span>Vendió la tienda en su turno</span><b>{pesos(c.vendido_en_turno)}</b></div>
              {c.puestas > 0 && <div className="cj-re"><span>Tareas que le pusiste</span><b>{c.puestas_hechas} de {c.puestas}</b></div>}
              <div className="cj-re"><span>Turnos en que abrió Chapo</span><b>{c.abrio_chapo} de {c.turnos}</b></div>
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
