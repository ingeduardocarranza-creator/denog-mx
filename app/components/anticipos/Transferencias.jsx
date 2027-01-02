'use client'
import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronRight, CircleAlert, CircleCheck, Copy, ExternalLink, FileText, History, Link2, MessageCircle, PiggyBank, ReceiptText } from 'lucide-react'
import { OPCIONES_CUENTA, deClave } from '@/lib/comprobantes/destino'
import { deudas, duda, paraFavor, proponer, r2, suma } from '@/lib/anticipos/reparto'
import { plural } from '@/lib/estadosCuenta/lista'
import { Cuenta, Dinero, Hoja, Segmentos, corta, fmt, h12, haceDias, larga, linkChat, pedir, titulo } from './Partes'

const nombreCuenta = k => { const { persona, banco } = deClave(k); return `${persona?.corto.split(' ')[0] || 'Sin nombre'} ${banco?.nombre || ''}` }
// Lo que se lee a medias se agrupa por lo que sí se leyó ("Andrea", "BBVA").
const grupo = t => t.cuenta || [t.persona || '', t.banco || ''].join('|')
const nombreT = t => t.cliente?.nombre || t.wa.nombre || t.wa.telefono || 'Sin nombre'
const porFecha = (a, b) => `${b.fecha}${b.hora || ''}`.localeCompare(`${a.fecha}${a.hora || ''}`)

function destino(t, cuentas) {
  const partes = proponer(t.monto, cuentas), l = deudas(cuentas).filter(c => partes[c.id])
  const corto = c => (c.tipo === 'entrega' ? corta(c.fecha) : 'su apartado')
  return l.length > 1 ? `Se reparte entre ${l.map(corto).join(' y ')}` : l[0]?.tipo === 'apartado' ? `Apartado: ${titulo(l[0])}` : `Entrega ${corta(l[0]?.fecha)}`
}

function Renglon({ t, cuentas, marcada, ocupado, conCuenta, onMarcar, onAplicar, onAbrir }) {
  const d = duda(t, cuentas), n = nombreT(t)
  return (
    <div className={`an-rr ${marcada && !d ? 'si' : ''}`}>
      {d ? <span className="an-mk" /> : <button type="button" className="an-mk" role="checkbox" aria-checked={!!marcada} aria-label={`Palomear la de ${n}`} disabled={ocupado} onClick={onMarcar}><i><Check size={20} aria-hidden /></i></button>}
      <span className="an-fh"><b>{corta(t.fecha)}</b><small>{t.leida ? h12(t.hora) || 'sin hora' : 'llegó ese día'}</small>{t.dice && <small>dice {corta(t.dice)}</small>}</span>
      <b className="dm-m">{t.monto ? fmt(t.monto) : '¿?'}</b>
      <button type="button" className="dm-q" onClick={onAbrir}><b>{n}</b><span className={`ec-no ${d ? 'am' : ''}`}>{d || destino(t, cuentas)}</span></button>
      {conCuenta && <span className="an-ets"><Cuenta persona={t.persona} banco={t.banco} /></span>}
      <button type="button" className="an-fot" aria-label={`Ver la foto de ${n}`} onClick={onAbrir}><ReceiptText size={22} aria-hidden /></button>
      {d ? <button type="button" className="pv-claro am" onClick={onAbrir}>Revisar</button> : <button type="button" className="pv-claro" disabled={ocupado} onClick={onAplicar}>Aplicar</button>}
    </div>
  )
}

export function FranjaT({ lista, leyendo, onAplicadas }) {
  return (
    <section className="pv-vidrio ec-av">
      <div className="cz-cifras">
        <div className="dm-dt"><small>Por aplicar</small><b>{fmt(suma(lista, t => t.monto))}</b></div>
        <div className="dm-dt"><small>Transferencias</small><b>{lista.length}</b></div>
        <div className="dm-dt"><small>Más de 2 días</small><b>{lista.filter(t => haceDias(t.llego) > 2).length}</b></div>
      </div>
      {leyendo && <span className="cj-su" role="status">Leyendo fechas y cuentas…</span>}
      <button type="button" className="ec-lim" onClick={onAplicadas}><History size={24} aria-hidden /><span><small>Para consultar</small><b>Ya aplicadas</b></span></button>
    </section>
  )
}

// Agrupadas por la cuenta a la que llegaron, para revisar app por app.
export function Transferencias({ lista, cuentasDe, hecho, ocupado, avance, onAplicar, onAbrir, onDeshacer }) {
  const [cta, setCta] = useState(null)
  const [orden, setOrden] = useState('cta')
  const [si, setSi] = useState({})
  const grupos = useMemo(() => {
    const m = new Map()
    for (const t of lista) { const k = grupo(t); m.set(k, [...(m.get(k) || []), t]) }
    // Las cuentas completas primero; al final lo que no se alcanza a leer.
    const falta = k => k.split('|').filter(x => !x).length
    return [...m].sort(([a], [b]) => falta(a) - falta(b) || nombreCuenta(a).localeCompare(nombreCuenta(b)))
  }, [lista])
  const lista1 = t => !duda(t, cuentasDe(t))
  const solo = grupos.some(([k]) => k === cta) ? cta : null
  const marcadas = lista.filter(t => si[t.id] && lista1(t))
  const aplicar = l => { onAplicar(l); setSi({}) }
  const renglon = (t, conCuenta) => <Renglon key={t.id} t={t} cuentas={cuentasDe(t)} conCuenta={conCuenta} marcada={si[t.id]} ocupado={ocupado} onMarcar={() => setSi(s => ({ ...s, [t.id]: !s[t.id] }))} onAplicar={() => onAplicar([t])} onAbrir={() => onAbrir(t.id)} />
  const aviso = hecho && <div className="cj-bien an-hecho" role="status"><CircleCheck size={22} aria-hidden /><span>{hecho.texto}</span><button type="button" className="pv-claro" disabled={ocupado} onClick={onDeshacer}>Deshacer</button></div>

  if (!lista.length) return <>{aviso}<section className="pv-vidrio cj-ta"><p className="cj-bien"><CircleCheck size={22} aria-hidden />Todas las transferencias ya están aplicadas.</p></section></>
  return (
    <>
      {aviso}
      <section className="pv-vidrio an-fil">
        <div className="an-cts" role="group" aria-label="Ver solo una cuenta">
          <button type="button" aria-pressed={solo === null} onClick={() => setCta(null)}><b>Todas</b><small>{lista.length}</small></button>
          {grupos.map(([k, l]) => {
            const { persona, banco } = deClave(k)
            return <button key={k} type="button" aria-pressed={solo === k} onClick={() => setCta(k)}><b>{persona && <i style={{ background: persona.color }} aria-hidden />}{k === '|' ? 'No se lee' : persona && banco ? nombreCuenta(k) : persona ? `${persona.corto.split(' ')[0]}, sin banco` : `${banco.nombre}, sin nombre`}</b><small>{plural(l.length, 'transferencia', 'transferencias')}</small></button>
          })}
        </div>
        <div className="an-ord"><span className="cj-su">Ordenar por</span><Segmentos nombre="Ordenar por" opciones={[['cta', 'Cuenta'], ['fec', 'Fecha'], ['cli', 'Cliente']]} valor={orden} onCambiar={setOrden} /></div>
      </section>
      {orden === 'cta' ? grupos.filter(([k]) => solo === null || k === solo).map(([k, l]) => {
        const p = l.filter(lista1), todas = p.length > 0 && p.every(t => si[t.id]), [persona, banco] = k.split('|')
        return (
          <section key={k} className="pv-vidrio cj-ta">
            <div className="an-cab">
              <div className="an-ets"><Cuenta persona={persona} banco={banco} /></div>
              <span className="cj-su">{plural(l.length, 'transferencia', 'transferencias')}, {fmt(suma(l, t => t.monto))}</span>
              {p.length > 1 && <button type="button" className="pv-claro" disabled={ocupado} onClick={() => setSi(s => ({ ...s, ...Object.fromEntries(p.map(t => [t.id, !todas])) }))}>{todas ? 'Quitar palomitas' : 'Palomear todas'}</button>}
            </div>
            <div>{[...l].sort(porFecha).map(t => renglon(t))}</div>
          </section>
        )
      }) : (
        <section className="pv-vidrio cj-ta"><div>{lista.filter(t => solo === null || grupo(t) === solo).sort(orden === 'fec' ? porFecha : (a, b) => nombreT(a).localeCompare(nombreT(b), 'es') || porFecha(a, b)).map(t => renglon(t, true))}</div></section>
      )}
      {(marcadas.length > 0 || avance) && (
        <div className="an-peg">
          {avance ? <span role="status"><b>Aplicando {avance.ya} de {avance.total}</b><small>No cierres la página</small></span> : <span><b>{plural(marcadas.length, 'palomeada', 'palomeadas')}</b><small>{fmt(suma(marcadas, t => t.monto))}</small></span>}
          <button type="button" className="pv-btn ve" disabled={ocupado} onClick={() => aplicar(marcadas)}><Check size={22} aria-hidden />Aplicar{!avance && ` ${marcadas.length}`}</button>
        </div>
      )}
    </>
  )
}

// ── Revisar una ──────────────────────────────────────────────────────────
function Recibo({ t, ocupado, onCuenta }) {
  const [otra, setOtra] = useState(false)
  const chat = linkChat(t.wa.telefono)
  return (
    <section className="pv-vidrio cj-ta">
      <div className="an-ets"><Cuenta persona={t.persona} banco={t.banco} /></div>
      {t.foto ? (
        <a className="an-rec" href={t.foto} target="_blank" rel="noreferrer" aria-label="Abrir el comprobante completo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {!t.pdf && <img src={t.foto} alt="Comprobante" />}
          <span>{t.pdf ? <><FileText size={20} aria-hidden />Abrir el PDF</> : <><ExternalLink size={18} aria-hidden />Ver completa</>}</span>
        </a>
      ) : <p className="cj-su">No hay foto de este comprobante.</p>}
      <dl className="an-dl">
        <div><dt>Mandó</dt><dd>{t.wa.nombre || t.wa.telefono}</dd></div>
        {t.ordenante && <div><dt>De</dt><dd>{t.ordenante}</dd></div>}
        <div><dt>{t.leida ? 'Fecha' : 'Llegó'}</dt><dd>{larga(t.fecha)}{t.hora && `, ${h12(t.hora)}`}</dd></div>
        {t.referencia && <div><dt>Referencia</dt><dd>{t.referencia}</dd></div>}
      </dl>
      {t.dice && <p className="cj-su">El comprobante dice {larga(t.dice)}: el banco le pone el siguiente día hábil.</p>}
      {!t.leida && <p className="cj-su">En la foto no se lee la fecha. Esta es cuando llegó por WhatsApp.</p>}
      {(!t.cuenta || otra) ? (
        <>
          <h2>¿A qué cuenta llegó?</h2>
          <div className="an-ops">{OPCIONES_CUENTA.map(k => <button key={k} type="button" className="dm-op" aria-pressed={t.cuenta === k} disabled={ocupado} onClick={() => { setOtra(false); onCuenta(k) }}><b>{nombreCuenta(k)}</b></button>)}</div>
        </>
      ) : <button type="button" className="cz-liga" onClick={() => setOtra(true)}>Llegó a otra cuenta</button>}
      {chat && <a className="pv-claro dm-g" href={chat} target="_blank" rel="noreferrer"><MessageCircle size={20} aria-hidden />Ver el chat</a>}
    </section>
  )
}

function Quien({ t, onElegir }) {
  const [q, setQ] = useState('')
  const [r, setR] = useState(null)
  useEffect(() => {
    let vivo = true
    const reloj = setTimeout(() => pedir(`/api/anticipos/quien?monto=${t.monto || 0}&q=${encodeURIComponent(q.trim())}`).then(x => { if (vivo) setR(x) }), q ? 300 : 0)
    return () => { vivo = false; clearTimeout(reloj) }
  }, [q, t.monto])
  return (
    <section className="pv-vidrio cj-ta">
      <h2>¿De quién es?</h2>
      <p className="cj-su">La mandó {t.wa.nombre || 'un número'}, {t.wa.telefono}.</p>
      <input type="search" className="dm-tx" placeholder="Nombre o teléfono del cliente" aria-label="Buscar cliente" value={q} onChange={e => setQ(e.target.value)} />
      {!r ? <p className="cj-su" role="status">Buscando…</p> : !r.ok ? <p className="dm-msg mal">{r.mensaje}</p> : (
        <div>
          {!q.trim() && r.clientes.length > 0 && <p className="cj-su">{r.clientes.length === 1 ? 'Alguien debe' : 'Deben'} justo esa cantidad:</p>}
          {r.clientes.map(c => (
            <button key={c.id} type="button" className="ec-cl" onClick={() => onElegir(c)}>
              <span className="dm-q"><b>{c.nombre}</b><span className={`ec-no ${c.justo ? 'ok' : ''}`}>{c.justo ? `Debe justo ${fmt(t.monto)}` : c.debe > 0 ? `Debe ${fmt(c.debe)}` : 'No debe nada'}</span></span><ChevronRight size={20} aria-hidden />
            </button>
          ))}
          {!r.clientes.length && <p className="cj-su">{q.trim() ? 'Nadie con ese nombre o teléfono.' : 'Escribe su nombre para buscarlo.'}</p>}
        </div>
      )}
    </section>
  )
}

function Reparto({ t, cuentas, ocupado, onAplicar }) {
  const l = deudas(cuentas), [monto, setMonto] = useState(t.monto || ''), total = r2(monto)
  const [corrige, setCorrige] = useState(!t.monto)
  const [mano, setMano] = useState(null) // lo que se escribió; si no, lo propuesto
  const propuesto = proponer(total, cuentas), partes = mano || propuesto
  const usado = suma(l, c => partes[c.id]), queda = r2(total - usado)
  const mal = l.some(c => Number(partes[c.id] || 0) > c.saldo + 0.01 || Number(partes[c.id] || 0) < 0), lleno = l.every(c => r2(partes[c.id]) >= c.saldo - 0.01)
  const favor = paraFavor(cuentas), sobra = queda > 0.01 && lleno, ok = total > 0 && !mal && (Math.abs(queda) < 0.01 || (sobra && !!favor))
  const aviso = !(total > 0) ? 'Escribe de cuánto fue la transferencia.' : mal ? 'Un monto pasa de lo que debe ahí.'
    : sobra ? (favor ? `${l.length ? 'Ya no debe nada más. Sobran' : 'No debe nada. Los'} ${fmt(queda)} ${l.length ? 'y ' : ''}quedan a su favor en la entrega del ${larga(favor.fecha)}.` : 'No tiene ninguna entrega donde dejar ese dinero.')
    : ok ? 'Todo repartido, no sobra nada.' : queda > 0 ? `Faltan ${fmt(queda)} por repartir.` : `Te pasaste por ${fmt(queda)}.`
  const bien = ok && !sobra
  const aplicar = () => onAplicar({
    monto: total, partes: l.filter(c => r2(partes[c.id]) > 0).map(c => ({ cuenta: c.id, monto: r2(partes[c.id]) })),
    ...(sobra ? { a_favor: { cuenta: favor.id, monto: queda } } : {}),
  })
  return (
    <>
      {corrige ? <><h2>¿De cuánto fue?</h2><Dinero nombre="Monto de la transferencia" valor={monto} onCambiar={v => { setMonto(v); setMano(null) }} /></> : <div className="dm-cq"><b>Transferencia de {fmt(total)}</b><button type="button" className="cz-liga" onClick={() => setCorrige(true)}>Corregir monto</button></div>}
      {l.length > 0 && (
        <>
          <h2>¿A dónde va el dinero?</h2>
          <div>{l.map(c => (
            <div key={c.id} className="an-des"><Hoja c={c} /><span><b>{titulo(c)}</b><span className="ec-no">{c.tipo === 'apartado' ? 'Apartado, debe' : 'Debe'} {fmt(c.saldo)}</span></span>
              <Dinero nombre={`Monto para ${titulo(c)}`} placeholder="0" valor={partes[c.id] || ''} onCambiar={v => setMano({ ...partes, [c.id]: v === '' ? 0 : v })} /></div>
          ))}</div>
        </>
      )}
      <p className={bien ? 'cj-bien' : 'ec-avi am'} role="status">{bien ? <Check size={20} aria-hidden /> : sobra && ok ? <PiggyBank size={20} aria-hidden /> : <CircleAlert size={20} aria-hidden />}<span>{aviso}</span></p>
      <button type="button" className="pv-btn dm-g ve" disabled={ocupado || !ok} onClick={aplicar}><Check size={22} aria-hidden />{ocupado ? 'Aplicando…' : l.length || !ok ? `Aplicar${total > 0 ? ` ${fmt(total)}` : ''}` : `Dejar ${fmt(total)} a su favor`}</button>
    </>
  )
}

export function Revisar({ t, cuentas, ocupado, acciones: a }) {
  const l = deudas(cuentas), x = t.repetida
  return (
    <div className="an-tra">
      <Recibo t={t} ocupado={ocupado} onCuenta={k => a.cuenta(t, k)} />
      <div className="pv-col">
        {!t.cliente ? <Quien t={t} onElegir={c => a.cliente(t, c)} /> : (
          <section className="pv-vidrio cj-ta">
            <div className="dm-ar">
              <div className="ec-nom dm-q"><h2>{t.cliente.nombre}</h2><p className="cj-su">{l.length ? `Debe ${fmt(suma(l, c => c.saldo))} en ${plural(l.length, 'cuenta', 'cuentas')}` : 'No debe nada en ninguna entrega ni apartado'}</p></div>
              <button type="button" className="pv-claro" disabled={ocupado} onClick={() => a.cliente(t, null)}>No es suya</button>
            </div>
            {t.ajena && <p className="ec-avi am"><CircleAlert size={20} aria-hidden /><span>El comprobante dice que la recibió {t.ajena}, no Andrea ni Eduardo.</span></p>}
            {t.gemela && <p className="ec-avi am"><Copy size={20} aria-hidden /><span>Mandó esta misma transferencia dos veces. Aplica solo una.</span></p>}
            {x && <p className="ec-avi am"><Copy size={20} aria-hidden /><span>Ya hay un pago de {fmt(x.monto)} del {larga(x.fecha)}{x.ligado ? ', que ya tiene su comprobante' : ''}. Puede ser el mismo dinero.</span></p>}
            {x && !x.ligado && <button type="button" className="pv-btn dm-g" disabled={ocupado} onClick={() => a.ligar(t, x.id)}><Link2 size={20} aria-hidden />Es el mismo, juntarlos</button>}
            {((x && x.ligado) || t.gemela) && <button type="button" className="pv-btn dm-g" disabled={ocupado} onClick={() => a.quitar(t, 'Repetida')}>Está repetida, quitarla</button>}
            <Reparto key={`${t.cliente.id}${l.map(c => c.saldo)}`} t={t} cuentas={cuentas} ocupado={ocupado} onAplicar={d => a.aplicar(t, d)} />
          </section>
        )}
        <div className="an-dos">
          {t.cliente ? <button type="button" className="pv-claro" disabled={ocupado} onClick={() => a.yaCobrada(t)}>Ya estaba cobrada</button> : <span />}
          <button type="button" className="pv-claro dm-rojo" disabled={ocupado} onClick={() => a.noEra(t)}>No es comprobante</button>
        </div>
      </div>
    </div>
  )
}
