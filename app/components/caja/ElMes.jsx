'use client'
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { Espera, diaCorto, nombreCorto, pesos } from './Piezas'

// También lo usa Reportes, en Control.
export const RENGLON = {
  registrado: ['Retiros registrados', 'Con el botón Sacar dinero', '#0b6e4f'],
  retiro: ['Retiros sin registrar', 'Salieron como faltante', '#c1553a'],
  domicilio: ['Domicilios cobrados aparte', 'Ese efectivo no entró a la caja', '#3b5f8c'],
  nomina: ['Nómina', 'Pagada con dinero de la caja', '#7a4a8c'],
  gasto: ['Gastos y otros pagos', 'Repartidor, banco, tienda', '#4f6b3a'],
  duda: ['Motivo poco claro', 'Vale la pena preguntar', '#c98a1c'],
  falta: ['Faltó de verdad', 'Nadie supo por qué', '#a3241b'],
}
const PAGAN = [['transferencia', 'Transferencia', '#3b5f8c'], ['terminal', 'Terminal', '#7a4a8c'], ['efectivo', 'Efectivo', '#0b6e4f']]
const CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const LARGO = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

export default function ElMes({ datos: m, error, enCurso, onReintentar }) {
  const [ver, setVer] = useState(null)
  if (!m) return <Espera error={error} onReintentar={onReintentar} />
  // Los gastos solo salen si los hubo; lo demás siempre, aunque sea cero.
  const filas = m.renglones.filter(r => r.total || r.k !== 'gasto')
  const mayor = Math.max(1, ...filas.map(r => r.total))
  const de = k => m.renglones.find(r => r.k === k)
  const duda = de('duda')
  const cobrado = m.efectivo + m.transferencia + m.terminal
  const pct = n => (cobrado ? Math.round(n / cobrado * 100) : 0)
  const fuertes = [...m.semana].sort((a, b) => b.promedio - a.promedio).slice(0, 2).filter(d => d.promedio > 0)
  const tope = Math.max(1, ...m.semana.map(d => d.promedio))
  const abierto = ver && de(ver)
  return (
    <div className="pv-entra cj-col">
      <div className="cj-dos">
        <section className="pv-vidrio cj-ta">
          <div><h2>A dónde se fue el efectivo</h2><p className="cj-su">Toca un renglón para ver cada salida. Se acomoda por el motivo que escribieron.</p></div>
          <div>
            {filas.map(r => {
              const [n, s, c] = RENGLON[r.k]
              return (
                <button key={r.k} type="button" className="cj-ba" style={{ '--c': c }} disabled={!r.lista.length} onClick={() => setVer(r.k)}>
                  <span>{n}<small>{s}</small></span>
                  <span className="cj-riel"><i style={{ width: `${r.total / mayor * 100}%`, minWidth: r.total ? 4 : 0 }} /></span>
                  <strong>{pesos(r.total)}</strong>
                  <ChevronRight size={20} aria-hidden style={{ opacity: r.lista.length ? 1 : 0 }} />
                </button>
              )
            })}
          </div>
        </section>
        <section className="pv-vidrio cj-ta cj-falto">
          <div><h2>Faltó de verdad</h2><p className="cj-su">En {m.turnos} {m.turnos === 1 ? 'turno' : 'turnos'} del mes</p></div>
          <div className="cj-gran tabular-nums">{pesos(de('falta').total)}</div>
          {duda.total > 0 && <div className="cj-deja poco"><div>Pregunta por {pesos(duda.total)}<small>{duda.lista.length === 1 ? 'Una salida' : `${duda.lista.length} salidas`} con motivo poco claro</small></div></div>}
          <div>
            <div className="cj-li"><span>Empezó el mes con</span><span>{pesos(m.empezo)}</span></div>
            {m.sobro > 0 && <div className="cj-li"><span>Sobró al contar</span><span>{pesos(m.sobro)}</span></div>}
            {Math.abs(m.sinExplicar) >= 1 && <div className="cj-li"><span>Los registros no explican<small>Cobros o retiros que no coinciden con los conteos</small></span><span>{pesos(Math.abs(m.sinExplicar))}</span></div>}
            <div className="cj-li"><span>{enCurso ? 'Hoy debe haber' : 'Terminó con'}</span><span>{pesos(m.saldo)}</span></div>
          </div>
        </section>
      </div>

      <div className="cj-par">
        <section className="pv-vidrio cj-ta">
          <div><h2>Cómo te pagan</h2><p className="cj-su">{cobrado ? `De cada $100 cobrados, $${pct(m.efectivo)} llegan en efectivo.` : 'Todavía no hay cobros este mes.'}</p></div>
          {cobrado > 0 && <div className="cj-pagan" aria-hidden>{PAGAN.filter(([k]) => m[k] > 0).map(([k, , c]) => <i key={k} style={{ flexGrow: m[k], background: c }} />)}</div>}
          <div className="cj-ley">{PAGAN.map(([k, n, c]) => <div key={k} style={{ '--c': c }}>{n}<b>{pesos(Math.round(m[k]))}</b>{pct(m[k])}%</div>)}</div>
        </section>
        <section className="pv-vidrio cj-ta">
          <div><h2>Qué días entra más efectivo</h2><p className="cj-su">{fuertes.length === 2 ? `${LARGO[fuertes[0].dia]} y ${LARGO[fuertes[1].dia].toLowerCase()} son buenos días para retirar. ` : ''}Promedio por día de los últimos tres meses.</p></div>
          <div className="cj-sem">
            {m.semana.map(d => <div key={d.dia} className={fuertes.some(f => f.dia === d.dia) ? 'fuerte' : ''}>{pesos(d.promedio)}<i style={{ height: `${d.promedio / tope * 72}%` }} />{CORTO[d.dia]}</div>)}
          </div>
        </section>
      </div>

      {abierto && (
        <Ventana titulo={RENGLON[ver][0]} onCerrar={() => setVer(null)}>
          <div className="ct-ficha">
            <div className="cj-pie"><h2 className="ct-h2">{RENGLON[ver][0]}</h2><Cerrar onClick={() => setVer(null)} /></div>
            <div className="cj-gran cj-m tabular-nums">{pesos(abierto.total)}</div>
            <div className="cj-lista">
              {abierto.lista.map((s, i) => (
                <div key={i} className="cj-li">
                  <span>{s.motivo?.trim() || 'Sin motivo'}<small>{diaCorto(s.fecha)}{s.quien ? `, ${s.al === 'corte' ? 'corte' : 'apertura'} de ${nombreCorto(s.quien)}` : ''}</small></span>
                  <span>{pesos(s.monto)}</span>
                </div>
              ))}
            </div>
          </div>
        </Ventana>
      )}
    </div>
  )
}
