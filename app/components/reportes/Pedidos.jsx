'use client'
import { useState } from 'react'
import { NOMBRE_CLASE, porciento, sumar } from '@/lib/reportes/dinero'
import { Tarjeta, Tickets, cuantos, pesos } from './Piezas'

const SEGMENTOS = [
  ['todos', 'Todos', () => true],
  ['recogio', 'Recogieron', v => v.entregas > 0 || v.recogio.length > 0],
  ['anticipo', 'Anticipos', v => v.anticipos > 0],
  ['pagado', 'Ya estaba pagado', v => v.sinCobro],
]

function ticket(v) {
  const [sello, tono] = v.sinCobro ? ['Ya pagado', 'ok'] : v.entregas > 0 ? [v.tienda > 0 ? 'Encargo y tienda' : 'Encargo', 'ojo'] : v.recogio.length ? ['Recogió', 'ok'] : v.anticipos > 0 ? ['Anticipo', ''] : ['Envío', '']
  const valor = sumar(v.recogio, r => r.importe)
  const cobros = Object.keys(NOMBRE_CLASE).filter(k => v[k] > 0).map(k => [NOMBRE_CLASE[k], v[k]])
  const sueltos = cobros.filter(([n]) => n !== NOMBRE_CLASE.tienda && !(n === NOMBRE_CLASE.entregas && v.recogio.length))
  return {
    id: v.id, fecha: v.desde, sello, tono, titulo: v.nombre,
    renglones: [...v.recogio, ...v.articulos, ...sueltos.map(([n, m]) => ({ nombre: n === 'Anticipo' ? 'Abono a su cuenta' : n, importe: m }))],
    cobros, total: v.total, cuenta: v.entregas + v.anticipos + v.envios,
    pie: v.sinCobro ? 'No se cobró nada' : Object.keys(v.metodos).join(' y '),
    nota: !v.sinCobro && v.recogio.length > 0 && valor > v.entregas + 1 ? `Se llevó ${pesos(valor)} de su encargo. Lo demás ya estaba abonado.` : '',
  }
}

export default function Pedidos({ g, hoy }) {
  const [seg, setSeg] = useState('todos')
  const i = g.ingresos
  const total = i.entregas + i.anticipos + i.envios
  const visitas = g.visitas.filter(v => v.entregas > 0 || v.anticipos > 0 || v.envios > 0 || v.recogio.length > 0)
  const pagado = sumar(visitas.filter(v => v.sinCobro).flatMap(v => v.recogio), r => r.importe)
  const lista = visitas.filter(SEGMENTOS.find(s => s[0] === seg)[2])
  return (
    <div className="pv-entra cj-col">
      <Tarjeta titulo="Cobrado por pedidos" nota="Encargos, anticipos y envíos">
        <div className="cj-gran cj-m">{pesos(total)}</div>
        <div className="rp-cua">
          <div>Anticipos<b>{pesos(i.anticipos)}</b>{porciento(i.anticipos, total)}% de lo cobrado</div>
          <div>Al recoger<b>{pesos(i.entregas)}</b>{porciento(i.entregas, total)}% de lo cobrado</div>
          <div>Envíos<b>{pesos(i.envios)}</b>a domicilio</div>
          <div>Se entregó ya pagado<b>{pesos(pagado)}</b>no se cobró nada al recoger</div>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Tickets de pedidos" nota={`${cuantos(lista.length, 'ticket', 'tickets')}, el más reciente primero`}>
        <div className="cj-chips">{SEGMENTOS.map(([k, n, f]) => <button key={k} type="button" className="ct-cat" aria-pressed={seg === k} onClick={() => setSeg(k)}>{n} {visitas.filter(f).length}</button>)}</div>
        <Tickets key={seg} tickets={lista.map(ticket)} hoy={hoy} vacio="Nada de esto en estas fechas." />
      </Tarjeta>
    </div>
  )
}
