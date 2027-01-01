'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Banknote, Bot, CalendarDays, Check, CircleAlert, Clock, History, MessageCircle, Pause, PhoneOff, PiggyBank, Play, Search, Send, ShoppingBag } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { Sello } from '@/app/components/domicilios/Partes'
import { fecha } from '@/app/components/pedidos/Piezas'
import { diaLargo } from '@/app/components/estados-cuenta/Partes'
import { PESTANA, SIN_FECHA, cantidad, motivoNoEnviar, porRevisar, promesaViva, situacion, suma } from '@/lib/cobranza/estado'
import { fmt } from '@/lib/estadosCuenta/dibujar'
import { coincide, cuando, plural, textoFallo } from '@/lib/estadosCuenta/lista'
import { separarTalla } from '@/lib/tallas'
import { paraWaMe } from '@/lib/whatsapp/telefono'

const ymd = f => String(f).slice(0, 10)
const dias = (f, hoy) => Math.round((new Date(`${ymd(f)}T12:00:00`) - new Date(`${hoy}T12:00:00`)) / 86400000)
// "hoy", "mañana", "el sábado 2 de enero", "el 14 dic"; con año si está lejos.
export function dicho(f, hoy) {
  const n = dias(f, hoy)
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  return n > 1 && n < 8 ? `el ${diaLargo(f)}` : `el ${Math.abs(n) < 180 ? fecha(f).slice(0, -5) : fecha(f)}`
}
export const hastaCuando = (f, hoy) => (ymd(f) >= SIN_FECHA ? 'hasta que tú la quites' : `hasta ${dicho(f, hoy)}`)
function plazo(g) {
  const d = g.diasRestantes
  if (d == null) return ['', 'Sin fecha límite']
  if (d < 0) return ['mal', d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`]
  return d > 1 ? ['ok', `Le quedan ${d} días`] : ['ojo', d ? 'Vence mañana' : 'Vence hoy']
}

export function nota(c, hoy) {
  const s = situacion(c)
  if (s === 'pausa') return ['', Pause, `En pausa ${hastaCuando(c.pausa.hasta, hoy)}`]
  if (s === 'rev') return c.deMas.length ? ['am', PiggyBank, 'Pagó de más en otra'] : c.viejas.length ? ['am', History, 'Entrega vieja'] : ['ro', ShoppingBag, 'Se lo llevó sin pagar']
  if (s === 'prom') return ['az', CalendarDays, `Prometió pasar ${dicho(c.promesa.fecha, hoy)}`]
  if (s === 'resp') return ['ok', MessageCircle, `Contestó ${cuando(c.respondioEn)}`]
  if (c.telefono.length !== 10) return ['ro', PhoneOff, c.telefono ? 'Teléfono incompleto' : 'Sin teléfono']
  if (c.recordatorios.fallo) return ['ro', CircleAlert, 'No salió, hay que reintentar']
  if (c.recordatorios.enviadoHoy) return ['ok', Check, 'Recordado hoy']
  if (c.promesa) return ['ro', CalendarDays, `Dijo que pasaba ${dicho(c.promesa.fecha, hoy)}`]
  const [tono, texto] = plazo({ diasRestantes: c.diasAviso })
  return [tono === 'mal' ? 'ro' : tono === 'ok' ? '' : 'am', Clock, texto]
}

export function Nota({ c, hoy }) {
  const [tono, Icono, texto] = nota(c, hoy)
  return <span className={`ec-no ${tono}`}><Icono size={16} aria-hidden />{texto}</span>
}

const TITULO = { resp: 'Contestaron', ven: 'Ya se les venció', pla: 'Todavía a tiempo', prom: 'Prometieron pasar', pausa: 'En pausa', rev: 'Antes de cobrar, revisa' }
const ORDEN = Object.keys(TITULO)
const VACIO = { cob: 'Nadie debe en entregas que ya están en la tienda.', esp: 'Nadie en pausa ni con promesa.', rev: 'Nada por revisar.' }

export function Lista({ clientes, hoy, tab, sel, onElegir }) {
  const [q, setQ] = useState('')
  const busca = q.trim()
  // Al buscar se busca entre todos, no solo en la pestaña.
  const ver = clientes.filter(c => (busca ? coincide(busca, c.nombre, c.telefono) : PESTANA[situacion(c)] === tab))
  return (
    <section className="pv-vidrio ec-lista">
      <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o teléfono" aria-label="Buscar entre todos los que deben" /></label>
      <div className="ec-rol">
        {ORDEN.map(s => [s, ver.filter(c => situacion(c) === s)]).filter(([, l]) => l.length).map(([s, l]) => (
          <div key={s}>
            <h2 className="cz-sep"><span>{TITULO[s]}</span><span>{fmt(suma(l, cantidad))}</span></h2>
            {l.map(c => (
              <button key={c.clienteId} type="button" className="ec-cl" aria-current={c.clienteId === sel} onClick={() => onElegir(c.clienteId)}>
                <span className="dm-q"><b>{c.nombre}</b><Nota c={c} hoy={hoy} /></span>
                <span className="dm-m">{fmt(cantidad(c))}</span>
              </button>
            ))}
          </div>
        ))}
        {!ver.length && <p className="ct-nada">{busca ? 'Nadie que deba con ese nombre o teléfono.' : VACIO[tab]}</p>}
      </div>
    </section>
  )
}

export function Franja({ clientes, hoy, automatico, envio, n, abierto, onAutos, onTodos }) {
  const vivos = clientes.filter(c => situacion(c) !== 'rev')
  const prox = automatico.calendario.find(d => d.mandar.length)
  return (
    <section className="pv-vidrio ec-av">
      {envio
        ? <div className="ec-bar" role="status"><b>Mandando, {envio.ya} de {envio.total}</b><i><s style={{ width: `${envio.ya / envio.total * 100}%` }} /></i></div>
        : (
          <div className="cz-cifras">
            <div className="dm-dt"><small>Por cobrar</small><b>{fmt(suma(vivos, cantidad))}</b></div>
            <div className="dm-dt"><small>Ya venció</small><b>{fmt(suma(vivos.flatMap(c => (c.grupos.length ? c.grupos : c.viejas)).filter(g => g.vencida), g => g.saldo))}</b></div>
            <div className="dm-dt"><small>Clientes</small><b>{vivos.length}</b></div>
          </div>
        )}
      <button type="button" className={`ec-lim ${automatico.encendido ? '' : 'no'}`} onClick={onAutos}>
        <Bot size={24} aria-hidden /><span><small>Avisos automáticos{automatico.encendido ? '' : ' apagados'}</small><b>{prox ? `${dicho(prox.dia, hoy).replace(/^el /, '').replace(/^./, x => x.toUpperCase())}, a ${plural(prox.mandar.length, 'cliente', 'clientes')}` : 'Nada programado'}</b></span>
      </button>
      <button type="button" className="pv-btn" disabled={!n || !!envio || !abierto} onClick={onTodos}><Send size={21} aria-hidden />{n ? `Recordar a ${n}` : 'No falta nadie'}</button>
    </section>
  )
}

// Una entrega del cliente, con las fotos de lo que tiene en la tienda.
function Entrega({ c, g, soloLlevado }) {
  const [d, setD] = useState(null)
  const [vez, setVez] = useState(0)
  useEffect(() => {
    let vivo = true
    fetch(`/api/cobranza/articulos?cliente_id=${c.clienteId}&entrega_id=${g.entregaId}`, { cache: 'no-store' }).then(r => r.json())
      .then(r => { if (vivo) setD(r.ok ? r : { mal: true }) }).catch(() => { if (vivo) setD({ mal: true }) })
    return () => { vivo = false }
  }, [c.clienteId, g.entregaId, vez])
  const arts = (d?.articulos || []).filter(a => a.entregado === !!soloLlevado)
  const ya = soloLlevado ? 0 : suma((d?.articulos || []).filter(a => a.entregado), a => a.cantidad)
  const [tono, texto] = soloLlevado ? ['mal', 'Ya se lo llevó'] : plazo(g)
  return (
    <div className="cz-ent">
      <div className="cz-ent-t"><b>Entrega del {fecha(g.fechaEntrega).slice(0, -5)}</b><Sello tono={tono}>{texto}</Sello></div>
      {!d && <p className="cj-su">Cargando sus artículos…</p>}
      {d?.mal && <p className="cj-su">No se pudieron leer sus artículos. <button type="button" className="cz-liga" onClick={() => { setD(null); setVez(vez + 1) }}>Reintentar</button></p>}
      {arts.map(a => {
        const { nombre, talla } = separarTalla(a.descripcion || 'Sin descripción')
        return (
          <div key={a.id} className="ec-art"><div>
            <span className="ec-mi"><Foto url={a.foto} />{a.cantidad > 1 && <b>×{a.cantidad}</b>}</span>
            <span className="dm-q"><b>{nombre}</b>{talla && <span className="ec-no">Talla {talla}</span>}{!a.entregado && String(a.estado).toLowerCase() !== 'empacado' && <Sello>Sin empacar</Sello>}</span>
            <span className="dm-m">{fmt(a.precio)}</span>
          </div></div>
        )
      })}
      {d && !d.mal && <p className="cz-pie"><span>{ya > 0 && `Ya se llevó ${plural(ya, 'pieza', 'piezas')}. `}{d.abonado > 0 ? `Abonó ${fmt(d.abonado)}` : 'Sin abonos'}</span><b>Debe {fmt(soloLlevado ? g.monto : g.saldo)}</b></p>}
    </div>
  )
}

function Historia({ c, hoy, automatico }) {
  const prox = automatico.encendido && automatico.calendario.find(d => d.mandar.some(m => m.clienteId === c.clienteId))
  const r = c.recordatorios
  const filas = [
    prox && [Bot, `Le sale aviso automático ${dicho(prox.dia, hoy)}`, 'A las 10 am, si para entonces sigue debiendo'],
    r.fallo && [CircleAlert, 'El último recordatorio no salió', `${cuando(r.fallo.en)}. ${textoFallo(r.fallo.error)}`],
    c.respondioEn && [MessageCircle, 'Contestó por WhatsApp', cuando(c.respondioEn), 'ok'],
    c.pausa && [Pause, `En pausa ${hastaCuando(c.pausa.hasta, hoy)}`, c.pausa.nota],
    c.promesa && [CalendarDays, promesaViva(c) ? `Prometió pasar ${dicho(c.promesa.fecha, hoy)}` : `Dijo que pasaba ${dicho(c.promesa.fecha, hoy)} y sigue debiendo`, c.promesa.nota],
    ...r.historial.map(h => [Send, h.automatico ? 'Aviso automático' : `Recordatorio${h.por ? ` de ${h.por}` : ''}`, cuando(h.en)]),
  ].filter(Boolean)
  return (
    <section className="pv-vidrio cj-ta">
      <h2>Qué ha pasado</h2>
      <div className="cz-his">{filas.map(([Icono, t, s, tono], i) => <div key={i} className={tono}><Icono size={20} aria-hidden /><span><b>{t}</b>{s && <small>{s}</small>}</span></div>)}</div>
      {!filas.length && <p className="cj-su">Todavía no se le avisa.</p>}
    </section>
  )
}

export function Ficha({ c, hoy, automatico, ocupado, abierto, horario, acciones: a }) {
  const s = situacion(c), revisa = porRevisar(c), motivo = motivoNoEnviar(c)
  const soloLlevado = !c.grupos.length && !c.viejas.length
  const chat = c.telefono.length === 10 && `https://wa.me/${paraWaMe(c.telefono)}`
  const suya = c.grupos[0] || c.viejas[0] || c.llevado[0]
  const piezas = suma([...c.grupos, ...c.viejas], g => g.pedidosEnTienda)
  const avisos = [
    ...c.deMas.map(m => ['am', PiggyBank, `Pagó ${fmt(m.monto)} de más en la entrega del ${fecha(m.fechaEntrega)}. Puede que deba menos.`]),
    c.viejas.length > 0 && ['am', History, c.grupos.length ? `Además tiene ${fmt(suma(c.viejas, g => g.saldo))} de una entrega vieja. No se le cobra hasta que lo confirmes.` : 'Es de una entrega vieja. Revisa si de verdad sigue en la tienda.', c.grupos.length && ['Sí lo debe', () => a.confirmar(c, 'vieja')]],
    c.llevado.length > 0 && ['ro', ShoppingBag, `Se llevó ${fmt(suma(c.llevado, m => m.monto))} sin que aparezca su pago.`, !soloLlevado && ['Ya está arreglado', () => a.confirmar(c, 'llevado')]],
    c.telefono.length !== 10 && ['ro', PhoneOff, c.telefono ? 'Su teléfono no tiene diez dígitos' : 'No tiene teléfono guardado', [c.telefono ? 'Corregir' : 'Agregar', () => a.telefono(c)]],
  ].filter(Boolean)
  const mandar = (t, clase = 'pv-btn dm-g ve') => <button type="button" className={clase} disabled={ocupado || !abierto || !!motivo} onClick={() => a.recordar(c)}><Send size={20} aria-hidden />{t}</button>
  const contesto = s === 'resp' && chat
  return (
    <div className="ec-fic">
      <div className="pv-col">
        <section className="pv-vidrio cj-ta">
          <div className="ec-nom"><h2>{c.nombre}</h2><p className="cj-su">{c.telefono || 'Sin teléfono'}</p></div>
          <div className="ec-din">
            <div><small>Debe</small><b>{fmt(cantidad(c))}</b></div>
            <div><Nota c={c} hoy={hoy} />{!soloLlevado && <small>{plural(piezas, 'artículo', 'artículos')} en la tienda</small>}</div>
          </div>
          {avisos.map(([tono, Icono, texto, b]) => <div key={texto} className={`ec-avi ${tono}`}><Icono size={20} aria-hidden /><span>{texto}</span>{b && <button type="button" className="pv-claro" disabled={ocupado} onClick={b[1]}>{b[0]}</button>}</div>)}
          {c.pausa ? <button type="button" className="pv-claro dm-g" disabled={ocupado} onClick={() => a.seguir(c, { accion: 'quitar_pausa' }, 'Pausa quitada')}><Play size={20} aria-hidden />Quitar la pausa</button>
            : revisa ? <button type="button" className="pv-btn dm-g" disabled={ocupado} onClick={() => a.confirmar(c)}><Check size={20} aria-hidden />{soloLlevado ? 'Ya está arreglado, quitar' : 'Sí lo debe, cobrar'}</button>
            : contesto ? <a className="pv-btn dm-g ve" href={chat} target="_blank" rel="noreferrer"><MessageCircle size={20} aria-hidden />Ver qué contestó</a>
            : c.recordatorios.enviadoHoy ? <button type="button" className="pv-claro dm-g" disabled><Check size={20} aria-hidden />Ya se le recordó hoy</button>
            : s === 'prom' ? mandar('Recordarle de todos modos', 'pv-claro dm-g')
            : mandar(c.recordatorios.fallo ? 'Reintentar' : 'Mandar recordatorio')}
          {!abierto && !revisa && !c.pausa && <p className="cj-su">Los recordatorios solo salen {horario}.</p>}
          <div className="cz-cuatro">
            <button type="button" className="pv-claro" disabled={ocupado} onClick={() => a.promesa(c)}><CalendarDays size={19} aria-hidden />{c.promesa ? 'Cambiar día' : 'Prometió pasar'}</button>
            <button type="button" className="pv-claro" disabled={ocupado} onClick={() => a.pausar(c)}><Pause size={19} aria-hidden />{c.pausa ? 'Cambiar pausa' : 'Pausar'}</button>
            <Link className="pv-claro" href={`/admin/anticipos?entrega=${suya.entregaId}&cliente=${c.clienteId}`}><Banknote size={19} aria-hidden />Abonar</Link>
            {contesto ? mandar('Recordar', 'pv-claro') : chat && <a className="pv-claro" href={chat} target="_blank" rel="noreferrer"><MessageCircle size={19} aria-hidden />Su chat</a>}
          </div>
          {c.promesa && <button type="button" className="cz-liga" disabled={ocupado} onClick={() => a.seguir(c, { accion: 'quitar_promesa' }, 'Promesa quitada')}>Quitar la promesa</button>}
        </section>
        <Historia c={c} hoy={hoy} automatico={automatico} />
      </div>
      <section className="pv-vidrio cj-ta">
        <h2>{soloLlevado ? 'Lo que se llevó' : 'Lo que tiene en la tienda'}</h2>
        {[...c.viejas, ...c.grupos].map(g => <Entrega key={g.entregaId} c={c} g={g} />)}
        {c.llevado.length > 0 && !soloLlevado && <h2>Lo que se llevó sin pagar</h2>}
        {c.llevado.map(g => <Entrega key={`ll${g.entregaId}`} c={c} g={g} soloLlevado />)}
      </section>
    </div>
  )
}
