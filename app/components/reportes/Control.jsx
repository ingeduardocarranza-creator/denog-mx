'use client'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { RENGLON } from '@/app/components/caja/ElMes'
import { diaCorto, hora, nombreCorto } from '@/app/components/caja/Piezas'
import { agrupar, porciento, sumar } from '@/lib/reportes/dinero'
import { Barras, Bien, Tarjeta, cuantos, pesos } from './Piezas'

export default function Control({ g, p }) {
  const de = k => g.caja.renglones.find(r => r.k === k)
  const falta = de('falta'), duda = de('duda')
  const salidas = g.caja.renglones.filter(r => !['falta', 'duda'].includes(r.k) && r.total > 0)
  const comparables = g.cortes.filter(c => c.comparable)
  const malos = comparables.filter(c => Math.abs(c.diferencia) > 0.5)
  const sueltos = g.cortes.length - comparables.length
  const sinVerificar = g.cortes.filter(c => c.sinVerificar).length
  return (
    <div className="pv-entra cj-col">
      <div className="cj-par">
        <Tarjeta titulo="Faltó de verdad" nota="Efectivo que nadie pudo explicar">
          <div className="cj-gran">{pesos(falta.total)}</div>
          {falta.lista.length > 0 && <Salidas lista={falta.lista} />}
          {duda.total > 0
            ? <div className="cj-deja poco"><div>Pregunta por {pesos(duda.total)}<small>El motivo que escribieron no es claro.</small><Salidas lista={duda.lista} /></div></div>
            : <Bien>Todas las salidas tienen motivo</Bien>}
          {Math.abs(g.caja.sinExplicar) >= 1 && <div className="cj-deja poco"><div>Los registros no explican {pesos(Math.abs(g.caja.sinExplicar))}<small>Cobros o retiros que no coinciden con los conteos.</small></div></div>}
          {malos.length > 0 && (
            <div className="cj-deja poco"><div>{cuantos(malos.length, 'corte no coincide', 'cortes no coinciden')} en efectivo
              <div>{malos.map(c => <div key={c.id} className="cj-li"><span>{nombreCorto(c.quien)}<small>{diaCorto(c.creado_en)}, {hora(c.creado_en)}. Anotó {pesos(c.anoto)} y hay cobros por {pesos(c.hay)}</small></span><span>{pesos(c.diferencia)}</span></div>)}</div>
            </div></div>
          )}
          {!malos.length && comparables.length > 0 && <Bien>{comparables.length === 1 ? 'En el corte' : `En los ${comparables.length} cortes`} el efectivo cobrado coincide</Bien>}
          {!g.cortes.length && <p className="cj-su">No hubo cortes de caja en estas fechas.</p>}
          {sueltos > 0 && <p className="cj-su">{cuantos(sueltos, 'corte no se puede', 'cortes no se pueden')} comparar porque no {sueltos === 1 ? 'guardó' : 'guardaron'} de qué hora a qué hora {sueltos === 1 ? 'fue' : 'fueron'}.</p>}
          {sinVerificar > 0 && <p className="cj-su">{cuantos(sinVerificar, 'corte cerró', 'cortes cerraron')} sin poder sumar sus cobros. Conviene revisarlos en Caja.</p>}
        </Tarjeta>
        <Tarjeta titulo="A dónde se fue el efectivo" nota="Según el motivo que escribieron al contar la caja">
          {salidas.length ? <Barras filas={[...salidas].sort((a, b) => b.total - a.total).map(r => ({ nombre: RENGLON[r.k][0], nota: cuantos(r.lista.length, 'salida', 'salidas'), total: r.total }))} /> : <Bien>No salió efectivo de la caja</Bien>}
          <div className="rp-abajo"><Link href={`/admin/caja#mes=${p.hasta.slice(0, 7)}`} className="pv-claro">Ver cada salida en Caja</Link></div>
        </Tarjeta>
      </div>

      <Tarjeta titulo="Por persona" nota="Una venta sin producto del catálogo no dice qué se vendió. Si alguien pasa de 20%, conviene preguntar."><Personas g={g} sinMotivo={[...falta.lista, ...duda.lista]} /></Tarjeta>

      <div className="cj-par cj-suelto">
        <Tarjeta titulo="Pagos cancelados" nota={g.cancelados.length ? `${cuantos(g.cancelados.length, 'pago', 'pagos')}, ${pesos(sumar(g.cancelados, c => c.monto))}` : ''}>
          {g.cancelados.length ? <div>{g.cancelados.map(c => <div key={c.id} className="cj-li"><span>{c.cliente || 'Venta sin cliente'}<small>{diaCorto(c.fecha)}{c.quien && `, canceló ${nombreCorto(c.quien)}`}</small><small>{c.motivo || 'Sin motivo'}</small></span><span>{pesos(c.monto)}</span></div>)}</div> : <Bien>Ninguno en estas fechas</Bien>}
        </Tarjeta>
        <Tarjeta titulo="Retiros registrados" nota={g.retiros.length ? `${cuantos(g.retiros.length, 'retiro', 'retiros')}, ${pesos(sumar(g.retiros, r => r.monto))}` : ''}>
          {g.retiros.length ? <div>{g.retiros.map(r => <div key={r.id} className="cj-li"><span>{r.motivo || 'Sin motivo'}<small>{diaCorto(r.fecha)}, {r.quien ? nombreCorto(r.quien) : 'sin responsable registrado'}</small></span><span>{pesos(r.monto)}</span></div>)}</div> : <p className="cj-su">Ninguno en estas fechas.</p>}
        </Tarjeta>
      </div>
    </div>
  )
}

const Salidas = ({ lista }) => <div>{lista.map((s, i) => <div key={i} className="cj-li"><span>{s.motivo?.trim() || 'Sin motivo'}<small>{diaCorto(s.fecha)}{s.quien && `, ${nombreCorto(s.quien)}`}</small></span><span>{pesos(s.monto)}</span></div>)}</div>

function Personas({ g, sinMotivo }) {
  const gente = agrupar(g.ventas, v => nombreCorto(v.quien), v => ({ total: v.importe, manual: v.manual ? v.importe : 0, descuento: v.descuento }))
  // Quien hizo cortes pero no vendió también cuenta.
  for (const c of g.cortes) { const n = nombreCorto(c.quien); if (!gente.some(x => x.nombre === n)) gente.push({ nombre: n, total: 0, manual: 0, descuento: 0 }) }
  if (!gente.length) return <p className="cj-su">Sin ventas ni cortes en estas fechas.</p>
  return (
    <div className="rp-tks">
      {gente.map(x => {
        const parte = porciento(x.manual, x.total)
        const cortes = g.cortes.filter(c => nombreCorto(c.quien) === x.nombre).length
        const falto = sumar(sinMotivo.filter(s => nombreCorto(s.quien) === x.nombre), s => s.monto)
        return (
          <article key={x.nombre} className="rp-tk">
            <div className="rp-per1"><span className="cj-ini" aria-hidden>{x.nombre[0]}</span><h3>{x.nombre}</h3>
              {x.total > 0 && (x.manual ? <span className={`cj-sello ${parte >= 20 ? 'ojo' : 'ok'}`}>{parte}% sin producto</span> : <span className="cj-sello ok"><Check size={15} aria-hidden />Todo del catálogo</span>)}</div>
            <div className="rp-r"><span>Vendió</span><b>{pesos(x.total)}</b></div>
            <div className="rp-r"><span>Sin producto del catálogo</span><b>{pesos(x.manual)}</b></div>
            {x.descuento > 0 && <div className="rp-r"><span>Descuentos</span><b>{pesos(x.descuento)}</b></div>}
            <div className="rp-r"><span>Cortes de caja</span><b>{cortes}</b></div>
            {falto > 0 && <div className="rp-r"><span>Faltantes sin motivo claro</span><b>{pesos(falto)}</b></div>}
          </article>
        )
      })}
    </div>
  )
}
