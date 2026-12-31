'use client'
import { useState, useMemo } from 'react'
import ProductoFoto from '@/app/components/pos/ProductoFoto'
import { fmt, card, input } from './piezas'
import './historial-apartados.css'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
// Con año siempre: en el historial conviven años distintos.
const fecha = (f) => { const [a, m, d] = String(f || '').slice(0, 10).split('-').map(Number); return a ? `${d} ${MESES[m - 1].slice(0, 3)} ${a}` : 'Sin fecha' }
const salida = (a) => a.entregado_en || a.liberado_en || a.creado_en

// Historial de apartados: lo que ya se entregó o regresó a la tienda, con
// cada pago y su método. Es solo para consultar, aquí no se cambia nada.
export default function HistorialApartados({ lista }) {
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todos')

  const meses = useMemo(() => {
    const q = busqueda.trim().toLowerCase(), m = new Map()
    const visibles = (lista || [])
      .filter(a => filtro === 'todos' || a.estado === filtro)
      .filter(a => !q || `${a.cliente_nombre} ${a.nombre_producto}`.toLowerCase().includes(q))
      .sort((a, b) => String(salida(b)).localeCompare(String(salida(a))))
    for (const a of visibles) {
      const k = String(salida(a)).slice(0, 7)
      m.set(k, [...(m.get(k) || []), a])
    }
    return [...m]
  }, [lista, busqueda, filtro])

  if (!lista) return <div style={{ ...card, padding: 34, textAlign: 'center', color: 'var(--w60)', fontSize: 14 }}>Cargando…</div>
  const n = (e) => lista.filter(a => a.estado === e).length

  return (
    <div className="ha">
      <div className="ha-barra">
        <input placeholder="Buscar por cliente o artículo…" value={busqueda} onChange={e => setBusqueda(e.target.value)} style={{ ...input, flex: '1 1 240px', minWidth: 0, fontSize: 14 }} />
        <div className="ha-filtros">
          {[['todos', 'Todos', lista.length], ['entregado', 'Entregados', n('entregado')], ['liberado', 'Regresados', n('liberado')]].map(([v, t, c]) => (
            <button key={v} type="button" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>{t} <span>{c}</span></button>
          ))}
        </div>
      </div>

      {!meses.length && <div style={{ ...card, padding: 44, textAlign: 'center', color: 'var(--w60)', fontSize: 14 }}>{lista.length ? 'Nada coincide con tu búsqueda' : 'Todavía no hay apartados entregados ni regresados'}</div>}

      {meses.map(([k, items]) => (
        <section key={k}>
          <h3>{MESES[Number(k.slice(5)) - 1]} {k.slice(0, 4)}</h3>
          <div className="ha-lista">
            {items.map(a => {
              const entregado = a.estado === 'entregado'
              return (
                <article key={a.id} style={card} className="ha-item">
                  <div className="ha-cab">
                    <ProductoFoto imagenUrl={a.imagen_url} categoria={a.categoria} size={64} />
                    <div className="ha-texto">
                      <strong>{a.cliente_nombre || 'Sin nombre'}</strong>
                      <div>{a.nombre_producto}{a.cantidad > 1 && ` ×${a.cantidad}`}</div>
                    </div>
                    <span className="ha-estado" data-estado={a.estado}>{entregado ? 'Entregado' : 'Regresó a tienda'}<b>{fecha(salida(a))}</b></span>
                  </div>
                  <div className="ha-pagos">
                    <div className="ha-pago ha-apartado"><span>{fecha(a.creado_en)}</span><span>Se apartó</span><span /><b>{fmt(a.total)}</b></div>
                    {a.anticipos.map(p => (
                      <div key={p.id} className="ha-pago">
                        <span>{fecha(p.creado_en)}</span>
                        <span>{p.tipo === 'Venta Liquidación' ? 'Pago final' : 'Abono'}</span>
                        <span className="ha-metodo">{p.metodo || 'Sin método'}</span>
                        <b>{fmt(p.monto)}</b>
                      </div>
                    ))}
                    <div className="ha-total">
                      <span>{!a.anticipos.length ? 'No dejó dinero' : entregado ? 'Total pagado' : 'Se quedó como utilidad'}</span>
                      <b>{fmt(a.anticipado)}</b>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
