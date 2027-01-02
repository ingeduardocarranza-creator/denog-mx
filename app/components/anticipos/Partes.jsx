'use client'
import { useEffect, useState } from 'react'
import { Banknote, Check, ChevronDown, ChevronRight, CircleAlert, CircleDashed, Clock, Coins, CreditCard, History, Landmark, MessageCircle, PiggyBank, ReceiptText, Search, Truck, User } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { diaCorto } from '@/app/components/caja/Piezas'
import { Sello } from '@/app/components/domicilios/Partes'
import { diaLargo } from '@/app/components/estados-cuenta/Partes'
import { aFavor, debe, deudas, r2, suma } from '@/lib/anticipos/reparto'
import { BANCOS, PERSONAS } from '@/lib/comprobantes/destino'
import { fmt as peso } from '@/lib/estadosCuenta/dibujar'
import { coincide } from '@/lib/estadosCuenta/lista'
import { separarTalla } from '@/lib/tallas'
import { paraWaMe } from '@/lib/whatsapp/telefono'

export const fmt = n => peso(r2(Math.abs(n)))
export const pedir = (url, cuerpo, method = 'POST') => fetch(url, cuerpo ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : { cache: 'no-store' })
  .then(async r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, sinRed: true, mensaje: 'Sin conexión. Revisa si se guardó antes de intentarlo otra vez.' }))

export const hoyTienda = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Hermosillo' })
const ymd = f => String(f || '').slice(0, 10)
export const haceDias = f => Math.round((Date.parse(hoyTienda()) - Date.parse(ymd(f))) / 864e5)
export const hace = f => { const n = haceDias(f); return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días` }
// Con año solo si no es el de ahora.
const anio = f => (ymd(f).slice(0, 4) === hoyTienda().slice(0, 4) || haceDias(f) < 180 ? '' : ` ${ymd(f).slice(0, 4)}`)
export const corta = f => (f ? diaCorto(ymd(f)) + anio(f) : 'sin fecha')
export const larga = f => (f ? diaLargo(f).replace(/^\S+ /, '') + (anio(f) && ` de ${ymd(f).slice(0, 4)}`) : 'sin fecha')
export const h12 = h => { if (!h) return ''; const n = Number(h.slice(0, 2)); return `${n % 12 || 12}:${h.slice(3, 5)} ${n < 12 ? 'am' : 'pm'}` }
export const titulo = c => (c.tipo === 'entrega' ? `Entrega del ${larga(c.fecha)}` : separarTalla(c.producto || 'Apartado').nombre)
export const linkChat = tel => { const t = String(tel || '').replace(/\D/g, ''); return t.length === 10 ? `https://wa.me/${paraWaMe(t)}` : null }

export function Hoja({ c }) {
  if (c.tipo === 'apartado') return <span className="ec-mi"><Foto url={c.foto} />{c.piezas > 1 && <b>×{c.piezas}</b>}</span>
  const [d, m] = c.fecha ? diaCorto(ymd(c.fecha)).split(' ') : ['?', '']
  return <span className="an-hoja" aria-hidden><small>{m}</small>{d}</span>
}

export function Cuenta({ persona, banco }) {
  const p = PERSONAS[persona], b = BANCOS.find(x => x.clave === banco)
  return (
    <>
      {p && <span className="an-pc" style={{ background: p.color }}><User size={15} aria-hidden />{p.corto.split(' ')[0]}</span>}
      {b && <span className="an-pc" style={{ background: b.color }}><Landmark size={15} aria-hidden />{b.nombre}</span>}
      {!p && <Sello tono="ojo">{b ? 'No se lee de quién es' : 'No se lee la cuenta'}</Sello>}
      {p && !b && <Sello tono="ojo">No se lee el banco</Sello>}
    </>
  )
}

export function Segmentos({ opciones, valor, onCambiar, nombre }) {
  return <div className="an-seg" role="group" aria-label={nombre}>{opciones.map(([k, t]) => <button key={k} type="button" aria-pressed={valor === k} onClick={() => onCambiar(k)}>{t}</button>)}</div>
}

export const Dinero = ({ valor, onCambiar, nombre, ...resto }) => (
  <label className="an-pes"><span aria-hidden>$</span><input type="number" inputMode="decimal" min="0" step="0.01" aria-label={nombre} value={valor} onChange={e => onCambiar(e.target.value)} {...resto} /></label>
)

// ── Lista ────────────────────────────────────────────────────────────────
export const FILTROS = [['deb', 'Deben', debe], ['fav', 'A favor', aFavor], ['pag', 'Pagados', c => !debe(c) && !aFavor(c)], ['tod', 'Todos', () => true]]

function Nota({ c, mando }) {
  const [tono, Icono, texto] = mando && debe(c) ? ['ok', ReceiptText, mando === 1 ? 'Mandó transferencia' : `Mandó ${mando} transferencias`]
    : !c.articulos ? ['am', CircleAlert, 'Pagó y no tiene artículos']
    : aFavor(c) ? ['az', PiggyBank, 'Tiene dinero a favor']
    : !debe(c) ? ['ok', Check, c.recogio ? 'Pagado, ya recogió' : 'Pagado']
    : c.tipo === 'apartado' && haceDias(c.fecha) >= 30 ? ['ro', Clock, `Apartado hace ${haceDias(c.fecha)} días`]
    : c.pagado > 0 ? ['', Coins, `Abonó ${fmt(c.pagado)}`] : ['', CircleDashed, 'Sin anticipo']
  return <span className={`ec-no ${tono}`}><Icono size={16} aria-hidden />{texto}</span>
}

export function Lista({ lista, tab, fil, onFiltro, sel, mandaron, onElegir }) {
  const [q, setQ] = useState('')
  const busca = q.trim(), filtros = FILTROS.filter(([k]) => tab !== 'ap' || k !== 'fav')
  // Al buscar se busca entre todos, no solo en el filtro puesto.
  const ver = lista.filter(c => (busca ? coincide(busca, `${c.nombre} ${c.producto || ''}`, c.telefono) : FILTROS.find(([k]) => k === fil)[2](c)))
  return (
    <section className="pv-vidrio ec-lista">
      <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o teléfono" aria-label="Buscar cliente" /></label>
      <div className={`an-chs ${tab === 'ap' ? 'tres' : ''}`}>{filtros.map(([k, t, f]) => <button key={k} type="button" aria-pressed={fil === k && !busca} onClick={() => { setQ(''); onFiltro(k) }}>{t}<em>{lista.filter(f).length}</em></button>)}</div>
      <div className="ec-rol">
        {ver.map(c => (
          <button key={c.clave} type="button" className="ec-cl" aria-current={c.clave === sel} onClick={() => onElegir(c.clave)}>
            <span className="dm-q"><b>{c.nombre}</b>{tab === 'ap' && <span className="ec-no">{titulo(c)}</span>}<Nota c={c} mando={mandaron[c.cliente_id]} /></span>
            <span className={`dm-m ${!debe(c) && !aFavor(c) ? 'ok' : ''}`}>{debe(c) ? fmt(c.saldo) : aFavor(c) ? `+${fmt(c.saldo)}` : fmt(c.total)}</span>
          </button>
        ))}
        {!ver.length && <p className="ct-nada">{busca ? 'Nadie con ese nombre o teléfono.' : !lista.length ? (tab === 'ap' ? 'Nadie tiene artículos apartados.' : 'Nadie ha comprado en esta entrega.') : fil === 'deb' ? 'Ya nadie debe aquí.' : 'Nadie aquí.'}</p>}
      </div>
    </section>
  )
}

// ── Resumen de arriba ────────────────────────────────────────────────────
const Cifra = ({ t, children }) => <div className="dm-dt"><small>{t}</small><b>{children}</b></div>

export function Franja({ tab, lista, entrega, onEntregas, onHistorial }) {
  // Lo que unos tienen a favor no paga lo que deben otros: van por separado.
  const falta = suma(lista, c => Math.max(0, c.saldo)), favor = suma(lista, c => Math.max(0, -c.saldo)), total = suma(lista, c => c.total), cobrado = r2(total - falta)
  return (
    <section className="pv-vidrio ec-av">
      {tab === 'ped' && (
        <button type="button" className="an-ent" onClick={onEntregas}>
          {entrega && <Hoja c={{ tipo: 'entrega', fecha: entrega.fecha_entrega }} />}
          <span><small>Entrega del</small><b>{entrega ? diaLargo(entrega.fecha_entrega) + anio(entrega.fecha_entrega) : 'Elige una'}</b></span><ChevronDown size={20} aria-hidden />
        </button>
      )}
      <div className="cz-cifras" style={{ flex: '0 1 auto' }}>
        <Cifra t="Falta cobrar">{fmt(falta)}</Cifra>
        {tab === 'ped' ? <Cifra t="A favor">{fmt(favor)}</Cifra> : <Cifra t="Clientes">{new Set(lista.map(c => c.cliente_id)).size}</Cifra>}
      </div>
      <div className="ec-bar"><b>Cobrado {fmt(cobrado)} de {fmt(total)}</b><i><s style={{ width: `${total ? cobrado / total * 100 : 0}%` }} /></i></div>
      {tab === 'ap' && <button type="button" className="ec-lim" onClick={onHistorial}><History size={24} aria-hidden /><span><small>Entregados y regresados</small><b>Historial</b></span></button>}
    </section>
  )
}

// ── Ficha ────────────────────────────────────────────────────────────────
const ICONO = { Efectivo: Banknote, Terminal: CreditCard, Transferencia: Landmark }
const DE = { 'Venta Liquidación': ', al recoger', Envío: ', del envío', 'Envío Foráneo': ', del envío foráneo' }

function Abonar({ c, ocupado, onAbonar }) {
  const [monto, setMonto] = useState('')
  const [metodo, setMetodo] = useState('Transferencia')
  const [donde, setDonde] = useState('ant')
  const [fecha, setFecha] = useState(hoyTienda)
  const m = r2(monto), sobra = r2(m - c.saldo), pasa = sobra > 0.01, mal = pasa && c.tipo === 'apartado'
  const mandar = n => onAbonar(c, n, { metodo, mostrador: donde === 'mos', fecha })
  return (
    <form className="an-abo" onSubmit={e => { e.preventDefault(); if (m > 0 && !mal && !ocupado) mandar(m) }}>
      <Dinero valor={monto} onCambiar={setMonto} nombre="Monto del abono" placeholder="¿Cuánto abona?" />
      <Segmentos nombre="Cómo pagó" opciones={[['Efectivo', 'Efectivo'], ['Transferencia', 'Transfer.'], ['Terminal', 'Terminal']]} valor={metodo} onCambiar={setMetodo} />
      {c.tipo === 'entrega' && <Segmentos nombre="Dónde pagó" opciones={[['ant', 'Abono anticipado'], ['mos', 'Paga en mostrador']]} valor={donde} onCambiar={setDonde} />}
      <input type="date" className="dm-tx" aria-label="Fecha del abono" value={fecha} max={hoyTienda()} onChange={e => setFecha(e.target.value)} />
      {pasa && <p className="ec-avi am"><CircleAlert size={20} aria-hidden /><span>Debe {fmt(c.saldo)}. {mal ? 'A un apartado no se le puede abonar de más.' : `Los otros ${fmt(sobra)} quedan a su favor.`}</span></p>}
      <div className="an-dos">
        <button className="pv-btn" disabled={ocupado || !(m > 0) || mal || !fecha}>{donde === 'mos' ? 'Cobrar' : 'Abonar'}{m > 0 && ` ${fmt(m)}`}</button>
        <button type="button" className="pv-btn ve" disabled={ocupado || !fecha} onClick={() => mandar(c.saldo)}>Pagó todo, {fmt(c.saldo)}</button>
      </div>
    </form>
  )
}

// `f` es el renglón de la lista: la ficha sale de inmediato, y lo demás (fotos,
// pagos, otras cuentas) llega con `vuelta`, que cambia cada vez que algo se guarda.
export function Ficha({ f, vuelta, transferencias, ocupado, acciones: a }) {
  const [d, setD] = useState(null)
  const [otra, setOtra] = useState(0)
  useEffect(() => {
    let vivo = true
    pedir(`/api/anticipos/cliente?cliente_id=${f.cliente_id}${f.tipo === 'entrega' ? `&entrega_id=${f.id}` : ''}`).then(r => { if (vivo) setD(r) })
    return () => { vivo = false }
  }, [f.cliente_id, f.id, f.tipo, vuelta, otra])
  const c = d?.ok ? d.cuentas.find(x => x.id === f.id) || f : f
  const otras = d?.ok ? deudas(d.cuentas.filter(x => x.id !== f.id)) : []
  const chat = linkChat(f.telefono), paso = aFavor(c) && otras[0], cuanto = paso && Math.min(-c.saldo, paso.saldo)
  const espera = d && !d.ok ? <p className="cj-su">{d.mensaje} <button type="button" className="cz-liga" onClick={() => setOtra(otra + 1)}>Reintentar</button></p> : !d && <p className="cj-su">Cargando…</p>
  const pagado = !debe(c) && !aFavor(c)
  return (
    <div className="ec-fic">
      <div className="pv-col">
        {transferencias.length > 0 && (
          <section className="pv-vidrio cj-ta">
            <h2>{transferencias.length > 1 ? 'Transferencias' : 'Transferencia'} sin aplicar</h2>
            <div>{transferencias.map(t => (
              <button key={t.id} type="button" className="an-ir" onClick={() => a.transferencia(t.id)}>
                <span className="an-fot"><ReceiptText size={22} aria-hidden /></span>
                <span className="dm-q"><b>{t.monto ? fmt(t.monto) : 'No se lee el monto'}</b><span className={`ec-no ${haceDias(t.llego) > 2 ? 'ro' : ''}`}>Llegó {hace(t.llego)}</span></span>
                <ChevronRight size={22} aria-hidden />
              </button>
            ))}</div>
          </section>
        )}
        <section className="pv-vidrio cj-ta">
          <div className="dm-ar">
            <div className="ec-nom dm-q"><h2>{f.nombre}</h2><p className="cj-su">{f.telefono || 'Sin teléfono'}</p></div>
            {chat && <a className="pv-claro an-ver" href={chat} target="_blank" rel="noreferrer" aria-label={`Abrir el chat de ${f.nombre}`}><MessageCircle size={22} aria-hidden /></a>}
          </div>
          <div className="ec-din">
            <div><small>{aFavor(c) ? 'Tiene a favor' : pagado ? 'Pagado' : 'Debe'}</small><b className={pagado ? 'ok' : aFavor(c) ? 'az' : ''}>{fmt(pagado ? c.total : c.saldo)}</b></div>
            <div><small>Total {fmt(c.total)}</small><small>Abonado {fmt(c.pagado)}</small></div>
          </div>
          {!c.articulos && <p className="ec-avi am"><CircleAlert size={20} aria-hidden /><span>Pagó, pero ya no tiene artículos por cobrar en esta entrega.</span></p>}
          {debe(c) && <Abonar key={f.clave} c={c} ocupado={ocupado} onAbonar={a.abonar} />}
          {paso && <div className="ec-avi"><PiggyBank size={22} aria-hidden /><span>Debe {fmt(paso.saldo)} de {paso.tipo === 'entrega' ? 'la entrega del ' + larga(paso.fecha) : 'su apartado: ' + titulo(paso)}.</span><button type="button" className="pv-btn" disabled={ocupado} onClick={() => a.pasar(c, paso, cuanto)}>Pasar {fmt(cuanto)}</button></div>}
        </section>
      </div>
      <div className="pv-col">
        <section className="pv-vidrio cj-ta">
          <h2>{f.tipo === 'apartado' ? 'Lo que apartó' : 'Lo que compró'}</h2>
          <p className="cj-su">{f.tipo === 'apartado' ? `Apartado el ${larga(f.fecha)}, ${hace(f.fecha)}` : `Entrega del ${larga(f.fecha)}${c.recogio ? `, recogió el ${corta(c.recogio)}` : ''}`}</p>
          {f.tipo === 'apartado' ? <Articulo x={{ nombre: f.producto, piezas: f.piezas, precio: f.total, foto: f.foto, cobra: true }} /> : espera || (
            <div>
              {d.articulos.map(x => <Articulo key={x.id} x={x} />)}
              {c.envio > 0 && <Cargo t="Envío a domicilio" n={c.envio} />}
              {c.foraneo > 0 && <Cargo t="Envío foráneo" n={c.foraneo} />}
            </div>
          )}
        </section>
        {otras.length > 0 && (
          <section className="pv-vidrio cj-ta">
            <h2>También debe</h2>
            <div>{otras.map(x => (
              <button key={x.id} type="button" className="an-ir" onClick={() => a.otra(x, f)}>
                <Hoja c={x} /><span className="dm-q"><b>{titulo(x)}</b><span className="ec-no">{x.tipo === 'entrega' ? 'Pedido' : 'Apartado'}</span></span><span className="dm-m">{fmt(x.saldo)}</span><ChevronRight size={20} aria-hidden />
              </button>
            ))}</div>
          </section>
        )}
        <section className="pv-vidrio cj-ta">
          <h2>Lo que ha pagado</h2>
          {espera || (
            <div>
              {[...(c.pagos || [])].reverse().map(p => {
                const Icono = ICONO[p.metodo] || Landmark
                return (
                  <div key={p.id} className="an-pg"><Icono size={21} aria-hidden /><span className="dm-q">{fmt(p.monto)}<small>{corta(p.creado_en)}, {String(p.metodo || 'sin método').toLowerCase()}{DE[p.tipo] || ''}</small></span>
                    <button type="button" disabled={ocupado} onClick={() => a.cancelar(p, f)}>Cancelar</button></div>
                )
              })}
              {!c.pagos?.length && <p className="cj-su">Todavía no abona nada.</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

const NO_COBRA = { no_llego: 'No llegó', pendiente: 'En pausa', cancelado: 'Cancelado' }
function Articulo({ x }) {
  const { nombre, talla } = separarTalla(x.nombre || 'Sin descripción')
  return (
    <div className={`ec-art ${x.cobra ? '' : 'an-no'}`}><div>
      <span className="ec-mi"><Foto url={x.foto} />{x.piezas > 1 && <b>×{x.piezas}</b>}</span>
      <span className="dm-q"><b>{nombre}</b>{talla && <span className="ec-no">Talla {talla}</span>}{!x.cobra && <Sello tono="ojo">{NO_COBRA[String(x.estado).toLowerCase()] || 'No se cobra'}</Sello>}</span>
      <span className="dm-m">{x.cobra ? fmt(x.precio) : ''}</span>
    </div></div>
  )
}
const Cargo = ({ t, n }) => <div className="ec-art"><div><span className="dm-mi mas"><Truck size={22} aria-hidden /></span><span className="dm-q"><b>{t}</b></span><span className="dm-m">{fmt(n)}</span></div></div>
