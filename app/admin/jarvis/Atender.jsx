'use client'
// Todo lo que espera al admin en una sola bandeja: avisos del equipo,
// comisiones por aprobar y clientes por avisar.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Archive, Check, Coins, Megaphone, Minus, Package, PackageX, Plus, Receipt, Send, ShoppingBag, StickyNote, TrendingDown } from 'lucide-react'
import { Falla, pedir } from '@/app/components/turno/Piezas'
import { subirFoto } from '@/lib/jarvis/subirFoto'
import { PanelConfirmar } from './EnTienda'
import { diaLargo, dinero, momento, pesos, useAviso } from './Piezas'

const AVISOS = {
  pidieron: ['Pidieron y no había', ShoppingBag, '#98391f'], se_acaba: ['Se está acabando', TrendingDown, '#7a4a05'],
  danado: ['Llegó dañado', PackageX, '#a3241b'], otro: ['Aviso del equipo', Megaphone, '#98391f'],
}
const corto = n => String(n || '').trim().toLowerCase().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')
const cuantas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`

export function usePendientes() {
  const [p, setP] = useState({ avisos: null, comisiones: null, tienda: null, error: '' })
  const cargar = useCallback(async () => {
    const [avisos, comisiones, tienda] = await Promise.all(['avisos?admin=1', 'comisiones?admin=1', 'en-tienda'].map(r => pedir(`/api/jarvis/${r}`, null, 20000)))
    const mal = [avisos, comisiones, tienda].find(r => !r.ok)
    // Si una falla se queda lo que ya se tenía: no se puede ver como "nada pendiente".
    setP(x => ({ avisos: avisos.ok ? avisos : x.avisos, comisiones: comisiones.ok ? comisiones : x.comisiones, tienda: tienda.ok ? tienda : x.tienda, error: mal ? mal.mensaje || 'No se pudo cargar' : '' }))
  }, [])
  useEffect(() => {
    const ver = () => { if (!document.hidden) cargar() }
    ver()
    const t = setInterval(ver, 60000)
    return () => clearInterval(t)
  }, [cargar])
  return { ...p, cargar }
}
const porAvisar = p => p.tienda?.por_avisar.flatMap(c => c.entregas.map(e => ({ ...e, nombre: c.nombre, tiene_telefono: c.tiene_telefono }))) || []
export const cuantoEspera = p => (p.avisos?.pendientes.length || 0) + (p.comisiones?.solicitudes.length || 0) + porAvisar(p).length

const Tarjeta = ({ Icono, color, titulo, nota, children }) => (
  <section className="pv-vidrio ch-pe" style={{ '--c': color }}><span className="cj-pi"><Icono size={24} aria-hidden /></span><div><b>{titulo}</b><span className="cj-su">{nota}</span>{children}</div></section>
)

function Comision({ c, normal, ocupado, hacer }) {
  const sinCosto = c.utilidad == null
  const [pct, setPct] = useState(String(c.porcentaje_sugerido ?? normal))
  const [monto, setMonto] = useState('')
  const toca = sinCosto ? Number(monto) : Math.max(0, Number(c.utilidad)) * (Number(pct) || 0) / 100
  const mueve = n => setPct(x => String(Math.min(100, Math.max(0, (Number(x) || 0) + n))))
  return (
    <Tarjeta Icono={Coins} color="#0b6e4f" titulo="Comisión por aprobar" nota={`${corto(c.colaborador).split(' ')[0]}, ${momento(c.creada_en)}`}>
      <p>{c.detalle.join(', ') || c.titulo}. Se vendió en {dinero(c.total_venta)}{sinCosto ? ' y no tiene costo registrado: pon tú la comisión.' : ` y dejó ${dinero(c.utilidad)} de utilidad.`}</p>
      {sinCosto ? <label className="cj-din ch-din">$<input inputMode="decimal" aria-label="Monto de la comisión" placeholder="0" value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} /></label> : (
        <div className="tn-chs ch-pct"><span>Le tocan</span><span className="ch-pas"><button type="button" aria-label="Bajar porcentaje" onClick={() => mueve(-1)}><Minus size={18} aria-hidden /></button>
          <label><input inputMode="decimal" aria-label="Porcentaje de la utilidad" value={pct} onChange={e => setPct(e.target.value.replace(/[^\d.]/g, ''))} />%</label>
          <button type="button" aria-label="Subir porcentaje" onClick={() => mueve(1)}><Plus size={18} aria-hidden /></button></span><span>de la utilidad</span></div>
      )}
      <div className="tn-chs">
        <button type="button" className="pv-btn" disabled={ocupado || (sinCosto ? monto === '' : pct === '')} onClick={() => hacer('comisiones', { accion: 'aprobar', id: c.id, ...(sinCosto ? { monto } : { porcentaje: pct }) }, r => `Comisión de ${dinero(r.monto)} aprobada`)}>Aprobar {dinero(Math.round(toca * 100) / 100)}</button>
        <button type="button" className="pv-claro" disabled={ocupado} onClick={() => hacer('comisiones', { accion: 'rechazar', id: c.id }, () => 'Comisión rechazada')}>Rechazar</button>
      </div>
    </Tarjeta>
  )
}

function PorAvisar({ e, ocupado, hacer }) {
  const [seguro, setSeguro] = useState(false)
  const mandar = (accion, listo) => hacer('en-tienda', { accion, id: e.id }, () => listo)
  return (
    <Tarjeta Icono={Package} color="#3b5f8c" titulo="Cliente por avisar" nota={corto(e.nombre)}>
      <div className="ch-bolsa"><p>Su bolsa de {cuantas(e.piezas, 'pieza', 'piezas')} sigue en la tienda{e.fecha_entrega && ` desde la entrega del ${diaLargo(e.fecha_entrega)}`}. Mercancía por {pesos(e.monto)}.{e.confirmo && ` La vio ${corto(e.confirmo)}.`}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {e.foto_url && <a href={e.foto_url} target="_blank" rel="noreferrer"><img src={e.foto_url} alt={`Bolsa de ${corto(e.nombre)}`} loading="lazy" /></a>}</div>
      <div className="tn-chs">
        {seguro ? <><button type="button" className="pv-btn" disabled={ocupado} onClick={() => mandar('avisar', 'Estado de cuenta enviado')}>{ocupado ? 'Enviando…' : 'Sí, enviar por WhatsApp'}</button><button type="button" className="pv-claro" disabled={ocupado} onClick={() => setSeguro(false)}>Todavía no</button></> : <>
          {e.tiene_telefono ? <button type="button" className="pv-btn" disabled={ocupado} onClick={() => setSeguro(true)}><Send size={17} aria-hidden />Enviar estado de cuenta</button> : <span className="cj-sello ojo">No tiene teléfono guardado</span>}
          <button type="button" className="pv-claro" disabled={ocupado} onClick={() => mandar('ya_avise', 'Marcado como avisado')}>Ya le avisé</button>
          <button type="button" className="pv-claro" disabled={ocupado} onClick={() => mandar('reabrir', 'Regresó al equipo para revisarlo')}>Volver a revisar</button></>}
      </div>
    </Tarjeta>
  )
}

export default function Atender({ pendientes: p, datos, recargarMisiones }) {
  const [filtro, setFiltro] = useState('todo')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [aviso, avisar] = useAviso()
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) recargarMisiones() }, 60000)
    return () => clearInterval(t)
  }, [recargarMisiones])

  const hacer = async (ruta, cuerpo, listo, deshacer) => {
    setOcupado(true); setError('')
    const r = await pedir(`/api/jarvis/${ruta}`, cuerpo, 60000, ruta === 'comisiones' ? 'PATCH' : 'POST')
    await p.cargar()
    setOcupado(false)
    if (r.ok) avisar(listo(r), deshacer); else setError(r.mensaje || 'No se pudo guardar')
    return r.ok
  }
  const avisos = p.avisos?.pendientes || [], solicitudes = p.comisiones?.solicitudes || [], bolsas = porAvisar(p)
  const grupos = [['todo', 'Todo', avisos.length + solicitudes.length + bolsas.length], ['avisos', 'Avisos', avisos.length], ['comisiones', 'Comisiones', solicitudes.length], ['bolsas', 'Por avisar', bolsas.length]]
  const ve = k => filtro === 'todo' || filtro === k
  const nada = grupos.find(g => g[0] === filtro)[2] === 0
  const cargando = !p.avisos || !p.comisiones || !p.tienda
  return (
    <>
      <Falla>{error || p.error}</Falla>
      <div className="tn-dos">
        <div className="tn-col">
          <div className="tn-chs ch-fil">{grupos.map(([k, t, n]) => <button key={k} type="button" className="tn-ch" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t} {n}</button>)}</div>
          {ve('avisos') && avisos.map(a => {
            const [t, I, c] = AVISOS[a.tipo] || AVISOS.otro
            return <Tarjeta key={a.id} Icono={I} color={c} titulo={t} nota={`${corto(a.autor)}, ${momento(a.creado_en)}`}><p>{a.texto}</p>
              <div className="tn-chs"><button type="button" className="pv-btn" disabled={ocupado} onClick={() => hacer('avisos', { accion: 'resolver', id: a.id }, () => 'Aviso atendido', () => hacer('avisos', { accion: 'reabrir', id: a.id }, () => 'Aviso de regreso'))}><Check size={18} aria-hidden />Ya lo atendí</button></div></Tarjeta>
          })}
          {ve('comisiones') && solicitudes.map(c => <Comision key={c.id} c={c} normal={p.comisiones.pct_estandar} ocupado={ocupado} hacer={hacer} />)}
          {ve('bolsas') && bolsas.map(e => <PorAvisar key={e.id} e={e} ocupado={ocupado} hacer={hacer} />)}
          {nada && <section className="pv-vidrio cj-ta">{cargando ? <p className="cj-su">{p.error ? 'No se pudo revisar si hay algo esperando.' : 'Cargando…'}</p> : <div className="cj-bien"><Check size={21} aria-hidden />No hay nada esperando tu decisión</div>}</section>}
        </div>
        <aside className="tn-col">
          <Misiones tareas={datos.tareas} recargar={recargarMisiones} />
          {(p.avisos?.gastos > 0 || p.avisos?.inventario > 0) && <section className="pv-vidrio cj-ta"><h2>En otras secciones</h2>
            {p.avisos.gastos > 0 && <Link className="ch-liga" href="/admin/gastos"><Receipt size={20} aria-hidden /><span>{cuantas(p.avisos.gastos, 'gasto', 'gastos')} por aprobar</span></Link>}
            {p.avisos.inventario > 0 && <Link className="ch-liga" href="/admin/inventario"><Archive size={20} aria-hidden /><span>{cuantas(p.avisos.inventario, 'diferencia', 'diferencias')} de inventario</span></Link>}
          </section>}
          {p.comisiones && <PorPagar c={p.comisiones} ocupado={ocupado} hacer={hacer} />}
          {p.avisos?.relevos.length > 0 && <section className="pv-vidrio cj-ta"><h2>Notas entre turnos</h2>
            {p.avisos.relevos.map(a => <div key={a.id} className="tn-no"><StickyNote size={22} aria-hidden /><div>{a.texto}<small>{corto(a.autor)}, {momento(a.creado_en)}{a.leida && ', ya la leyeron'}</small></div></div>)}</section>}
          {p.tienda && <Cerrados t={p.tienda} ocupado={ocupado} hacer={hacer} />}
        </aside>
      </div>
      {aviso}
    </>
  )
}

// Las misiones del propio admin. Las que se comprueban solas solo enseñan su avance.
function Misiones({ tareas, recargar }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [clientes, setClientes] = useState(null)
  const marcar = async (id, accion, extra) => {
    setOcupado(true); setError('')
    const r = await pedir('/api/jarvis', { plantilla_id: id, accion, ...extra })
    if (!r.ok) setError(r.mensaje || 'No se pudo guardar')
    await recargar()
    setOcupado(false)
  }
  const foto = async (id, archivo) => {
    if (!archivo) return
    setOcupado(true); setError('')
    try { await marcar(id, 'hecha', { foto_url: await subirFoto(archivo) }) } catch (e) { setError(e.message || 'No se pudo subir la foto'); setOcupado(false) }
  }
  const verClientes = async () => { const r = await pedir('/api/jarvis/seguimiento', null, 15000); if (r.ok) setClientes(r); else setError(r.mensaje) }
  return (
    <section className="pv-vidrio cj-ta"><h2>Tus misiones de hoy</h2>
      {tareas.map(t => {
        const lista = t.estado === 'hecha'
        const texto = <><span className="ch-caja"><Check size={18} aria-hidden /></span><span>{t.titulo}{t.auto && !lista && t.meta > 1 && <small>{t.actual} de {t.meta}</small>}</span></>
        const clase = `ch-mis${lista ? ' si' : ''}`
        if (t.modo === 'manual') return <button key={t.id} type="button" className={clase} aria-pressed={lista} disabled={ocupado} onClick={() => marcar(t.id, lista ? 'deshacer' : 'hecha')}>{texto}</button>
        if (t.modo === 'foto' && !lista) return <label key={t.id} className={clase}>{texto}<input type="file" accept="image/*" capture="environment" className="sr-only" disabled={ocupado} onChange={e => { foto(t.id, e.target.files?.[0]); e.target.value = '' }} /></label>
        if (t.verif === 'seguimientos' && !lista) return <div key={t.id}><button type="button" className={clase} onClick={verClientes}>{texto}</button>
          {clientes && (clientes.clientes.length ? <PanelConfirmar key={clientes.clientes[0].cliente_id} seguim={clientes} meta={t.meta} restan={t.meta - t.actual} alTerminar={() => Promise.all([verClientes(), recargar()])} /> : <p className="cj-su">Ya no quedan clientes por confirmar.</p>)}</div>
        if (t.enlace) return <Link key={t.id} className={clase} href={t.enlace} onClick={() => { if (t.modo === 'visita' && !lista) fetch('/api/jarvis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plantilla_id: t.id, accion: 'visita' }), keepalive: true }).catch(() => {}) }}>{texto}</Link>
        return <div key={t.id} className={clase}>{texto}</div>
      })}
      {!tareas.length && <p className="cj-su">Hoy no tienes misiones.</p>}
      <Falla>{error}</Falla>
    </section>
  )
}

function PorPagar({ c, ocupado, hacer }) {
  const [seguro, setSeguro] = useState(null)
  const [pct, setPct] = useState(null)
  const nombre = s => corto(s.nombre).split(' ')[0]
  return (
    <section className="pv-vidrio cj-ta"><h2>Comisiones por pagar</h2>
      {c.saldos.map(s => (
        <div key={s.colaborador_id}>
          <div className="cj-re"><span>{nombre(s)}{s.pagado > 0 && <small className="cj-su ch-bl">Ya le pagaste {dinero(s.pagado)}</small>}</span><b>{dinero(s.por_pagar)}</b></div>
          {s.por_pagar > 0 && (seguro === s.colaborador_id
            ? <div className="tn-chs"><button type="button" className="pv-btn" disabled={ocupado} onClick={async () => { if (await hacer('comisiones', { accion: 'pagar', colaborador_id: s.colaborador_id }, r => `${dinero(r.total)} de ${nombre(s)} marcados como pagados`)) setSeguro(null) }}>Sí, ya le pagué {dinero(s.por_pagar)}</button><button type="button" className="pv-claro" onClick={() => setSeguro(null)}>No</button></div>
            : <button type="button" className="pv-claro ch-todo" onClick={() => setSeguro(s.colaborador_id)}>Marcar pagado a {nombre(s)}</button>)}
        </div>
      ))}
      {c.saldos.every(s => s.por_pagar <= 0) && <div className="cj-bien"><Check size={21} aria-hidden />No debes comisiones</div>}
      {pct === null ? <div className="cj-pie"><span className="cj-su">Normal: {c.pct_estandar}% de la utilidad</span><button type="button" className="pv-claro" onClick={() => setPct(String(c.pct_estandar))}>Cambiar</button></div> : (
        <form className="tn-chs ch-una" onSubmit={async e => { e.preventDefault(); if (await hacer('comisiones', { accion: 'config', porcentaje: pct }, r => `El porcentaje normal quedó en ${r.porcentaje}%`)) setPct(null) }}>
          <input className="tn-tx" autoFocus inputMode="decimal" aria-label="Porcentaje normal de comisión" value={pct} onChange={e => setPct(e.target.value.replace(/[^\d.]/g, ''))} /><button className="pv-btn" disabled={ocupado || pct === ''}>Guardar</button></form>
      )}
    </section>
  )
}

function Cerrados({ t, ocupado, hacer }) {
  const [todos, setTodos] = useState(false)
  const l = t.cerrados.flatMap(c => c.entregas.map(e => ({ ...e, nombre: c.nombre })))
  return <>
    {l.length > 0 && <section className="pv-vidrio cj-ta"><h2>Cerrados porque no estaban</h2>
      <div>{(todos ? l : l.slice(0, 4)).map(e => <div key={e.id} className="cj-re"><span>{corto(e.nombre)}<small className="cj-su ch-bl">{cuantas(e.piezas, 'pieza', 'piezas')}{e.fecha_entrega && `, entrega del ${diaLargo(e.fecha_entrega)}`}{e.confirmo && `. Lo marcó ${corto(e.confirmo)}`}</small></span>
        <button type="button" className="pv-claro" disabled={ocupado} onClick={() => hacer('en-tienda', { accion: 'reabrir', id: e.id }, () => `Se abrió de nuevo lo de ${corto(e.nombre)}`)}>Abrir</button></div>)}</div>
      {l.length > 4 && <button type="button" className="pv-claro" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${l.length}`}</button>}</section>}
    {t.avisados.length > 0 && <section className="pv-vidrio cj-ta"><h2>Ya avisados</h2>
      <div>{t.avisados.slice(0, 5).map(e => <div key={e.id} className="cj-re"><span>{corto(e.nombre)}</span><span className="cj-su">{cuantas(e.piezas, 'pieza', 'piezas')}</span></div>)}</div></section>}
  </>
}
