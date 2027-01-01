'use client'
// Reparto: el que sigue en grande, los demás en el orden de la ruta y, a un
// lado, lo que falta atender, la ruta y lo ya entregado. Aquí no se cobra ni se
// guarda nada: cada botón llama a una función de `acc` (admin/domicilios/page).
import { useState } from 'react'
import { ArrowUpDown, Bell, Check, ChevronDown, ChevronUp, CircleCheck, Clock, DoorOpen, Ellipsis, KeyRound, LocateFixed, MapPin, Navigation, Phone, StickyNote, Store, Truck, Undo2, User } from 'lucide-react'
import { diaCorto, pesos } from '@/app/components/caja/Piezas'
import { horaAMinutos, minutosATexto } from '@/lib/domicilios/horarios'
import { esperaPago, nombreDe, pagoAnticipado, plural, porCobrar, primerNombre, sinEnvio, totalAPagar } from '@/lib/domicilios/cuentas'
import { Numero, Sello, Tira } from './Partes'

const ESTADO_VIEJO = { pendiente: 'falta el costo', confirmado: 'confirmado', en_camino: 'en camino' }
const hora = min => minutosATexto(min).replace(/([ap]m)$/, ' $1')

function Estado({ d, v }) {
  if (esperaPago(d)) return <Sello tono="ojo"><Clock size={15} aria-hidden />Falta su pago</Sello>
  if (d.estado === 'en_camino') return <Sello tono="ojo"><Truck size={15} aria-hidden />En camino</Sello>
  if (sinEnvio(d)) return <Sello tono="ojo">Falta el costo</Sello>
  if (!v.prep[d.id]) return <Sello tono="ok">Confirmado</Sello>
  return v.prep[d.id].preparado ? <Sello tono="ok"><Check size={15} aria-hidden />Listo para salir</Sello> : <Sello>Por preparar</Sello>
}

function Ir({ d }) {
  const mapa = d.lat && d.lng ? `${d.lat},${d.lng}` : `${d.direccion || ''}, ${d.colonia || ''}, Hermosillo, Sonora`
  return (
    <div className={`dm-ir ${d.celular_contacto ? '' : 'solo'}`}>
      <a className="dm-mapa" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapa)}`} target="_blank" rel="noopener noreferrer" aria-label={`Abrir en Google Maps: ${d.direccion}, ${d.colonia || ''}`}>
        <MapPin size={26} aria-hidden />
        <span><b>{d.direccion}</b>{d.colonia}{d.entre_calles && <small>Entre {d.entre_calles}</small>}{d.referencias && <small>{d.referencias}</small>}</span>
      </a>
      {d.celular_contacto && <a className="dm-tel" href={`tel:${String(d.celular_contacto).replace(/[^\d+]/g, '')}`} aria-label={`Llamar al ${d.celular_contacto}`}><Phone size={24} aria-hidden /><b>Llamar</b></a>}
    </div>
  )
}

function Notas({ d }) {
  return [
    d.hora_exacta && [Clock, `Pidió a las ${hora(horaAMinutos(d.hora_exacta))}`],
    d.instrucciones_acceso && [KeyRound, d.instrucciones_acceso],
    d.recibe_nombre && [User, `Recibe: ${d.recibe_nombre}`],
    d.notas && [StickyNote, d.notas],
    d.es_externo && [Store, 'Cliente externo, compró en tienda'],
  ].filter(Boolean).map(([Icono, t]) => <p key={t} className="dm-nota"><Icono size={20} aria-hidden /><span>{t}</span></p>)
}

function SinUbicar({ d, acc, ocupado }) {
  const [enlace, setEnlace] = useState('')
  return (
    <div className="dm-costo">
      <p><b>No entra en la ruta</b><span>Google no encontró la dirección. Búscala otra vez o pega el pin que mande el cliente.</span></p>
      <div className="dm-pin">
        <input className="dm-tx" value={enlace} placeholder="Enlace de Google Maps" aria-label="Enlace de Google Maps" onChange={e => setEnlace(e.target.value)} />
        <button type="button" className="pv-claro" disabled={ocupado} onClick={() => acc.ubicar(d, enlace.trim())}>{enlace.trim() ? 'Usar este pin' : 'Buscar otra vez'}</button>
      </div>
    </div>
  )
}

function Costo({ d, acc, ocupado }) {
  const ant = d.cobro_anterior
  const km = d.distancia_km != null ? Number(d.distancia_km) : null
  const lejos = km > 15
  // Si ya se le cobró a esta dirección se marca ese monto; si no, el de la distancia.
  const marcado = ant ? ant.costo_envio : km == null || lejos ? null : km <= 5 ? 50 : 70
  return (
    <div className="dm-costo">
      <p><b>¿Cuánto se cobra de envío?</b>
        <span>{km != null && `${km} km desde la tienda. `}{ant ? `La vez pasada se cobró ${pesos(ant.costo_envio)}${ant.fecha ? `, el ${diaCorto(ant.fecha)}` : ''}.` : 'Es la primera vez en esta dirección.'}</span>
        {lejos && <span className="dm-mal">Queda fuera de la zona de cobertura, que es de 15 km.</span>}
      </p>
      <div className="dm-dosc">
        {[[50, 'Hasta 5 km'], [70, '5.1 km o más']].map(([n, t]) => (
          <button key={n} type="button" disabled={ocupado} className={marcado === n ? 'sug' : ''} onClick={() => acc.costo(d, n)}><b>{pesos(n)}</b>{t}</button>
        ))}
      </div>
      {ant?.costo_envio > 0 && ![50, 70].includes(ant.costo_envio) && (
        <button type="button" className="pv-btn dm-g" disabled={ocupado} onClick={() => acc.costo(d, ant.costo_envio)}>Cobrar {pesos(ant.costo_envio)}, igual que la vez pasada</button>
      )}
    </div>
  )
}

function Acciones({ d, v, acc }) {
  const ocupado = v.ocupado.includes(d.id)
  const mas = <button type="button" className="pv-claro dm-pto" aria-label={`Más opciones de ${nombreDe(d)}`} onClick={() => acc.mas(d)}><Ellipsis size={24} aria-hidden /></button>
  if (sinEnvio(d)) return <><Costo d={d} acc={acc} ocupado={ocupado} /><div className="dm-fac fin">{mas}</div></>
  if (d.estado === 'confirmado') {
    return <div className="dm-fac"><button type="button" className="pv-btn dm-g" disabled={ocupado} onClick={() => acc.salir(d)}><Truck size={24} aria-hidden />{ocupado ? 'Avisando…' : 'Voy en camino'}</button>{mas}</div>
  }
  const debe = pagoAnticipado(d) ? 0 : totalAPagar(d)
  const comparte = v.compartiendo === d.id
  if (esperaPago(d)) {
    return (
      <>
        <div className="dm-fac"><button type="button" className="pv-btn dm-g ve" disabled={ocupado} onClick={e => acc.cobrar(d, e.currentTarget)}><CircleCheck size={24} aria-hidden />{debe ? `Ya pagó ${pesos(debe)}, terminar` : 'Ya está pagado, terminar'}</button>{mas}</div>
        <button type="button" className="dm-gps" disabled={ocupado} onClick={() => acc.pendiente(d, false)}><Undo2 size={18} aria-hidden />Regresarlo a la ruta</button>
      </>
    )
  }
  return (
    <>
      {d.cliente_sale_at ? <p className="dm-aviso sale" role="status"><DoorOpen size={22} aria-hidden />{primerNombre(d)} ya sale</p>
        : d.aviso_afuera_at ? <p className="dm-aviso"><Check size={20} aria-hidden />Ya le avisamos que llegaste</p>
        : <button type="button" className="pv-claro dm-g" disabled={ocupado} onClick={() => acc.llegue(d)}><Bell size={22} aria-hidden />{ocupado ? 'Avisando…' : 'Ya llegué, avisarle'}</button>}
      <div className="dm-fac">
        <button type="button" className="pv-btn dm-g ve" disabled={ocupado} onClick={e => acc.cobrar(d, e.currentTarget)}><CircleCheck size={24} aria-hidden />{debe ? `Cobrar ${pesos(debe)} y entregar` : 'Entregar, ya está pagado'}</button>{mas}
      </div>
      {debe > 0 && <button type="button" className="pv-claro dm-g" disabled={ocupado} onClick={() => acc.pendiente(d, true)}><Clock size={22} aria-hidden />Falta su pago, seguir con otro</button>}
      <button type="button" className={`dm-gps ${comparte ? 'on' : ''}`} onClick={() => acc.compartir(d, !comparte)}><LocateFixed size={18} aria-hidden />{comparte ? 'El cliente ve dónde vas. Toca para parar' : 'Compartir mi ubicación'}</button>
    </>
  )
}

const Dentro = ({ d, v, acc }) => (
  <>
    <Ir d={d} /><Notas d={d} />
    <Tira items={v.piezas(d)} nombre={nombreDe(d)} onVer={() => acc.ver(d)} />
    {v.sinUbicar.has(d.id) && <SinUbicar d={d} acc={acc} ocupado={v.ocupado.includes(d.id)} />}
    <Acciones d={d} v={v} acc={acc} />
  </>
)

function LaQueSigue({ d, v, acc }) {
  const p = v.paradas[d.id]
  const debe = porCobrar(d)
  return (
    <article className="pv-vidrio dm-hero">
      <div className="dm-ar">
        <Numero n={p?.orden ?? '?'} fuerte />
        <div className="dm-q">
          <small className="dm-et">{d.estado === 'en_camino' ? 'Vas con' : 'Sigue'}</small>
          <h2>{nombreDe(d)}</h2>
          <span className="cj-su">{p && <>Llegas {hora(p.llegadaMin)}<br /></>}{d.horario || 'Sin horario'}</span>
        </div>
        <div className="dm-cob"><small>{sinEnvio(d) ? 'Más el envío' : debe ? 'Por cobrar' : 'Nada por cobrar'}</small><b className={debe || sinEnvio(d) ? '' : 'ok'}>{debe || sinEnvio(d) ? pesos(debe) : 'Pagado'}</b></div>
      </div>
      {p?.tarde && <p className="dm-nota mal"><Clock size={20} aria-hidden /><span>Vas justo: llegarías después de su horario</span></p>}
      <Dentro d={d} v={v} acc={acc} />
    </article>
  )
}

function Fila({ d, v, acc, abierta, onAbrir }) {
  const p = v.paradas[d.id]
  const debe = porCobrar(d)
  const cuando = d.hora_exacta ? `, a las ${hora(horaAMinutos(d.hora_exacta))}` : p ? `, ${hora(p.llegadaMin)}` : ''
  return (
    <div className="dm-fila">
      <button type="button" aria-expanded={abierta} onClick={onAbrir}>
        <Numero n={esperaPago(d) ? '$' : p?.orden ?? '?'} />
        <span className="dm-q">
          <b>{nombreDe(d)}</b><span className="cj-su">{d.colonia}{cuando}</span>
          <span className="dm-ses"><Estado d={d} v={v} />{v.sinUbicar.has(d.id) && <Sello tono="mal">Sin ubicar</Sello>}{p?.tarde && <Sello tono="mal">Llegarías tarde</Sello>}</span>
        </span>
        <span className={`dm-m ${debe || sinEnvio(d) ? '' : 'ok'}`}>{sinEnvio(d) ? <>{pesos(debe)}<small>más envío</small></> : debe ? pesos(debe) : 'Pagado'}</span>
        {abierta ? <ChevronUp size={22} aria-hidden /> : <ChevronDown size={22} aria-hidden />}
      </button>
      {abierta && <div className="dm-den"><p className="cj-su">{d.horario || 'Sin horario'}</p><Dentro d={d} v={v} acc={acc} /></div>}
    </div>
  )
}

function Avance({ v }) {
  const hechos = v.entregados.length
  const todos = hechos + v.activos.length + v.porPagar.length
  return (
    <section className="pv-vidrio dm-av">
      <div className="dm-bar"><b>{hechos} de {todos} entregados</b><i aria-hidden>{Array.from({ length: todos }, (_, i) => <s key={i} className={i < hechos ? 'si' : ''} />)}</i></div>
      <div className="dm-dt"><small>Por cobrar</small><b>{pesos([...v.activos, ...v.porPagar].reduce((s, d) => s + porCobrar(d), 0))}</b></div>
      <div className="dm-dt"><small>Ya cobrado</small><b className="ok">{v.cobrado == null ? '…' : pesos(v.cobrado)}</b></div>
      <div className="dm-dt"><small>Pagar al repartidor</small><b>{pesos([...v.activos, ...v.porPagar, ...v.entregados].reduce((s, d) => s + (d.costo_envio || 0), 0))}</b></div>
    </section>
  )
}

const Pendiente = ({ t, s, b, ocupado, f }) => (
  <div className="cj-pen"><div><b>{t}</b><span className="cj-su">{s}</span></div><button type="button" className="pv-claro" disabled={ocupado} onClick={f}>{b}</button></div>
)

function PorAtender({ v, acc }) {
  const deben = v.viejos.filter(d => d.falta_pago).length
  const todo = [
    v.avisoFallo && { k: 'aviso', t: `${v.avisoFallo.nombre} no recibió el aviso`, s: 'No se le pudo decir que su domicilio quedó agendado', b: 'Reintentar', f: () => acc.reavisar(v.avisoFallo) },
    ...v.entregados.filter(d => ['error', 'sin_envio'].includes(d.ticket_estado) && v.enviando !== d.id).map(d => ({
      k: d.id, t: `El ticket de ${primerNombre(d)} no ${d.ticket_estado === 'error' ? 'llegó' : 'ha salido'}`, s: d.ticket_estado === 'error' ? 'WhatsApp no lo entregó' : 'No se ha mandado por WhatsApp', b: 'Reenviar', f: () => acc.ticket(d),
    })),
    v.viejos.length && { k: 'viejos', t: `${v.viejos.length} de otros días ${v.viejos.length === 1 ? 'sigue abierto' : 'siguen abiertos'}`, s: deben ? `${deben === 1 ? 'A 1 le falta' : `A ${deben} les falta`} su pago` : 'No se marcaron entregados', b: 'Ver', f: acc.viejos },
  ].filter(Boolean)
  return (
    <section className="pv-vidrio cj-ta">
      <h2>Por atender</h2>
      {todo.map(({ k, ...x }) => <Pendiente key={k} {...x} />)}
      {!todo.length && <div className="cj-bien"><Check size={21} aria-hidden /> Todo al día</div>}
    </section>
  )
}

export function Viejos({ lista, onDia }) {
  const dias = Object.entries(lista.reduce((a, d) => { (a[d.fecha] ||= []).push(d); return a }, {})).sort((a, b) => b[0].localeCompare(a[0]))
  return (
    <>
      <p className="cj-su">Son de días pasados y nadie los marcó entregados ni cancelados. Toca un día para abrirlo.</p>
      <div>
        {dias.map(([f, l]) => (
          <button key={f} type="button" className="dm-viejo" onClick={() => onDia(f)}>
            <b>{diaCorto(f)} {f.slice(0, 4)}</b>
            <span>{l.map(d => <span key={d.id}>{d.nombre}, {d.falta_pago ? 'falta su pago' : ESTADO_VIEJO[d.estado]}</span>)}</span>
            <ChevronDown size={20} aria-hidden />
          </button>
        ))}
      </div>
    </>
  )
}

export default function Reparto({ v, acc }) {
  const [abierta, setAbierta] = useState(null)
  const [verHechos, setVerHechos] = useState(false)
  // Con quien va en camino; si no, el primero de la ruta.
  const sigue = v.activos.find(d => d.estado === 'en_camino') || v.activos[0]
  const resto = v.activos.filter(d => d !== sigue)
  const hechos = [...v.entregados, ...v.cancelados]
  return (
    <div className="pv-entra cj-col">
      {v.activos.length + v.porPagar.length + v.entregados.length > 0 && <Avance v={v} />}
      <div className="cj-dos dm-dos">
        <div className="cj-col">
          {sigue ? <LaQueSigue key={sigue.id} d={sigue} v={v} acc={acc} />
            : <section className="pv-vidrio cj-ta">{v.porPagar.length ? <div className="cj-bien"><Check size={21} aria-hidden /> Ya pasaste con todos. Solo falta que paguen.</div> : hechos.length ? <div className="cj-bien"><Check size={21} aria-hidden /> Ya no falta ningún domicilio</div> : <p className="ct-nada">No hay domicilios para este día</p>}</section>}
          {v.porPagar.length > 0 && (
            <section className="pv-vidrio cj-ta dm-lista">
              <h2>Falta su pago, {v.porPagar.length}</h2>
              <div>{v.porPagar.map(d => <Fila key={d.id} d={d} v={v} acc={acc} abierta={abierta === d.id} onAbrir={() => setAbierta(abierta === d.id ? null : d.id)} />)}</div>
            </section>
          )}
          {resto.length > 0 && (
            <section className="pv-vidrio cj-ta dm-lista">
              <h2>Después</h2>
              <div>{resto.map(d => <Fila key={d.id} d={d} v={v} acc={acc} abierta={abierta === d.id} onAbrir={() => setAbierta(abierta === d.id ? null : d.id)} />)}</div>
            </section>
          )}
        </div>
        <div className="cj-col">
          <PorAtender v={v} acc={acc} />
          {v.orden.length > 0 && (
            <section className="pv-vidrio cj-ta">
              <h2>La ruta</h2>
              {v.enlaces.map(e => <a key={e.numero} className="pv-btn dm-g" href={e.url} target="_blank" rel="noreferrer"><Navigation size={22} aria-hidden />{v.enlaces.length > 1 ? `Tramo ${e.numero}, ${plural(e.paradas, 'parada', 'paradas')}` : 'Abrir en Google Maps'}</a>)}
              {v.enlaces.length > 1 && <p className="cj-su">Google Maps acepta 10 paradas a la vez. Ábrelos en orden.</p>}
              {v.orden.length > 1 && <button type="button" className="pv-claro dm-g" onClick={acc.orden}><ArrowUpDown size={20} aria-hidden />Cambiar el orden</button>}
            </section>
          )}
          {hechos.length > 0 && (
            <section className="pv-vidrio cj-ta">
              <button type="button" className="dm-plg" aria-expanded={verHechos} onClick={() => setVerHechos(!verHechos)}>
                <h2>{v.entregados.length ? `Entregados, ${v.entregados.length}` : `Cancelados, ${v.cancelados.length}`}</h2>{verHechos ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
              </button>
              {verHechos && hechos.map(d => (
                <div key={d.id} className="cj-re">
                  <div><b>{nombreDe(d)}</b><div className="cj-su">{d.colonia}</div></div>
                  {d.estado === 'cancelado' ? <Sello tono="mal">Cancelado</Sello>
                    : d.ticket_estado === 'ok' ? <Sello tono="ok"><Check size={15} aria-hidden />Con ticket</Sello>
                    : d.ticket_estado && v.enviando !== d.id ? <Sello tono="mal">Sin ticket</Sello> : <Sello tono="ok">Entregado</Sello>}
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
