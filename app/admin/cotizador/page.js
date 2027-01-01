'use client'
// Cotizador: se escriben los dólares y sale cuánto cobrar. El precio viene de
// la lista de Lalo (lib/precios/cotizar.js). No guarda nada en la base: lo
// último cotizado se queda en este aparato.
import '@/app/components/pedidos/Piezas'
import '@/app/components/cotizador/cotizador.css'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, DollarSign, FileText, Minus, Pencil, Plus, Receipt } from 'lucide-react'
import { Cerrar, Impuestos, Ventana } from '@/app/components/catalogo/Piezas'
import { fecha, hoyLocal, useAvisos } from '@/app/components/pedidos/Piezas'
import { IMPUESTOS, redondo } from '@/lib/catalogo/costo'
import { PORCENTAJE, TOPE, aNumero, cotizar, mensajePrecio } from '@/lib/precios/cotizar'
import { dejarPedido } from '@/lib/precios/pasarAPedido'

const ULTIMAS = 'cotizador_ultimas'
const HOY = 'cotizador_hoy' // el dólar y el impuesto puestos a mano valen solo ese día
const leer = llave => { try { return JSON.parse(localStorage.getItem(llave)) } catch { return null } }
const escribir = (llave, v) => { try { localStorage.setItem(llave, JSON.stringify(v)) } catch {} }

const VACIO = { usd: '', piezas: 1, nombre: '', ajuste: 0, modo: 'lista', porcentaje: PORCENTAJE }
const cuando = iso => {
  const d = new Date(iso)
  const dia = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  return dia === hoyLocal() ? `hoy, ${d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` : fecha(dia)
}

function deDonde(c, modo, porcentaje) {
  if (!c.dolares) return 'Escribe el precio en dólares.'
  if (c.deLista) return c.dolares === c.entero ? `Es el precio de $${c.entero} en tu lista.` : `$${c.dolares.toFixed(2)} sube a $${c.entero}, como en tu lista.`
  return modo === 'lista' ? `Tu lista llega a $${TOPE}: aquí se suma ${porcentaje}% a tu costo.` : `Tu costo más ${porcentaje}%, cerrado a $5.`
}

export default function Cotizador() {
  const router = useRouter()
  const { avisar, mensajes } = useAvisos()
  const [x, setX] = useState(VACIO)
  const [dolar, setDolar] = useState(null) // { tc, fecha, de }
  const [pct, setPct] = useState(8.6)
  const [ultimas, setUltimas] = useState([])
  const [ventana, setVentana] = useState(null)
  const [borrador, setBorrador] = useState('')

  useEffect(() => {
    const hoy = leer(HOY)
    const vale = hoy?.dia === hoyLocal() ? hoy : {}
    const guardadas = leer(ULTIMAS)
    // Se lee después de pintar: el servidor no conoce lo que hay en el aparato.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Array.isArray(guardadas)) setUltimas(guardadas)
    if (vale.pct != null) setPct(vale.pct)
    if (vale.tc > 0) { setDolar({ tc: vale.tc, de: 'mano' }); return }
    fetch('/api/cotizador/dolar').then(r => r.json()).catch(() => null)
      // Si mientras tanto se puso a mano, ese manda.
      .then(d => setDolar(a => a?.de === 'mano' ? a : (d?.ok && d.dolar) || { tc: 0, de: 'falta' }))
  }, [])

  const tc = dolar?.tc || 0
  const c = cotizar({ ...x, tc, pct })
  const mensaje = mensajePrecio({ ...x, ...c })
  const listo = c.total > 0 && tc > 0
  const pon = cambios => setX(a => ({ ...a, ...cambios }))
  const recordarHoy = cambios => { const h = leer(HOY); escribir(HOY, { ...(h?.dia === hoyLocal() ? h : {}), ...cambios, dia: hoyLocal() }) }

  const apuntar = () => {
    const nueva = { ...x, nombre: x.nombre.trim(), total: c.total, en: new Date().toISOString() }
    const lista = [nueva, ...ultimas.filter(u => u.nombre !== nueva.nombre || aNumero(u.usd) !== c.dolares)].slice(0, 6)
    setUltimas(lista)
    escribir(ULTIMAS, lista)
  }
  const copiar = async () => {
    try { await navigator.clipboard.writeText(mensaje) } catch { avisar('No se pudo copiar. Selecciona el mensaje y cópialo a mano.', true); return }
    apuntar()
    avisar('Mensaje copiado. Pégalo en WhatsApp.')
  }
  const hacerPedido = () => {
    const va = dejarPedido({ descripcion: x.nombre.trim(), cantidad: x.piezas, precio_usd: c.dolares, precio_venta_unitario: c.precio, tc, pct })
    if (!va) { avisar('No se pudo pasar a Pedidos en este navegador.', true); return }
    apuntar()
    router.push('/admin/pedidos')
  }
  const abrirDolar = () => { setBorrador(tc ? tc.toFixed(2) : ''); setVentana('dolar') }
  const guardarDolar = e => {
    e.preventDefault()
    const v = aNumero(borrador)
    // Un dedazo (200 o 2) echaría a perder todos los costos.
    if (v < 10 || v > 40) { avisar('Revisa el dólar: debe estar entre $10 y $40 pesos.', true); return }
    setDolar({ tc: v, de: 'mano' })
    recordarHoy({ tc: v })
    setVentana(null)
  }
  const cambiarPct = v => { const n = Math.min(50, aNumero(v)); setPct(v === '' ? '' : n); recordarHoy({ pct: n }) }
  const impuesto = IMPUESTOS.find(i => i.pct === Number(pct))

  return (
    <div className="pv ct pd cz">
      <div className="pv-marco">
        <header className="pv-vidrio pv-cab">
          <div className="pv-cab-titulo">
            <div>
              <p className="pv-suave" style={{ fontSize: 14, fontWeight: 600 }}>Estás en</p>
              <h1>Cotizador</h1>
            </div>
          </div>
          <div className="cz-datos">
            <button type="button" className="cz-dato" onClick={abrirDolar}><DollarSign size={22} aria-hidden /><span><small>Dólar</small><b>{tc ? `$${tc.toFixed(2)}` : dolar ? 'Ponlo aquí' : 'Buscando…'}</b></span><Pencil size={17} aria-hidden /></button>
            <button type="button" className="cz-dato" onClick={() => setVentana('impuesto')}><Receipt size={22} aria-hidden /><span><small>Impuesto</small><b>{impuesto ? impuesto.nombre : `${pct || 0}%`}</b></span><Pencil size={17} aria-hidden /></button>
          </div>
        </header>

        <div className="cz-dos">
          <div className="cz-col">
            <section className="pv-vidrio cz-t">
              <h2><label htmlFor="cz-usd">¿Cuánto cuesta en dólares?</label></h2>
              <label className="cz-usd">$<input id="cz-usd" inputMode="decimal" autoComplete="off" autoFocus placeholder="0" value={x.usd} onFocus={e => e.target.select()} onChange={e => pon({ usd: e.target.value.replace(/[^\d.,]/g, '').slice(0, 9), ajuste: 0 })} /><small>dólares</small></label>
              <div className="cz-ren">
                <span className="cz-et">Piezas</span>
                <div className="cz-aj" role="group" aria-label="Piezas">
                  <button type="button" aria-label="Quitar una pieza" disabled={x.piezas < 2} onClick={() => pon({ piezas: x.piezas - 1 })}><Minus size={19} aria-hidden /></button>
                  <b>{x.piezas}</b>
                  <button type="button" aria-label="Agregar una pieza" onClick={() => pon({ piezas: x.piezas + 1 })}><Plus size={19} aria-hidden /></button>
                </div>
              </div>
              <div>
                <span className="cz-et">El precio sale de</span>
                <div className="cz-chs">
                  {[['lista', 'Mi lista de precios'], ['porcentaje', 'Un porcentaje']].map(([k, t]) => <button key={k} type="button" className="ct-cat" aria-pressed={x.modo === k} onClick={() => pon({ modo: k, ajuste: 0 })}>{t}</button>)}
                </div>
              </div>
              {(x.modo === 'porcentaje' || c.entero > TOPE) && (
                <label>
                  <span className="cz-ren"><span className="cz-et">Le sumo a mi costo</span><b style={{ fontSize: 21, fontWeight: 800 }}>{x.porcentaje}%</b></span>
                  <input className="cz-ran" type="range" min="5" max="100" value={x.porcentaje} aria-label="Porcentaje sobre el costo" onChange={e => pon({ porcentaje: Number(e.target.value), ajuste: 0 })} />
                </label>
              )}
            </section>
            <section className="pv-vidrio cz-t cz-hist">
              <h2>Lo último que cotizaste</h2>
              {ultimas.length ? (
                <div>
                  {ultimas.map(u => (
                    <button key={u.en} type="button" className="cz-hi" onClick={() => { setX({ ...VACIO, ...Object.fromEntries(Object.keys(VACIO).map(k => [k, u[k] ?? VACIO[k]])) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
                      <span><b>{u.nombre || 'Sin nombre'}</b><small className="cz-su">${aNumero(u.usd).toFixed(2)} dólares{u.piezas > 1 ? `, ${u.piezas} piezas` : ''}, {cuando(u.en)}</small></span>
                      <strong>{redondo(u.total)}</strong>
                    </button>
                  ))}
                </div>
              ) : <p className="cz-su">Aquí quedan los precios que copies o pases a un pedido.</p>}
            </section>
          </div>

          <section className="pv-vidrio cz-t">
            <h2>Cóbralo en</h2>
            <div className="cz-ren">
              <div className={`cz-pre ${c.total >= 10000 ? 'cz-largo' : ''}`} aria-live="polite">{redondo(c.total)}</div>
              <div className="cz-aj" role="group" aria-label="Ajustar el precio">
                <button type="button" aria-label="Bajar 5 pesos" disabled={c.precio <= 5} onClick={() => pon({ ajuste: x.ajuste - 5 })}><Minus size={19} aria-hidden /></button>
                <b>$5</b>
                <button type="button" aria-label="Subir 5 pesos" disabled={!c.precio} onClick={() => pon({ ajuste: x.ajuste + 5 })}><Plus size={19} aria-hidden /></button>
              </div>
            </div>
            <div className="cz-nota cz-su">
              {x.piezas > 1 && c.precio > 0 && <span>{redondo(c.precio)} cada pieza.</span>}
              {x.ajuste && c.precio
                ? <><span>Le {x.ajuste > 0 ? 'subiste' : 'bajaste'} {redondo(Math.abs(x.ajuste))} {x.piezas > 1 ? 'a cada una' : 'al precio'}.</span><button type="button" onClick={() => pon({ ajuste: 0 })}>Regresar al original</button></>
                : <span>{deDonde(c, x.modo, x.porcentaje)}</span>}
            </div>
            {listo && (
              <div className="cz-bal">
                <div className="cz-ren"><span>Te cuesta <b>{redondo(c.costoTotal)}</b></span><span className={c.gana < 0 ? 'cz-pierde' : 'cz-gana'}>{c.gana < 0 ? 'Pierdes' : 'Ganas'} <b>{redondo(Math.abs(c.gana))}</b></span></div>
                <div className={`cz-par ${c.gana < 0 ? 'cz-mal' : ''}`} aria-hidden><i style={{ width: `${Math.min(100, (c.costoTotal / c.total) * 100)}%` }} /></div>
                <p style={{ marginTop: 12 }}>{c.gana < 0 ? 'Estás cobrando menos de lo que te cuesta.' : `De cada $100 que cobras, te quedan $${c.deCada100}.`}</p>
              </div>
            )}
            {!tc && dolar && <p className="cz-su">Falta el dólar para saber tu costo. Ponlo arriba.</p>}
            <label><span className="cz-et">Nombre del artículo, si quieres</span><input className="cz-tx" placeholder="Ej. Termo Owala 24 oz" value={x.nombre} onChange={e => pon({ nombre: e.target.value })} /></label>
            {c.total > 0 && <div className="cz-msj"><span>Mensaje para el cliente</span><p>{mensaje}</p></div>}
            <div className="cz-botones">
              <button type="button" className="pv-btn cz-ve" disabled={!c.total} onClick={copiar}><Copy size={20} aria-hidden />Copiar mensaje</button>
              <button type="button" className="pv-claro" disabled={!listo} onClick={hacerPedido}><FileText size={20} aria-hidden />Hacer pedido</button>
            </div>
          </section>
        </div>
        {mensajes}
      </div>

      {ventana === 'dolar' && (
        <Ventana titulo="¿A cómo está el dólar?" onCerrar={() => setVentana(null)}>
          <form className="cz-t" onSubmit={guardarDolar}>
            <div className="cz-ren" style={{ flexWrap: 'nowrap' }}><h2>¿A cómo está el dólar?</h2><Cerrar onClick={() => setVentana(null)} /></div>
            <p className="cz-su">{dolar?.de === 'mano' ? 'Lo pusiste hoy. ' : dolar?.tc ? `Viene del último ${dolar.de === 'pedido' ? 'pedido' : 'artículo'} que registraste${dolar.fecha ? `, el ${fecha(dolar.fecha)}` : ''}. ` : ''}Si lo cambias, vale por hoy en este aparato. Los precios de tu lista no se mueven.</p>
            <label className="cz-usd">$<input inputMode="decimal" autoComplete="off" autoFocus aria-label="Pesos por dólar" value={borrador} onFocus={e => e.target.select()} onChange={e => setBorrador(e.target.value)} /><small>pesos</small></label>
            <button type="submit" className="pv-btn pv-cobrar">Usar este</button>
          </form>
        </Ventana>
      )}
      {ventana === 'impuesto' && (
        <Ventana titulo="Impuesto de la compra" onCerrar={() => setVentana(null)}>
          <div className="cz-t">
            <div className="cz-ren" style={{ flexWrap: 'nowrap' }}><h2>Impuesto de la compra</h2><Cerrar onClick={() => setVentana(null)} /></div>
            <Impuestos pct={pct} onCambiar={cambiarPct} />
            <button type="button" className="pv-btn pv-cobrar" onClick={() => setVentana(null)}>Listo</button>
          </div>
        </Ventana>
      )}
    </div>
  )
}
