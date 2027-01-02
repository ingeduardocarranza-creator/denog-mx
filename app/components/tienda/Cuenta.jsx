'use client'
import '../pos/vidrio.css'
import '../caja/caja.css'
import '../domicilios/domicilios.css'
// Tarjetas y ventanas de la cuenta del cliente: las usan Inicio y Mi cuenta.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { create as crearMatrizQR } from 'qrcode/lib/core/qrcode.js'
import { Banknote, Check, CircleCheck, Copy, Landmark, MapPin, MessageCircle, QrCode } from 'lucide-react'
import Seguimiento from '../../seguimiento/[token]/Seguimiento'
import { Tira } from '../domicilios/Partes'
import { fotoDe } from '../../../lib/mercadito/estudio'
import { CONFIRMADOS, totalPedidoMercadito } from '../../../lib/cliente/cuenta'
import Saldo from './Saldo'
import { cuantos, diaLargo, diaMes, dinero, Hojita, Mini, Pasos, Renglon, Ventana } from './Piezas'

const WA = 'https://wa.me/526625486432'
const fotoPedido = (p) => p.imagen_url_firmada || (p.imagen_url?.startsWith('http') ? p.imagen_url : null)
const Suma = ({ filas }) => <div className="sum">{filas.filter(Boolean).map(([t, n, fuerte]) => <div key={t} className={fuerte ? 'tt' : ''}>{t}<b>{typeof n === 'number' ? dinero(n) : n}</b></div>)}</div>

export function TarjetaPago({ cuenta, onVer }) {
  const { hoy, luego, codigo } = cuenta
  const t = hoy > 0 ? 'Para pagar hoy' : luego > 0 ? 'Al llegar tu entrega' : 'Todo pagado'
  return (
    <section className="tar">
      <div className="ar">{t}</div>
      <Saldo key={`${t}${hoy || luego}`} cliente={cuenta.cliente.id} tipo={t} cantidad={hoy || luego} />
      <div className="par" style={codigo ? undefined : { gridTemplateColumns: '1fr' }}>
        <button type="button" className="cl" onClick={() => onVer({ v: 'pagar' })}>Cómo pagar</button>
        {codigo && <button type="button" onClick={() => onVer({ v: 'codigo' })}><QrCode size={20} />Mi código</button>}
      </div>
    </section>
  )
}

const Avisos = ({ e }) => (e.pendientes.length || e.cancelados.length ? (
  <div className="chis">
    {e.pendientes.length > 0 && <span className="chi">{e.pendientes.length === 1 ? '1 aún no llega' : `${e.pendientes.length} aún no llegan`}</span>}
    {e.cancelados.length > 0 && <span className="chi r">{cuantos(e.cancelados.length, 'cancelado', 'cancelados')}</span>}
  </div>
) : null)

export function TarjetaEntrega({ e, onVer }) {
  const todos = e.items.length ? e.porRecoger : [...e.pendientes, ...e.cancelados]
  const titulo = e.lista ? 'Lista para recoger' : e.items.length ? 'Viene en camino' : 'Con artículos pendientes'
  return (
    <section className="hoja" id={`entrega-${e.entrega_id || e.fecha}`} style={{ scrollMarginTop: 20 }}>
      <button type="button" className="ent" onClick={() => onVer({ v: 'entrega', k: e.k })} style={{ alignItems: 'center' }}>
        <Hojita fecha={e.fecha} />
        <span className="q"><h3>{titulo}</h3><p>{cuantos(todos.length, 'artículo', 'artículos')}</p></span>
        {e.items.length > 0 && <span className="m"><small>{e.falta === 0 ? 'Ya está' : e.lista ? 'Falta' : 'Al llegar'}</small>{e.falta === 0 ? 'Pagada' : dinero(e.falta)}</span>}
      </button>
      <div className="mins">{todos.slice(0, 4).map((p) => <Mini key={p.id} url={fotoPedido(p)} cantidad={p.cantidad} nombre={p.descripcion} onClick={() => onVer({ v: 'entrega', k: e.k })} />)}{todos.length > 4 && <span className="nota">+{todos.length - 4}</span>}</div>
      <Avisos e={e} />
      {e.items.length > 0 && <Pasos van={e.lista ? 3 : 2} />}
    </section>
  )
}

const TERMINA = { tienda: 'Para recoger', entrega: 'En tu entrega', domicilio: 'A tu casa' }
export const PedidoPorConfirmar = ({ p }) => (
  <section className="hoja">
    <h3>Pedido {p.folio}<span className="est">Por confirmar</span></h3>
    <div className="lis">{(p.items || []).map((i, n) => <Renglon key={n} id={i.producto_id} foto={i.imagen_url} nombre={i.nombre} cantidad={i.cantidad} precio={(i.precio_unitario || 0) * (i.cantidad || 1)} />)}</div>
    <Pasos van={1} pasos={['Recibido', 'Confirmado', TERMINA[p.recibir] || 'Listo']} />
    <p className="nota">Estamos revisando que esté en la tienda. Todavía no pagues: se suma a tu cuenta al confirmarlo.</p>
  </section>
)

export const SinAlcanzar = ({ p }) => (
  <section className="hoja">
    <h3>{p.faltantes.length === 1 ? 'Ya no alcanzamos a apartarlo' : 'Ya no alcanzamos a apartarlos'}</h3>
    <div className="lis">{p.faltantes.map((i, n) => <Renglon key={n} id={i.producto_id} foto={i.imagen_url} nombre={i.nombre} cantidad={i.cantidad} nota="No se te cobra" />)}</div>
    <p className="nota">Se vendió antes en la tienda.{p.estado === 'cancelado' ? '' : ' Lo demás de tu pedido sí está apartado.'}</p>
    <Link className="cla" href="/mercadito">Ver qué más hay</Link>
  </section>
)

const DOM = { pendiente: ['Por confirmar', 1], confirmado: ['Confirmado', 2], en_camino: ['En camino', 3] }
const cuentaDom = (d) => {
  const grupos = {}
  ;(d.productos_detalle || []).forEach((p) => { (grupos[p.entrega_id] ||= { id: p.entrega_id, fecha: p.entregas?.fecha_entrega, items: [], total: 0 }).items.push(p); grupos[p.entrega_id].total += p.precio_venta || 0 })
  const g = Object.values(grupos).sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''))
  const mk = (d.mercadito_detalle || []).reduce((s, m) => s + totalPedidoMercadito(m), 0)
  const ap = (d.apartados_detalle || []).reduce((s, a) => s + (Number(a.saldo) || 0), 0)
  const prod = g.reduce((s, x) => s + x.total, 0)
  // Todo lo abonado a cada entrega, sin pasar de su total: lo que sobra en una no paga otra.
  const pagado = g.reduce((s, x) => s + Math.min(x.total, Number(d.pagado_por_entrega?.[x.id]) || 0), 0)
  const envio = d.costo_envio || 0
  return { g, mk, ap, prod, pagado, envio, paga: Math.max(0, prod + mk + ap + envio - pagado) }
}

// Lo que va en un domicilio. No trae fotos: se toman de sus pedidos.
const llevaDom = (d, cuenta) => {
  const suyo = Object.fromEntries(cuenta.pedidos.map((p) => [p.id, p]))
  return [
    ...(d.productos_detalle || []).map((p, n) => ({ clave: `e${n}`, nombre: p.descripcion, cantidad: p.cantidad || 1, precio: p.precio_venta, foto: fotoPedido(suyo[p.id] || p), fragil: !!suyo[p.id]?.apartado_fragil, nota: p.estado?.toLowerCase() === 'entregado' ? 'Ya lo recogiste' : '' })),
    ...(d.mercadito_detalle || []).flatMap((m) => (m.items || []).map((i, n) => ({ clave: `${m.id}${n}`, id: i.producto_id, nombre: i.nombre, cantidad: i.cantidad, precio: (i.precio_unitario || 0) * (i.cantidad || 0), foto: fotoDe(i.producto_id, i.imagen_url, true)?.src || null, url: i.imagen_url, nota: CONFIRMADOS.includes(m.estado) ? '' : 'Por confirmar' }))),
    ...(d.apartados_detalle || []).map((a) => ({ clave: a.id, nombre: a.nombre, cantidad: a.cantidad, precio: a.saldo, foto: a.foto })),
  ]
}

// Mismas piezas que la tarjeta de reparto del panel.
export function TarjetaDomicilio({ d, cuenta, onVer }) {
  const [t, n] = DOM[d.estado] || [d.estado, 1]
  const abrir = () => onVer({ v: 'domicilio', k: d.id })
  return (
    <>
      {d.estado === 'en_camino' && d.seguimiento_token && <Seguimiento token={d.seguimiento_token} compacto />}
      <section className="hoja dm-hero dmc">
        <div className="dm-ar">
          <Hojita fecha={d.fecha_preferida} />
          <span className="dm-q"><span className="dm-et">{t}</span><h2>Tu domicilio</h2><span className="cj-su">{d.horario}</span></span>
          <span className="dm-cob"><small>Al recibir</small><b>{dinero(cuentaDom(d).paga)}</b></span>
        </div>
        <div className="dm-ir">
          <a className="dm-mapa" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.lat && d.lng ? `${d.lat},${d.lng}` : `${d.direccion}, ${d.colonia}, Hermosillo`)}`} target="_blank" rel="noreferrer"><MapPin size={24} /><span><b>{d.direccion}</b>{d.colonia}{d.referencias && <small>{d.referencias}</small>}</span></a>
          <a className="dm-tel" href={WA} target="_blank" rel="noreferrer"><MessageCircle size={24} /><b>WhatsApp</b></a>
        </div>
        <Tira items={llevaDom(d, cuenta).filter((i) => i.nota !== 'Ya lo recogiste')} nombre="tu domicilio" onVer={abrir} />
        <Pasos van={n} pasos={['Pedido', 'Confirmado', 'En camino']} />
        <button type="button" className="pv-claro dm-g" onClick={abrir}>Ver el detalle</button>
      </section>
    </>
  )
}

export function Apartados({ cuenta }) {
  const { apartados, confirmados, saldoAp, saldoMk } = cuenta
  const itemsMk = confirmados.flatMap((p) => p.items || [])
  const dadoMk = confirmados.reduce((s, p) => s + (Number(p.pagado) || 0), 0)
  return (
    <>
      {apartados.length > 0 && <section className="hoja"><h3>Apartado en la tienda</h3>
        <div className="lis">{apartados.map((a) => <Renglon key={a.id} id={a.producto_id} foto={a.imagen_url} nombre={a.nombre} cantidad={a.cantidad} precio={a.total} nota={a.pagado > 0 ? `Diste ${dinero(a.pagado)}` : ''} />)}</div>
        <Suma filas={[['Falta', saldoAp, 1]]} /></section>}
      {itemsMk.length > 0 && <section className="hoja"><h3>Del Mercadito<span className="est v">Listo para recoger</span></h3>
        <div className="lis">{itemsMk.map((i, n) => <Renglon key={n} id={i.producto_id} foto={i.imagen_url} nombre={i.nombre} cantidad={i.cantidad} fragil={i.apartado_fragil} precio={(i.precio_unitario || 0) * (i.cantidad || 1)} />)}</div>
        <Suma filas={[dadoMk > 0 && ['Ya pagaste', dadoMk], ['Falta', saldoMk, 1]]} /></section>}
    </>
  )
}

export const Recibiste = ({ cuenta, onVer }) => (cuenta.historial.length ? (
  <section className="hoja" id="historial" style={{ scrollMarginTop: 20 }}><h3>Ya recibiste</h3>
    <div className="lis">{cuenta.historial.slice(0, cuenta.todoHistorial ? undefined : 5).map((h) => (
      <button key={h.k} type="button" onClick={() => onVer({ v: 'historial', k: h.k })}><CircleCheck size={24} /><span className="q"><b>{diaMes(h.fecha)}</b>{[h.titulo, cuantos(h.items.length, 'artículo', 'artículos')].filter(Boolean).join(', ')}</span><span className="m">{dinero(h.total)}</span></button>
    ))}</div>
    {cuenta.historial.length > 5 && !cuenta.todoHistorial && <button type="button" className="link" onClick={() => onVer({ v: 'todo' })}>Ver las {cuenta.historial.length}</button>}
  </section>
) : null)

export function Codigo({ texto }) {
  const [m] = useState(() => { const q = crearMatrizQR(texto, { errorCorrectionLevel: 'M' }); return { n: q.modules.size, d: q.modules.data } })
  let camino = ''
  for (let y = 0; y < m.n; y++) for (let x = 0; x < m.n; x++) if (m.d[y * m.n + x]) camino += `M${x} ${y}h1v1h-1z`
  return <svg viewBox={`0 0 ${m.n} ${m.n}`} width="100%" shapeRendering="crispEdges" role="img" aria-label="Código QR de tu cuenta"><path d={camino} fill="#2a2118" /></svg>
}

function CuentaBanco({ c }) {
  const [copiada, setCopiada] = useState(null)
  const copiar = async () => {
    try { await navigator.clipboard.writeText(c.clabe); setCopiada(true); setTimeout(() => setCopiada(null), 2500) } catch { setCopiada(false) }
  }
  return (
    <div className="banco">
      <div className="q"><b>{c.banco}</b><span>{c.titular}</span></div>
      <div className="clabe" aria-label={`CLABE ${c.clabe}`}>{c.clabe.replace(/^(.{3})(.{3})(.{11})(.)$/, '$1 $2 $3 $4')}</div>
      <button type="button" className={copiada ? 'ya' : ''} onClick={copiar}>{copiada ? <Check size={19} /> : <Copy size={19} />}{copiada ? 'CLABE copiada' : 'Copiar CLABE'}</button>
      {copiada === false && <small role="alert">No se pudo copiar. Mantén presionado el número para copiarlo.</small>}
    </div>
  )
}

// Ventanas de la cuenta. `ver` = { v: cuál, k: de qué entrega o pedido }.
export function VentanasCuenta({ cuenta, ver, onVer }) {
  const [foto, setFoto] = useState(null)
  const cerrar = () => (foto ? setFoto(null) : onVer(null))
  if (!ver) return null

  if (foto) {
    // eslint-disable-next-line @next/next/no-img-element
    return <Ventana key="foto" titulo="Foto" onCerrar={cerrar}><img className="fotog" src={foto.url} alt={foto.nombre} /><p className="nota cen">{foto.nombre}</p><button type="button" className="cla" onClick={cerrar}>Regresar</button></Ventana>
  }
  if (ver.v === 'pagar') {
    return (
      <Ventana titulo="Cómo pagar" onCerrar={cerrar}>
        <Suma filas={[cuenta.hoy > 0 && ['Para pagar hoy', cuenta.hoy, 1], cuenta.luego > 0 && ['Al llegar tu entrega', cuenta.luego]]} />
        <div className="lis">
          <div><Banknote size={26} /><span className="q"><b>En la tienda</b>Efectivo, tarjeta o transferencia</span></div>
          {cuenta.bancos.length === 0 && <div><Landmark size={26} /><span className="q"><b>Transferencia</b>Te mandamos los datos por WhatsApp</span><a className="ch" style={{ display: 'flex', alignItems: 'center' }} href={`${WA}?text=${encodeURIComponent(`Hola, soy ${cuenta.cliente.nombre}. ¿Me pasan los datos para transferir?`)}`} target="_blank" rel="noreferrer">Pedir</a></div>}
        </div>
        {cuenta.bancos.length > 0 && (
          <section className="bancos">
            <h3>Transferencia</h3>
            {cuenta.bancos.map((c) => <CuentaBanco key={c.clabe} c={c} />)}
          </section>
        )}
        {/* El saludo no dice "comprobante": la IA del WhatsApp lo registraría como un pago sin foto. */}
        <a className="cla wa" href={`${WA}?text=${encodeURIComponent(`Hola, soy ${cuenta.cliente.nombre}.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={22} />Mandar mi comprobante</a>
      </Ventana>
    )
  }
  if (ver.v === 'codigo') return <Ventana titulo="Mi código" onCerrar={cerrar}><div className="qr"><Codigo texto={cuenta.codigo} /></div><p className="nota cen"><b>{cuenta.codigo}</b><br />Enséñalo en la tienda.</p></Ventana>

  if (ver.v === 'entrega') {
    const e = cuenta.entregas.find((x) => x.k === ver.k)
    if (!e) return null
    const ren = (p) => <Renglon key={p.id} foto={fotoPedido(p)} nombre={p.descripcion} cantidad={p.cantidad} precio={p.precio_venta} fragil={p.apartado_fragil} nota={p.estado?.toLowerCase() === 'entregado' ? 'Ya lo recogiste' : ''} onFoto={setFoto} />
    return (
      <Ventana titulo={diaMes(e.fecha)} onCerrar={cerrar}>
        {e.items.length > 0 && <div className="lis">{e.items.map(ren)}</div>}
        {e.items.some((p) => p.apartado_fragil) && <div className="avi">Lo frágil se entrega aparte, en su propio empaque.</div>}
        {e.pendientes.length > 0 && <><div className="avi"><b>Aún no llegan.</b> No se cobran hasta que lleguen.</div><div className="lis">{e.pendientes.map(ren)}</div></>}
        {e.cancelados.length > 0 && <><div className="avi r"><b>La tienda los canceló.</b> No se cobran.</div><div className="lis tach">{e.cancelados.map(ren)}</div></>}
        {e.items.length > 0 && <>
          <Suma filas={[['Total', e.total], e.pagado > 0 && ['Ya pagaste', e.pagado], [e.lista ? 'Falta' : 'Pagas al llegar', e.falta, 1]]} />
          {e.lista && e.falta > 0 && <button type="button" className="btn" onClick={() => onVer({ v: 'pagar' })}>Cómo pagar</button>}
          {e.lista && <Link className="cla" href="/cliente/domicilio">Pedirla a domicilio</Link>}
        </>}
      </Ventana>
    )
  }
  if (ver.v === 'domicilio') {
    const d = cuenta.activos.find((x) => x.id === ver.k)
    if (!d) return null
    const q = cuentaDom(d)
    return (
      <Ventana titulo="Tu domicilio" onCerrar={cerrar}>
        <p className="nota">{[d.fecha_preferida && diaLargo(d.fecha_preferida), d.horario].filter(Boolean).join(', ')}{d.direccion && <><br />{[d.direccion, d.colonia].filter(Boolean).join(', ')}</>}</p>
        <div className="lis">
          {llevaDom(d, cuenta).map((i) => <Renglon key={i.clave} id={i.id} foto={i.id ? i.url : i.foto} nombre={i.nombre} cantidad={i.cantidad} precio={i.precio} fragil={i.fragil} nota={i.nota} onFoto={setFoto} />)}
        </div>
        <Suma filas={[['Tus artículos', q.prod + q.mk + q.ap], q.envio > 0 && ['Envío', q.envio], q.pagado > 0 && ['Ya pagaste', q.pagado], ['Pagas al recibir', q.paga, 1]]} />
        {d.estado === 'pendiente' && <div className="avi">Te confirmamos{q.envio > 0 ? '' : ' el costo del envío'} por WhatsApp.</div>}
      </Ventana>
    )
  }
  if (ver.v === 'historial') {
    const h = cuenta.historial.find((x) => x.k === ver.k)
    if (!h) return null
    return (
      <Ventana titulo={diaMes(h.fecha)} onCerrar={cerrar}>
        {h.titulo && <p className="nota">{h.titulo}</p>}
        <div className="lis">{h.items.map((i, n) => <Renglon key={n} {...i} onFoto={setFoto} />)}</div>
        <Suma filas={[h.pagado > 0 && ['Pagaste', h.pagado], ['Total', h.total, 1]]} />
      </Ventana>
    )
  }
  return null
}

// Lleva a la tarjeta de la liga (#entrega-…, #historial) cuando ya cargó.
export function useAncla(lista) {
  useEffect(() => {
    if (!lista || !window.location.hash) return
    const t = setTimeout(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200)
    return () => clearTimeout(t)
  }, [lista])
}

export const SinConexion = ({ onOtra }) => <div className="vacio"><h2>No pudimos cargar tu cuenta</h2><p className="nota">Revisa tu internet e intenta otra vez.</p><button type="button" className="btn" style={{ maxWidth: 300 }} onClick={onOtra}>Intentar otra vez</button></div>
