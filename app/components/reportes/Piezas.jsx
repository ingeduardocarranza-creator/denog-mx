'use client'
// Piezas que comparten las cinco pestañas de Reportes.
import { useState } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { Fecha, hora, pesos as exacto } from '@/app/components/caja/Piezas'
import { finDeMes, mayuscula, nombreDia, nombreMes } from '@/lib/reportes/periodo'
import { sumar } from '@/lib/reportes/dinero'

// Sin centavos: aquí se compara, no se cobra.
export const pesos = n => exacto(Math.round(Number(n) || 0))
export const cuantos = (n, uno, varios) => `${n.toLocaleString('es-MX')} ${n === 1 ? uno : varios}`
export const piezas = n => cuantos(n, 'pieza', 'piezas')
// En una pantalla solo un reparto lleva colores: pedidos y tienda. Lo demás va
// en un tono y se compara por el largo.
export const COLOR = { pedidos: '#c1553a', tienda: '#0b6e4f', otros: '#8a7a6b' }

export function Tarjeta({ titulo, nota, clase = '', children }) {
  return (
    <section className={`pv-vidrio cj-ta ${clase}`}>
      <div><h2>{titulo}</h2>{nota && <p className="cj-su">{nota}</p>}</div>
      {children}
    </section>
  )
}

export const Bien = ({ children }) => <div className="cj-bien"><Check size={20} aria-hidden />{children}</div>

// Renglones con barra. filas = [{ nombre, nota, total }], ya ordenadas.
export function Barras({ filas, color = COLOR.otros, tope = 8 }) {
  const [todas, setTodas] = useState(false)
  const mayor = Math.max(1, ...filas.map(f => Math.abs(f.total)))
  if (!filas.length) return <p className="cj-su">Sin movimientos en estas fechas.</p>
  return (
    <div>
      {(todas ? filas : filas.slice(0, tope)).map((f, i) => (
        <div key={`${f.nombre}-${i}`} className="rp-ra">
          <span>{f.nombre}{f.nota && <small>{f.nota}</small>}</span><strong>{pesos(f.total)}</strong>
          <i aria-hidden><em style={{ width: `${Math.abs(f.total) / mayor * 100}%`, background: color }} /></i>
        </div>
      ))}
      {filas.length > tope && <button type="button" className="pv-claro rp-mas" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver los ${filas.length}`}</button>}
    </div>
  )
}

// Columnas de un solo dato. datos = [{ nombre, texto, valor, fuerte }]
export function Columnas({ datos }) {
  const mayor = Math.max(1, ...datos.map(d => d.valor))
  return (
    <div className="rp-cols rp-an">
      {datos.map(d => <div key={d.nombre} className={d.fuerte ? 'si' : ''}><b>{d.texto}</b><i aria-hidden style={{ height: `${Math.max(0, d.valor) / mayor * 76}%` }} /><span>{d.nombre}</span></div>)}
    </div>
  )
}

const MODOS = [['dia', 'Un día'], ['sem', '7 días'], ['mes', 'Mes'], ['ran', 'Fechas']]
const corta = f => `${Number(f.slice(8))} de ${nombreMes(f)}`

export function Periodo({ modo, fecha, a, z, hoy, p, onModo, onFecha, onRango, onMover }) {
  return (
    <div className="pv-vidrio rp-per">
      <div className="cj-chips" role="group" aria-label="Qué periodo ver">
        {MODOS.map(([k, n]) => <button key={k} type="button" className="ct-cat" aria-pressed={modo === k} onClick={() => onModo(k)}>{n}</button>)}
      </div>
      {modo === 'dia' && <Fecha valor={fecha} hoy={hoy} onCambiar={onFecha} />}
      {modo === 'mes' && <Fecha mes valor={fecha.slice(0, 7)} hoy={hoy.slice(0, 7)} onCambiar={m => onFecha(m === hoy.slice(0, 7) ? hoy : finDeMes(m))} />}
      {modo === 'sem' && (
        <div className="cj-fecha">
          <button type="button" aria-label="7 días antes" onClick={() => onMover(-1)}><ChevronLeft size={21} aria-hidden /></button>
          <span className="rp-7">{p.desde.slice(0, 7) === p.hasta.slice(0, 7) ? Number(p.desde.slice(8)) : corta(p.desde)} al {corta(p.hasta)}</span>
          <button type="button" aria-label="7 días después" disabled={fecha >= hoy} onClick={() => onMover(1)}><ChevronRight size={21} aria-hidden /></button>
        </div>
      )}
      {modo === 'ran' && (
        <div className="rp-fe">
          <input type="date" aria-label="Desde" max={hoy} value={a} onChange={e => e.target.value && onRango(e.target.value, z)} />a
          <input type="date" aria-label="Hasta" max={hoy} value={z} onChange={e => e.target.value && onRango(a, e.target.value)} />
        </div>
      )}
    </div>
  )
}

// Un ticket = lo que pasó con una persona en un momento, como en el mostrador.
// t = { id, fecha, sello, tono, titulo, renglones, cobros, total, pie, nota }
const CABEN = 4
function Ticket({ t }) {
  const [todo, setTodo] = useState(false)
  const sobran = t.renglones.length - CABEN
  return (
    <article className="rp-tk">
      <div className="rp-ar"><span>{hora(t.fecha)}</span><span className={`cj-sello ${t.tono || ''}`}>{t.sello}</span></div>
      <h3>{t.titulo}</h3>
      <div>
        {(todo || sobran === 1 ? t.renglones : t.renglones.slice(0, CABEN)).map((r, i) => <div key={i} className="rp-r"><span>{r.piezas > 1 && `${r.piezas} `}{r.nombre}</span><b>{pesos(r.importe)}</b></div>)}
        {sobran > 1 && <button type="button" className="rp-liga" onClick={() => setTodo(!todo)}>{todo ? 'Ver menos' : `y ${sobran} más`}</button>}
      </div>
      {t.nota && <p className="cj-su">{t.nota}</p>}
      <div className="rp-tt">
        {t.cobros?.length > 1 && t.cobros.map(([n, m]) => <div key={n} className="rp-r"><span>{n}</span><b>{pesos(m)}</b></div>)}
        <div><span className="cj-su">{t.pie}</span><b>{pesos(t.total)}</b></div>
      </div>
    </article>
  )
}

// De 12 en 12. Si son varios días, cada uno con lo que sumó.
export function Tickets({ tickets, hoy, vacio }) {
  const [ver, setVer] = useState(12)
  if (!tickets.length) return <p className="cj-su">{vacio}</p>
  const dia = t => t.fecha.slice(0, 10)
  const varios = new Set(tickets.map(dia)).size > 1
  const dias = [...new Set(tickets.slice(0, ver).map(dia))]
  return (
    <>
      {dias.map(d => (
        <div key={d} className="rp-dia">
          {varios && <div className="rp-dh"><h3>{nombreDia(d, hoy)}</h3><span>{pesos(sumar(tickets.filter(t => dia(t) === d), t => t.cuenta ?? t.total))}</span></div>}
          <div className="rp-tks">{tickets.slice(0, ver).filter(t => dia(t) === d).map(t => <Ticket key={t.id} t={t} />)}</div>
        </div>
      ))}
      {tickets.length > ver && <button type="button" className="pv-claro rp-mas" onClick={() => setVer(ver + 12)}>Ver {Math.min(12, tickets.length - ver)} más, quedan {tickets.length - ver}</button>}
    </>
  )
}

export const mesCorto = m => mayuscula(nombreMes(m).slice(0, 3))
