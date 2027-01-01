'use client'
import { useState } from 'react'
import { ChevronRight, TrendingDown, TrendingUp } from 'lucide-react'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { diaCorto, nombreCorto } from '@/app/components/caja/Piezas'
import { finDeMes, mayuscula, nombreDia, nombreMes, rango } from '@/lib/reportes/periodo'
import { porciento, sumar } from '@/lib/reportes/dinero'
import { Barras, Bien, COLOR, Columnas, Tarjeta, cuantos, mesCorto, pesos } from './Piezas'

const sumaDia = d => d.pedidos + d.tienda + d.otros

export default function Resumen({ g, p, modo, hoy, historia, onIr, onDia, onMes }) {
  return (
    <div className="pv-entra cj-col">
      <div className="cj-dos">
        <Entro g={g} p={p} modo={modo} onIr={onIr} />
        <PorRevisar g={g} p={p} historia={historia} onIr={onIr} />
      </div>
      <DiaPorDia g={g} p={p} hoy={hoy} onDia={onDia} onMes={onMes} />
      {historia?.ok === false && <p className="ct-error" role="alert">{historia.mensaje}</p>}
      {historia?.ok && <div className="cj-par"><Margen entregas={historia.entregas} /><Meses meses={historia.meses} hoy={hoy} /></div>}
    </div>
  )
}

function Entro({ g, p, modo, onIr }) {
  const i = g.ingresos
  const pedidos = i.entregas + i.anticipos + i.envios
  const ganancia = sumar(g.ventas, v => v.ganancia)
  const x = p.antes ? g.total - g.antes : 0
  const Flecha = x < 0 ? TrendingDown : TrendingUp
  const metodos = Object.entries(g.porMetodo).map(([nombre, total]) => ({ nombre, total })).filter(m => m.total).sort((a, b) => b.total - a.total)
  return (
    <Tarjeta titulo={modo === 'mes' ? `Entró en ${nombreMes(p.desde)}` : 'Entró'} nota="Todo lo cobrado, pedidos y tienda">
      <div className="cj-gran">{pesos(g.total)}</div>
      {p.antes && (g.antes > 0 || g.total > 0) && (
        <div className={`rp-sube ${x < 0 ? 'baja' : ''}`}>
          {Math.round(x) === 0 ? `Igual que ${p.antes.nombre}` : <><Flecha size={18} aria-hidden />{pesos(Math.abs(x))} {x < 0 ? 'menos' : 'más'} que {p.antes.nombre}</>}
        </div>
      )}
      {g.total > 0 && (
        <div className="rp-pal" aria-hidden>
          {[['pedidos', pedidos], ['tienda', i.tienda], ['otros', i.otros]].map(([k, v]) => v > 0 && <i key={k} style={{ flexGrow: v, background: COLOR[k] }} />)}
        </div>
      )}
      <div className="rp-neg">
        <button type="button" onClick={() => onIr('ped')}>
          <span><i style={{ background: COLOR.pedidos }} />Pedidos<ChevronRight size={19} aria-hidden /></span><b>{pesos(pedidos)}</b>
          <small>{porciento(pedidos, g.total)}%, anticipos {pesos(i.anticipos)}</small>
        </button>
        <button type="button" onClick={() => onIr('tie')}>
          <span><i style={{ background: COLOR.tienda }} />Tienda<ChevronRight size={19} aria-hidden /></span><b>{pesos(i.tienda)}</b>
          <small>{porciento(i.tienda, g.total)}%, ganancia {pesos(ganancia)}</small>
        </button>
      </div>
      {i.otros > 0 && <div className="cj-deja poco"><div>{pesos(i.otros)} sin clasificar<small>Cobros que no son de un pedido ni de la tienda. Salen en el Excel.</small></div></div>}
      {metodos.length > 0 && <div><h3 className="cj-h3">Cómo te pagaron</h3><Barras filas={metodos} /></div>}
    </Tarjeta>
  )
}

const Pendiente = ({ titulo, nota, boton = 'Ver', onClick }) => (
  <div className="cj-pen"><div><b>{titulo}</b><span className="cj-su">{nota}</span></div><button type="button" className="pv-claro" onClick={onClick}>{boton}</button></div>
)

function PorRevisar({ g, p, historia, onIr }) {
  const [ver, setVer] = useState(false)
  const ultima = historia?.ok && historia.entregas[0]
  const duda = g.caja.renglones.find(r => r.k === 'duda'), falta = g.caja.renglones.find(r => r.k === 'falta')
  const manuales = g.ventas.filter(v => v.manual), sinCosto = g.ventas.filter(v => v.ganancia === null)
  const malos = g.cortes.filter(c => c.comparable && Math.abs(c.diferencia) > 0.5)
  const lista = [
    malos.length > 0 && { titulo: `${cuantos(malos.length, 'corte no coincide', 'cortes no coinciden')}`, nota: 'El efectivo cobrado no es el que anotó el corte', onClick: () => onIr('con') },
    falta.total >= 1 && { titulo: `Faltaron ${pesos(falta.total)}`, nota: 'Efectivo que nadie pudo explicar', onClick: () => onIr('con') },
    duda.total > 0 && { titulo: `Pregunta por ${pesos(duda.total)}`, nota: `${cuantos(duda.lista.length, 'salida', 'salidas')} de caja sin motivo claro`, onClick: () => onIr('con') },
    ultima?.deben > 0 && p.hasta >= ultima.fecha && { titulo: `${cuantos(ultima.deben, 'cliente debe', 'clientes deben')} ${pesos(ultima.debe)}`, nota: `De la entrega del ${Number(ultima.fecha.slice(8))} de ${nombreMes(ultima.fecha)}`, onClick: () => onIr('ent', ultima.id) },
    manuales.length > 0 && { titulo: `${cuantos(manuales.length, 'venta', 'ventas')} sin producto del catálogo`, nota: `${pesos(sumar(manuales, v => v.importe))}, ${porciento(sumar(manuales, v => v.importe), sumar(g.ventas, v => v.importe))}% de lo vendido en tienda`, onClick: () => setVer(true) },
    g.cancelados.length > 0 && { titulo: cuantos(g.cancelados.length, 'pago cancelado', 'pagos cancelados'), nota: `${pesos(sumar(g.cancelados, c => c.monto))} en total`, onClick: () => onIr('con') },
    sinCosto.length > 0 && { titulo: `${cuantos(sinCosto.length, 'venta', 'ventas')} sin costo`, nota: 'Falta para saber la ganancia exacta', boton: 'Poner', onClick: () => onIr('tie') },
  ].filter(Boolean)
  return (
    <Tarjeta titulo="Vale la pena revisar">
      {lista.map(x => <Pendiente key={x.titulo} {...x} />)}
      {!lista.length && <Bien>Nada por revisar en estas fechas</Bien>}
      {ver && (
        <Ventana titulo="Ventas sin producto del catálogo" onCerrar={() => setVer(false)}>
          <div className="ct-ficha">
            <div className="cj-pie"><h2 className="ct-h2">Ventas sin producto del catálogo</h2><Cerrar onClick={() => setVer(false)} /></div>
            <div className="cj-gran cj-m">{pesos(sumar(manuales, v => v.importe))}</div>
            <div className="cj-lista">{manuales.map(v => <div key={v.id} className="cj-li"><span>{v.nombre}<small>{diaCorto(v.fecha)}, {nombreCorto(v.quien)}</small></span><span>{pesos(v.importe)}</span></div>)}</div>
          </div>
        </Ventana>
      )}
    </Tarjeta>
  )
}

function DiaPorDia({ g, p, hoy, onDia, onMes }) {
  const [lee, setLee] = useState(null)
  const todos = rango(...p.ver)
  // Más de dos meses en columnas de un día no se distinguen: se junta por mes.
  const porMes = todos.length > 62
  const vacio = () => ({ pedidos: 0, tienda: 0, otros: 0 })
  const juntos = {}
  for (const f of todos) {
    const k = porMes ? f.slice(0, 7) : f, d = g.dias[f] || vacio()
    const s = juntos[k] ||= vacio()
    for (const c in s) s[c] += d[c]
  }
  const cols = Object.entries(juntos)
  const mayor = Math.max(1, ...cols.map(([, d]) => sumaDia(d)))
  const unDia = p.desde === p.hasta
  const fuerte = unDia ? p.desde : cols.find(([, d]) => sumaDia(d) === mayor)?.[0]
  const elegido = lee && juntos[lee] ? lee : fuerte || cols.at(-1)[0]
  const d = juntos[elegido]
  const nombre = k => (porMes ? `${mayuscula(nombreMes(k))} de ${k.slice(0, 4)}` : nombreDia(k, hoy))
  const cada = cols.length > 10 ? 5 : 1
  return (
    <Tarjeta titulo={porMes ? 'Mes por mes' : 'Día por día'} nota={porMes ? 'Toca un mes para ver solo ese mes.' : 'Toca un día para ver solo ese día.'}>
      <div className="rp-lee">
        <b>{nombre(elegido)}: {pesos(sumaDia(d))}</b>
        <span><i style={{ background: COLOR.pedidos }} />Pedidos {pesos(d.pedidos)}</span><span><i style={{ background: COLOR.tienda }} />Tienda {pesos(d.tienda)}</span>
        {d.otros > 0 && <span><i style={{ background: COLOR.otros }} />Sin clasificar {pesos(d.otros)}</span>}
      </div>
      <div className="rp-cols" onPointerLeave={() => setLee(null)}>
        {cols.map(([k, x], i) => (
          <button key={k} type="button" className={`${unDia && k !== p.desde ? 'fue' : ''} ${k === fuerte ? 'si' : ''}`} aria-label={`${nombre(k)}: ${pesos(sumaDia(x))}`}
            onPointerEnter={() => setLee(k)} onFocus={() => setLee(k)} onClick={() => (porMes ? onMes(finDeMes(k)) : onDia(k))}>
            {['otros', 'tienda', 'pedidos'].map(c => x[c] > 0 && <i key={c} style={{ background: COLOR[c], height: `${x[c] / mayor * 84}%` }} />)}
            <span className={i % cada ? 'oc' : ''}>{porMes ? mesCorto(k) : Number(k.slice(8))}</span>
          </button>
        ))}
      </div>
    </Tarjeta>
  )
}

function Margen({ entregas }) {
  const l = entregas.filter(e => e.venta > 0).reverse().map(e => ({ ...e, deja: Math.round(e.utilidad / e.venta * 100) }))
  if (!l.length) return null
  const baja = l[0].deja - l.at(-1).deja
  return (
    <Tarjeta titulo="Cuánto te deja cada entrega" nota="De cada $100 vendidos, lo que queda de ganancia antes de gastos.">
      <Columnas datos={l.map((e, i) => ({ nombre: diaCorto(e.fecha), texto: `$${e.deja}`, valor: e.deja, fuerte: i === l.length - 1 }))} />
      {l.length > 2 && baja >= 3 && <div className="cj-deja poco rp-nota">Bajó de ${l[0].deja} a ${l.at(-1).deja} en las últimas {l.length} entregas. Vale la pena revisar precios y tipo de cambio.</div>}
    </Tarjeta>
  )
}

function Meses({ meses, hoy }) {
  const mayor = [...meses].sort((a, b) => b.total - a.total)[0]
  const actual = hoy.slice(0, 7)
  const miles = n => (n >= 1000 ? `${Math.round(n / 1000)} mil` : pesos(n))
  return (
    <Tarjeta titulo="Últimos seis meses" nota={`${mayuscula(nombreMes(mayor.mes))} es el más fuerte. ${mayuscula(nombreMes(actual))} todavía no termina.`}>
      <Columnas datos={meses.map(m => ({ nombre: mesCorto(m.mes), texto: miles(m.total), valor: m.total, fuerte: m.mes === mayor.mes }))} />
    </Tarjeta>
  )
}
