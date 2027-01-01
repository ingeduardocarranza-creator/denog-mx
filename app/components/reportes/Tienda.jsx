'use client'
import { useState } from 'react'
import Link from 'next/link'
import { nombreCorto } from '@/app/components/caja/Piezas'
import { agrupar, porciento, sumar } from '@/lib/reportes/dinero'
import { Barras, COLOR, Tarjeta, Tickets, cuantos, pesos, piezas } from './Piezas'

const medir = v => ({ total: v.importe, piezas: v.piezas, ganancia: v.ganancia })

export default function Tienda({ g, hoy, onCosto }) {
  const l = g.ventas
  const aparte = g.tiendaSinArticulos >= 1 ? `Aparte entraron ${pesos(g.tiendaSinArticulos)} sin artículos, como los anticipos de apartados.` : ''
  if (!l.length) return <Tarjeta titulo="No hubo ventas de tienda" nota={aparte || 'Cambia las fechas para ver otro periodo.'} />

  const total = sumar(l, v => v.importe)
  const tickets = [...porTicket(l, v => v.ticket)].map(([id, x]) => ({
    id, fecha: x[0].fecha, sello: x[0].metodo || 'Sin pago ligado', titulo: `Atendió ${nombreCorto(x[0].quien)}`,
    renglones: x, total: sumar(x, v => v.importe), pie: x.some(v => v.manual) ? 'Con venta por monto' : piezas(sumar(x, v => v.piezas)),
  })).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const sinCosto = l.filter(v => v.ganancia === null), conCosto = l.filter(v => v.ganancia !== null)
  const ganancia = sumar(l, v => v.ganancia)
  const productos = agrupar(l, v => v.nombre, medir), categorias = agrupar(l, v => v.categoria, medir), gente = agrupar(l, v => nombreCorto(v.quien), medir)
  const ventasDe = n => new Set(l.filter(v => nombreCorto(v.quien) === n).map(v => v.ticket)).size
  const resurtir = [...new Map(l.filter(v => v.stock !== null && v.stock < 3).map(v => [v.nombre, v.stock]))].sort((a, b) => a[1] - b[1])
  return (
    <div className="pv-entra cj-col">
      <Tarjeta titulo="Vendido en tienda" nota={`${cuantos(tickets.length, 'venta', 'ventas')} en el mostrador. ${aparte}`}>
        <div className="cj-gran cj-m">{pesos(total)}</div>
        <div className="rp-cua">
          <div className="ve">Ganancia<b>{pesos(ganancia)}</b>{porciento(ganancia, sumar(conCosto, v => v.importe))}% de lo vendido{sinCosto.length > 0 && ' con costo'}</div>
          <div>Compra promedio<b>{pesos(total / tickets.length)}</b>por venta</div>
          <div>Artículos<b>{sumar(l, v => v.piezas)}</b>piezas</div>
          <div>Vendió más<b>{gente[0].nombre}</b>{pesos(gente[0].total)}</div>
        </div>
      </Tarjeta>
      {sinCosto.length > 0 && <SinCosto ventas={sinCosto} onCosto={onCosto} />}
      <div className="cj-par cj-suelto">
        <Tarjeta titulo="Lo que más se vendió"><Barras color={COLOR.tienda} filas={productos.map(x => ({ ...x, nota: `${piezas(x.piezas)}, ganancia ${pesos(x.ganancia)}` }))} /></Tarjeta>
        <div className="cj-col">
          <Tarjeta titulo="Por categoría"><Barras tope={6} filas={categorias.map(x => ({ ...x, nota: `${piezas(x.piezas)}, ${porciento(x.total, total)}%` }))} /></Tarjeta>
          <Tarjeta titulo="Quién vendió"><Barras filas={gente.map(x => ({ ...x, nota: cuantos(ventasDe(x.nombre), 'venta', 'ventas') }))} /></Tarjeta>
        </div>
      </div>
      {resurtir.length > 0 && (
        <Tarjeta titulo="Por resurtir" nota="De lo que se vendió en estas fechas, hoy quedan menos de 3.">
          <Resurtir lista={resurtir} />
          <div><Link href="/admin/catalogo#analisis" className="pv-claro">Ver todo en Qué comprar</Link></div>
        </Tarjeta>
      )}
      <Tarjeta titulo="Tickets de venta" nota={`${cuantos(tickets.length, 'venta', 'ventas')}, la más reciente primero`}><Tickets tickets={tickets} hoy={hoy} /></Tarjeta>
    </div>
  )
}

function porTicket(l, f) {
  const m = new Map()
  for (const x of l) { const k = f(x); if (m.has(k)) m.get(k).push(x); else m.set(k, [x]) }
  return m
}

function Resurtir({ lista }) {
  const [todos, setTodos] = useState(false)
  return (
    <div className="cj-chips">
      {(todos ? lista : lista.slice(0, 12)).map(([n, s]) => <span key={n} className={`cj-sello rp-largo ${s > 0 ? '' : 'ojo'}`}>{n}, {s > 0 ? `${s === 1 ? 'queda' : 'quedan'} ${s}` : 'agotado'}</span>)}
      {lista.length > 12 && <button type="button" className="rp-liga" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `y ${lista.length - 12} más`}</button>}
    </div>
  )
}

function SinCosto({ ventas, onCosto }) {
  const [costos, setCostos] = useState({})
  const [todas, setTodas] = useState(false)
  const [guardando, setGuardando] = useState(null)
  const guardar = async (e, v) => {
    e.preventDefault()
    setGuardando(v.id)
    await onCosto(v.id, Number(costos[v.id]))
    setGuardando(null)
  }
  return (
    <Tarjeta titulo={`Falta el costo de ${cuantos(ventas.length, 'venta', 'ventas')}`} nota="Escríbelo para que la ganancia quede exacta.">
      {(todas ? ventas : ventas.slice(0, 5)).map(v => (
        <form key={v.id} className="cj-pen" onSubmit={e => guardar(e, v)}>
          <div><b>{v.nombre}</b><span className="cj-su">{v.piezas > 1 ? `${v.piezas} piezas en ${pesos(v.importe)}. Pon el costo de cada una` : `Se vendió en ${pesos(v.importe)}`}</span></div>
          <input className="rp-din" type="number" inputMode="decimal" step="0.01" min="0" required placeholder="Costo" aria-label={`Costo de ${v.nombre}`} value={costos[v.id] ?? ''} onChange={e => setCostos({ ...costos, [v.id]: e.target.value })} />
          <button className="pv-claro" disabled={!costos[v.id] || guardando !== null}>{guardando === v.id ? 'Guardando' : 'Guardar'}</button>
        </form>
      ))}
      {ventas.length > 5 && <button type="button" className="pv-claro rp-mas" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver las ${ventas.length}`}</button>}
    </Tarjeta>
  )
}
