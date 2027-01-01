'use client'
// Cómo le fue a una entrega completa. No obedece al periodo: una entrega se
// cobra durante semanas y no cabe en un rango de fechas.
import { useState } from 'react'
import { Search } from 'lucide-react'
import { Espera, diaCorto } from '@/app/components/caja/Piezas'
import { nombreEntrega } from '@/app/components/pedidos/Piezas'
import { agrupar, categoria, cuenta, porciento, resumenEntrega, sumar } from '@/lib/reportes/dinero'
import { Barras, Bien, Columnas, Tarjeta, cuantos, pesos } from './Piezas'

const medir = p => ({ total: p.precio_venta, utilidad: p.utilidad })
const plano = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function Entregas({ historia, entregas, id, datos, error, onElegir, onReintentar }) {
  const recientes = historia?.ok ? historia.entregas : []
  const otras = entregas.filter(e => !recientes.some(r => r.id === e.id))
  return (
    <div className="cj-col">
      <div className="rp-ents">
        {recientes.map(e => (
          <button key={e.id} type="button" aria-pressed={id === e.id} onClick={() => onElegir(e.id)}>
            <b>{diaCorto(e.fecha)} {e.fecha.slice(0, 4)}</b>{pesos(e.venta)}<br />{e.debe > 0 ? `deben ${pesos(e.debe)}` : 'liquidada'}
          </button>
        ))}
      </div>
      {otras.length > 0 && (
        <label className="rp-otra">Otra entrega
          <select value={otras.some(e => e.id === id) ? id : ''} onChange={e => e.target.value && onElegir(e.target.value)}>
            <option value="">Elige una</option>
            {otras.map(e => <option key={e.id} value={e.id}>{nombreEntrega(e)}</option>)}
          </select>
        </label>
      )}
      {historia?.ok === false && <p className="ct-error" role="alert">{historia.mensaje}</p>}
      {datos ? <Una key={id} datos={datos} /> : <Espera texto={id ? 'Cargando la entrega…' : 'Elige una entrega para ver sus números'} error={error} onReintentar={onReintentar} />}
    </div>
  )
}

function Una({ datos }) {
  const [cat, setCat] = useState('')
  const r = resumenEntrega(datos.pedidos, datos.pagos)
  const pedidos = datos.pedidos.filter(cuenta)
  const categorias = agrupar(pedidos, p => categoria(p.categoria), medir)
  const tiendas = agrupar(pedidos, p => categoria(p.lugar_compra, 'Sin tienda'), medir)
  const dias = agrupar(pedidos, p => p.fecha_compra || '', medir).sort((a, b) => (a.nombre || '9').localeCompare(b.nombre || '9'))
  const fuerte = Math.max(...dias.map(d => d.total))
  const miles = n => (n < 1000 ? pesos(n) : `${Math.round(n / 1000)} mil`)
  if (!pedidos.length) return <Tarjeta titulo="Esta entrega no tiene pedidos" nota="Elige otra para ver sus números." />
  const elegida = categorias.find(c => c.nombre === cat)
  // Lo que deben los clientes, no la resta: si alguien pagó de más, no tapa lo
  // que le falta a otro.
  const cobrado = r.venta > 0 ? Math.max(0, Math.min(100, (r.venta - r.debe) / r.venta * 100)) : 0
  return (
    <div className="pv-entra cj-col">
      <div className="cj-dos rp-ancho">
        <Tarjeta titulo="Vendido en la entrega" nota={`${cuantos(r.pedidos, 'pedido', 'pedidos')} de ${cuantos(r.clientes.length, 'cliente', 'clientes')}`}>
          <div className="cj-gran cj-m">{pesos(r.venta)}</div>
          <div className="rp-met" aria-hidden><i style={{ width: `${cobrado}%` }} /></div>
          <p className="cj-su">Cobrado <b>{Math.floor(cobrado)}%</b>. {r.deben ? <>Faltan <b>{pesos(r.debe)}</b> de {cuantos(r.deben, 'cliente', 'clientes')}.</> : 'Nadie debe.'}</p>
          <div className="rp-cua tres">
            <div className="ve">Ganancia<b>{pesos(r.utilidad)}</b>{porciento(r.utilidad, r.venta)}% de la venta</div>
            <div>Costo<b>{pesos(r.costo)}</b>de la mercancía</div>
            <div>Anticipos<b>{pesos(r.anticipos)}</b>de {pesos(r.cobrado)} cobrados</div>
          </div>
          <div className="rp-crece"><h3 className="cj-h3">Qué día se compró</h3>
            <Columnas datos={dias.map(d => ({ nombre: d.nombre ? diaCorto(d.nombre) : 'Sin fecha', texto: miles(d.total), valor: d.total, fuerte: d.total === fuerte }))} /></div>
        </Tarjeta>
        <QuienDebe clientes={r.clientes} deben={r.deben} />
      </div>
      <Tarjeta titulo="Ver solo una categoría">
        <div className="cj-chips">{categorias.map(c => <button key={c.nombre} type="button" className="ct-cat" aria-pressed={cat === c.nombre} onClick={() => setCat(cat === c.nombre ? '' : c.nombre)}>{c.nombre}</button>)}</div>
        {elegida && (
          <div className="rp-cua">
            <div>Vendido<b>{pesos(elegida.total)}</b>{porciento(elegida.total, r.venta)}% de la entrega</div>
            <div className="ve">Ganancia<b>{pesos(elegida.utilidad)}</b>{porciento(elegida.utilidad, elegida.total)}% de la venta</div>
            <div>Pedidos<b>{elegida.n}</b>de {cuantos(new Set(pedidos.filter(p => categoria(p.categoria) === cat).map(p => p.cliente_id)).size, 'cliente', 'clientes')}</div>
            <div>Promedio<b>{pesos(elegida.total / elegida.n)}</b>por pedido</div>
          </div>
        )}
      </Tarjeta>
      <div className="cj-par cj-suelto">
        {[['Qué se vendió', 'Por categoría', categorias], ['Dónde se compró', 'Por tienda de Estados Unidos', tiendas]].map(([t, n, l]) => (
          <Tarjeta key={t} titulo={t} nota={n}><Barras tope={6} filas={l.map(x => ({ ...x, nota: `${porciento(x.total, r.venta)}%, ganancia ${pesos(x.utilidad)}` }))} /></Tarjeta>
        ))}
      </div>
    </div>
  )
}

function QuienDebe({ clientes, deben }) {
  const [seg, setSeg] = useState(deben ? 'saldo' : 'todos')
  const [q, setQ] = useState('')
  const grupos = { saldo: clientes.filter(c => c.debe), todos: clientes, listos: clientes.filter(c => !c.debe) }
  const lista = grupos[seg].filter(c => plano(c.nombre).includes(plano(q)))
  return (
    <Tarjeta titulo="Quién debe">
      <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" placeholder="Buscar cliente" value={q} onChange={e => setQ(e.target.value)} /></label>
      <div className="cj-chips">{[['saldo', 'Con saldo'], ['listos', 'Liquidados'], ['todos', 'Todos']].map(([k, n]) => <button key={k} type="button" className="ct-cat" aria-pressed={seg === k} onClick={() => setSeg(k)}>{n} {grupos[k].length}</button>)}</div>
      <div className="rp-lis">
        {lista.map(c => (
          <div key={c.id || c.nombre} className="cj-li"><span>{c.nombre}<small>Compró {pesos(c.venta)}, pagó {pesos(c.cobrado)}</small></span>{c.debe ? <span>{pesos(c.debe)}</span> : <span className="cj-sello ok">Liquidado</span>}</div>
        ))}
        {!lista.length && (q ? <p className="cj-su">Nadie con ese nombre en este grupo.</p> : seg === 'saldo' ? <Bien>Todos pagaron</Bien> : <p className="cj-su">Nadie en este grupo.</p>)}
      </div>
      {lista.length > 1 && seg === 'saldo' && <div className="cj-li rp-suma"><span>Total</span><span>{pesos(sumar(lista, c => c.debe))}</span></div>}
    </Tarjeta>
  )
}
