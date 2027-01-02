'use client'
import { useEffect, useState } from 'react'
import { ChevronRight, ReceiptText } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { Caja } from '@/app/components/domicilios/Partes'
import { diaLargo } from '@/app/components/estados-cuenta/Partes'
import { coincide, cuando } from '@/lib/estadosCuenta/lista'
import { Cuenta, Segmentos, corta, fmt, h12, larga, pedir, titulo } from './Partes'

const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const mesDe = f => String(f).slice(0, 7)
const porMes = (l, f) => { const m = new Map(); for (const x of l) { const k = mesDe(f(x)); m.set(k, [...(m.get(k) || []), x]) } return [...m] }
const Mes = ({ k }) => <p className="an-mes">{MES[Number(k.slice(5)) - 1]} {k.slice(0, 4)}</p>

// De la más nueva a la más vieja, por mes y año.
export function Entregas({ entregas, actual, onElegir, onCerrar }) {
  return (
    <Caja titulo="Elige la entrega" onCerrar={onCerrar}>
      {porMes(entregas, e => e.fecha_entrega).map(([k, l]) => (
        <div key={k} className="dm-grupo"><Mes k={k} />
          <div className="an-ops">{l.map(e => <button key={e.id} type="button" className="dm-op" aria-pressed={e.id === actual} onClick={() => onElegir(e.id)}><b>{diaLargo(e.fecha_entrega).split(' de ')[0]}</b>{e.nota?.trim()}</button>)}</div>
        </div>
      ))}
    </Caja>
  )
}

export function Motivo({ titulo: t, texto, opciones, si, ocupado, encima, onSi, onCerrar }) {
  const [m, setM] = useState('')
  const [otro, setOtro] = useState(false)
  return (
    <Caja titulo={t} encima={encima} onCerrar={onCerrar}>
      {texto && <p className="cj-su">{texto}</p>}
      <div className="an-ops">
        {opciones.map(o => <button key={o} type="button" className="dm-op" aria-pressed={!otro && m === o} onClick={() => { setM(o); setOtro(false) }}><b>{o}</b></button>)}
        <button type="button" className="dm-op" aria-pressed={otro} onClick={() => { setOtro(true); setM('') }}><b>Otro motivo</b></button>
      </div>
      {otro && <input className="dm-tx" autoFocus maxLength={200} placeholder="Escribe por qué" aria-label="Motivo" value={m} onChange={e => setM(e.target.value)} />}
      <button type="button" className="pv-btn dm-g" disabled={ocupado || !m.trim()} onClick={() => onSi(m.trim())}>{si}</button>
    </Caja>
  )
}

// "Ya estaba cobrada": se liga con el pago que ya existe. No se suma dinero.
export function CualPago({ t, ocupado, onElegir, onCerrar }) {
  const [d, setD] = useState(null)
  useEffect(() => {
    let vivo = true
    pedir(`/api/anticipos/cliente?cliente_id=${t.cliente.id}`).then(r => { if (vivo) setD(r) })
    return () => { vivo = false }
  }, [t.cliente.id])
  const l = d?.ok ? [...d.cuentas.flatMap(c => c.pagos.map(p => ({ ...p, de: titulo(c) }))), ...d.sueltos.map(p => ({ ...p, de: 'Compra en tienda' }))]
    .filter(p => !p.pendiente_id).sort((a, b) => (Number(b.monto) === t.monto) - (Number(a.monto) === t.monto) || b.creado_en.localeCompare(a.creado_en)).slice(0, 30) : []
  return (
    <Caja titulo="¿Cuál pago es?" encima onCerrar={onCerrar}>
      <p className="cj-su">Se junta con el pago que ya existe. No se suma dinero.</p>
      {!d ? <p className="cj-su" role="status">Cargando…</p> : !d.ok ? <p className="dm-msg mal">{d.mensaje}</p> : l.length ? (
        <div>{l.map(p => (
          <button key={p.id} type="button" className="an-ir" disabled={ocupado} onClick={() => onElegir(p.id)}>
            <span className="dm-q"><b>{fmt(p.monto)}</b><span className={`ec-no ${Number(p.monto) === t.monto ? 'ok' : ''}`}>{corta(p.creado_en)}, {String(p.metodo || '').toLowerCase()}. {p.de}</span></span><ChevronRight size={20} aria-hidden />
          </button>
        ))}</div>
      ) : <p className="cj-su">No tiene pagos sin comprobante.</p>}
    </Caja>
  )
}

export function Aplicadas({ onCerrar }) {
  const [d, setD] = useState(null)
  const [q, setQ] = useState('')
  useEffect(() => { let vivo = true; pedir('/api/anticipos/transferencias?aplicadas=1').then(r => { if (vivo) setD(r) }); return () => { vivo = false } }, [])
  const l = (d?.aplicadas || []).filter(t => coincide(q, t.nombre))
  return (
    <Caja titulo="Ya aplicadas" ancha onCerrar={onCerrar}>
      <input type="search" className="dm-tx" placeholder="Buscar por cliente" aria-label="Buscar por cliente" value={q} onChange={e => setQ(e.target.value)} />
      {!d ? <p className="cj-su" role="status">Cargando…</p> : !d.ok ? <p className="dm-msg mal">{d.mensaje}</p> : (
        <div>
          {l.map(t => (
            <div key={t.id} className="an-rr">
              <span className="an-fh"><b>{corta(t.fecha)}</b><small>{h12(t.hora)}</small></span>
              <b className="dm-m">{fmt(t.monto)}</b>
              <span className="dm-q"><b>{t.nombre}</b><span className="ec-no">{t.destinos.map(x => `${x.entrega ? `Entrega ${corta(x.entrega)}` : x.apartado ? 'Apartado' : 'Compra en tienda'}${t.destinos.length > 1 ? ` ${fmt(x.monto)}` : ''}`).join(', ')}</span><span className="cj-su">{t.aplicada ? `Aplicada ${cuando(t.aplicada)}` : ''}{t.por ? `, ${t.por}` : ''}</span></span>
              <span className="an-ets"><Cuenta persona={t.persona} banco={t.banco} /></span>
              {t.foto && <a className="an-fot" href={t.foto} target="_blank" rel="noreferrer" aria-label={`Ver la foto de ${t.nombre}`}><ReceiptText size={22} aria-hidden /></a>}
            </div>
          ))}
          {!l.length && <p className="ct-nada">{q ? 'Ninguna de ese cliente entre las últimas 150.' : 'Todavía no se aplica ninguna.'}</p>}
        </div>
      )}
    </Caja>
  )
}

// Apartados que ya se entregaron o regresaron a la tienda. Solo para consultar.
const salida = a => a.entregado_en || a.liberado_en || a.creado_en
export function Historial({ onCerrar }) {
  const [d, setD] = useState(null)
  const [q, setQ] = useState('')
  const [fil, setFil] = useState('todos')
  useEffect(() => { let vivo = true; pedir('/api/apartados?historial=1').then(r => { if (vivo) setD(r) }); return () => { vivo = false } }, [])
  const l = (d?.apartados || []).filter(a => (fil === 'todos' || a.estado === fil) && coincide(q, `${a.cliente_nombre} ${a.nombre_producto}`)).sort((a, b) => String(salida(b)).localeCompare(String(salida(a))))
  return (
    <Caja titulo="Historial de apartados" ancha onCerrar={onCerrar}>
      <input type="search" className="dm-tx" placeholder="Buscar por cliente o artículo" aria-label="Buscar" value={q} onChange={e => setQ(e.target.value)} />
      <Segmentos nombre="Cuáles" opciones={[['todos', 'Todos'], ['entregado', 'Entregados'], ['liberado', 'Regresados']]} valor={fil} onCambiar={setFil} />
      {!d ? <p className="cj-su" role="status">Cargando…</p> : !d.ok ? <p className="dm-msg mal">{d.mensaje}</p> : !l.length ? <p className="ct-nada">{d.apartados.length ? 'Nada con esa búsqueda.' : 'Todavía no hay apartados entregados ni regresados.'}</p>
        : porMes(l, salida).map(([k, xs]) => (
          <div key={k}><Mes k={k} />
            {xs.map(a => (
              <div key={a.id} className="ec-art"><div>
                <span className="ec-mi"><Foto url={a.imagen_url} />{a.cantidad > 1 && <b>×{a.cantidad}</b>}</span>
                <span className="dm-q"><b>{a.cliente_nombre || 'Sin nombre'}</b><span className="ec-no">{a.nombre_producto}, {fmt(a.total)}</span>
                  <span className={`ec-no ${a.estado === 'entregado' ? 'ok' : 'am'}`}>{a.estado === 'entregado' ? 'Entregado' : 'Regresó a la tienda'} el {larga(salida(a))}</span>
                  {a.anticipos.map(p => <span key={p.id} className="cj-su" style={{ display: 'block' }}>{p.tipo === 'Venta Liquidación' ? 'Pago final' : 'Abono'} de {fmt(p.monto)}, {corta(p.creado_en)}, {String(p.metodo || 'sin método').toLowerCase()}</span>)}</span>
                <span className="dm-m">{fmt(a.anticipado)}<small>{!a.anticipos.length ? 'no dejó dinero' : a.estado === 'entregado' ? 'pagado' : 'quedó de utilidad'}</small></span>
              </div></div>
            ))}
          </div>
        ))}
    </Caja>
  )
}
