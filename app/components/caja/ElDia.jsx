'use client'
import { Banknote, Check, CreditCard, Landmark } from 'lucide-react'
import { CAMBIO } from '@/lib/caja/motivos'
import { Espera, diaCorto, hora, nombreCorto, pesos } from './Piezas'

const METODOS = [['efectivo', 'Efectivo', Banknote, '#0b6e4f'], ['transferencia', 'Transferencia', Landmark, '#3b5f8c'], ['terminal', 'Terminal', CreditCard, '#7a4a8c']]
const VISIBLES = 3
const hayDif = n => Math.abs(n) > 0.01

function Sello({ corte }) {
  if (!corte) return <span className="cj-sello ok">En turno</span>
  if (!hayDif(corte.diferencia)) return <span className="cj-sello ok"><Check size={15} aria-hidden />Cuadró</span>
  return <span className={`cj-sello ${corte.diferencia < 0 ? 'ojo' : ''}`}>{corte.diferencia < 0 ? 'Salieron' : 'Sobraron'} {pesos(Math.abs(corte.diferencia))}</span>
}

function PorAtender({ lista, hoy, yo, ocupado, onConfirmar, onRevisar }) {
  const cuando = f => (f.slice(0, 10) === hoy ? `Hoy, ${hora(f)}` : diaCorto(f))
  const todo = [
    ...lista.retiros.map(r => {
      // Mientras siga en su turno, solo lo autoriza quien tiene la caja.
      const espera = r.autoriza?.sigue && String(r.autoriza.id) !== String(yo)
      return { id: r.id, t: `Retiro de ${pesos(r.monto)}`, d: `${cuando(r.creado_en)}, ${r.motivo || 'sin motivo'}${espera ? `. Falta que ${nombreCorto(r.autoriza.nombre)} lo autorice en el punto de venta` : ''}`, b: espera ? null : 'Confirmar', f: onConfirmar }
    }),
    ...lista.cortes.map(c => ({ id: c.id, t: `Corte de ${nombreCorto(c.nombre)}`, d: `${cuando(c.creado_en)}, ${hayDif(c.diferencia) ? `${c.diferencia < 0 ? 'salieron' : 'sobraron'} ${pesos(Math.abs(c.diferencia))}${c.motivo ? `: ${c.motivo.trim()}` : ''}` : 'cuadró'}`, b: 'Ya lo revisé', f: onRevisar })),
  ]
  return (
    <section className="pv-vidrio cj-ta">
      <h2>Por atender</h2>
      {todo.slice(0, VISIBLES).map(x => (
        <div key={x.id} className="cj-pen">
          <div><b>{x.t}</b><span className="cj-su">{x.d}</span></div>
          {x.b && <button type="button" className="pv-claro" disabled={!!ocupado} onClick={() => x.f(x.id)}>{ocupado === x.id ? 'Guardando…' : x.b}</button>}
        </div>
      ))}
      {todo.length > VISIBLES && <p className="cj-su">Y {todo.length - VISIBLES} más. Aparecen al terminar estos.</p>}
      {!todo.length && <div className="cj-bien"><Check size={21} aria-hidden /> Todo al día</div>}
    </section>
  )
}

function Turno({ t, fecha, yo, saldo, ocupado, onRevisar }) {
  const c = t.corte
  // Si el turno empezó o terminó otro día, se dice cuál.
  const h = f => (f.slice(0, 10) === fecha ? hora(f) : `${diaCorto(f)}, ${hora(f)}`)
  const nombre = nombreCorto(t.nombre)
  return (
    <div className="cj-turno">
      <div className="cj-quien">
        <span className="cj-ini" aria-hidden>{nombre.charAt(0)}</span>
        <div><b>{nombre}</b><span className="cj-su">{h(t.abrio)} a {c ? h(c.cerro) : 'ahora'}</span></div>
        <Sello corte={c} />
      </div>
      <div className="cj-tres">
        <div>Fondo inicio<b>{pesos(t.fondo)}</b></div>
        <div>Efectivo cobrado<b>{pesos(t.efectivo)}</b></div>
        <div>{c ? 'Fondo cierre' : 'En caja ahora'}<b>{pesos(c ? c.contado : saldo)}</b></div>
      </div>
      {hayDif(t.faltaAbrir) && <p className="cj-su">Al abrir {t.faltaAbrir < 0 ? 'faltaban' : 'sobraban'} {pesos(Math.abs(t.faltaAbrir))}{t.motivoAbrir ? `: ${t.motivoAbrir.trim()}` : ''}</p>}
      {c && (
        <div className="cj-pie">
          <span className="cj-su">{c.motivo ? `Motivo: ${c.motivo.trim()}` : 'Sin diferencia'}</span>
          {c.revisado ? <span className="cj-sello ok"><Check size={15} aria-hidden />Revisado</span>
            : String(c.colaborador_id) === String(yo) ? <span className="cj-su">Lo revisa otra persona</span>
            : <button type="button" className="pv-claro" disabled={!!ocupado} onClick={() => onRevisar(c.id)}>{ocupado === c.id ? 'Guardando…' : 'Marcar revisado'}</button>}
        </div>
      )}
    </div>
  )
}

export default function ElDia({ datos, error, esHoy, fecha, hoy, ocupado, onReintentar, onSacar, onConfirmar, onRevisar }) {
  if (!datos) return <Espera error={error} onReintentar={onReintentar} />
  const { dia, esAdmin, yo, porAtender } = datos
  const a = dia.abierto
  const libre = Math.max(0, Math.floor(dia.saldo - CAMBIO))
  const quien = !esHoy ? 'Así cerró el día' : a ? `${nombreCorto(a.nombre)} en turno desde ${a.abrio.slice(0, 10) === fecha ? 'las' : `el ${diaCorto(a.abrio)},`} ${hora(a.abrio)}` : 'Nadie tiene turno abierto'
  const conRetiro = esHoy && esAdmin
  return (
    <div className="pv-entra cj-col">
      <div className="cj-dos">
        <section className={`pv-vidrio cj-ta ${conRetiro ? 'cj-hero' : ''}`}>
          <div className="cj-hl">
            <div><h2>{esHoy ? 'Debe haber en caja' : 'Quedó en caja'}</h2><p className="cj-su">{quien}</p></div>
            <div className="cj-gran tabular-nums">{pesos(dia.saldo)}</div>
            <div className="cj-ec">
              <div>Empezó con<b>{pesos(dia.empezo)}</b></div><i aria-hidden>+</i>
              <div className="mas">Entró<b>{pesos(dia.efectivo)}</b></div><i aria-hidden>{dia.salio < 0 ? '+' : '−'}</i>
              <div className={dia.salio < 0 ? 'mas' : 'men'}>{dia.salio < 0 ? 'Sobró' : 'Salió'}<b>{pesos(Math.abs(dia.salio))}</b></div>
            </div>
          </div>
          {conRetiro && (libre > 0 ? (
            <div className="cj-deja">
              <div>Puedes retirar<b>{pesos(libre)}</b><small>y dejas {pesos(dia.saldo - libre)} para dar cambio</small></div>
              <button type="button" className="pv-btn" onClick={() => onSacar(libre)}>Retirar {pesos(libre)}</button>
            </div>
          ) : <div className="cj-deja poco"><div>Hay poco cambio<small>Conviene tener al menos {pesos(CAMBIO)} en la caja.</small></div></div>)}
        </section>
        <PorAtender lista={porAtender} hoy={hoy} yo={yo} ocupado={ocupado} onConfirmar={onConfirmar} onRevisar={onRevisar} />
      </div>

      <div className="cj-me">
        {METODOS.map(([k, n, Icono, c]) => (
          <section key={k} className="pv-vidrio" style={{ '--c': c }}>
            <span className="cj-pi"><Icono size={22} aria-hidden /></span>
            <div><span className="cj-su">{n}</span><b>{pesos(dia[k])}</b></div>
          </section>
        ))}
      </div>

      <div className={esAdmin ? 'cj-dos cj-suelto' : ''}>
        <section className="pv-vidrio cj-ta">
          <h2>Turnos</h2>
          {dia.turnos.map(t => <Turno key={t.id} t={t} fecha={fecha} yo={yo} saldo={dia.saldo} ocupado={ocupado} onRevisar={onRevisar} />)}
          {!dia.turnos.length && <p className="cj-su">{esHoy ? 'Todavía no se abre ningún turno hoy.' : 'No hubo turnos este día.'}</p>}
        </section>
        {esAdmin && (
          <section className="pv-vidrio cj-ta">
            <h2>Retiros del día</h2>
            <div>
              {dia.retiros.map(r => (
                <div key={r.id} className="cj-re">
                  <div><b>{pesos(r.monto)}</b><div className="cj-su">{r.motivo || 'Sin motivo'}, {hora(r.creado_en)}</div></div>
                  <span className={`cj-sello ${r.estado === 'confirmado' ? 'ok' : 'ojo'}`}>{r.estado === 'confirmado' ? 'Confirmado' : 'Por autorizar'}</span>
                </div>
              ))}
              {!dia.retiros.length && <p className="cj-su">No se registraron retiros.</p>}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
