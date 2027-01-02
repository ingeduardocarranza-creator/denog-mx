'use client'
import { Check, ChevronRight, Copy, ExternalLink, Info, Link2, Mail, MessageCircle, ShoppingBag, MapPin, Receipt, Trash2, Truck, Undo2, Unlink, Warehouse } from 'lucide-react'
import { avance, contenido, coincide, corta, diaDe, elDia, estadoCorto, frase, grupo, horaDe, pasos, plural, rastreo, tarde } from '@/lib/bodega/lista'

const COLOR = { Walmart: '#1c56b8', Target: '#c4161c', Amazon: '#2b3440', Costco: '#a51f35', "Sam's": '#1f6fa8', Sephora: '#1b1816', UPS: '#5b3a1e', FedEx: '#4d2c83', USPS: '#2a4b8d' }
export const Tienda = ({ x, grande }) => <span className={`ng-t ${grande ? 'gr' : ''}`} style={{ '--c': COLOR[x.tienda] || '#6b5a4c' }} aria-hidden>{x.tienda.charAt(0).toUpperCase()}</span>
const dolares = n => `US$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`

export function Franja({ lista, hoy, ultimoEscaneo, ultimoCorreo, correoListo, lectura, onLeer }) {
  const a = avance(lista, hoy), dia = f => `${elDia(diaDe(f), hoy).replace('el ', '')}, ${horaDe(f)}`
  return (
    <section className="pv-vidrio ec-av">
      <div className="ec-bar"><b>{a.total ? `${a.ya} de ${a.total} que ya debían llegar están en bodega` : 'No falta que llegue nada'}</b><i><s style={{ width: `${a.total ? a.ya / a.total * 100 : 100}%` }} /></i></div>
      <div className="dm-dt"><small>Dinero fuera de bodega</small><b>{dolares(a.dolares)}</b></div>
      <div className="dm-dt ng-esc"><small>Último escaneo</small><b className={ultimoEscaneo ? '' : 'am'}>{ultimoEscaneo ? dia(ultimoEscaneo.recibido_en) : 'Ninguno todavía'}</b></div>
      <button type="button" className="pv-claro ng-leer" disabled={!!lectura?.leyendo || !correoListo} onClick={onLeer}><Mail size={20} aria-hidden /><span>{lectura?.leyendo ? 'Leyendo…' : 'Leer correos'}{ultimoCorreo && <small>Último: {dia(ultimoCorreo)}</small>}</span></button>
      {!correoListo && <p className="ec-avi am ng-todo"><Info size={20} aria-hidden /><span>Falta conectar el Gmail de las tiendas: CORREO_TIENDAS y CORREO_TIENDAS_CLAVE.</span></p>}
      {lectura?.texto && <p className={`ec-avi ng-todo ${lectura.mal ? 'ro' : ''}`} role="status"><Mail size={20} aria-hidden /><span>{lectura.texto}</span></p>}
    </section>
  )
}

export function Renglon({ x, hoy, actual, onElegir }) {
  const [tono, texto] = estadoCorto(x, hoy)
  return (
    <button type="button" className="ec-cl ng-cl" aria-current={actual} onClick={() => onElegir(x)}>
      <Tienda x={x} />
      <span className="dm-q"><b>{x.tienda}</b><span className="ng-su">{contenido(x)}</span><span className={`ng-su ${tono}`}>{texto}</span></span>
      <ChevronRight size={20} aria-hidden />
    </button>
  )
}

export const buscarEn = (lista, q) => lista.filter(x => coincide(x, q))

function Pasos({ x }) {
  const iconos = [Receipt, x.estado === 'listo_pickup' ? ShoppingBag : Truck, MapPin, Warehouse]
  return (
    <ol className="ng-pasos">
      {pasos(x).map(([n, f, e], i) => { const I = e === 'si' ? Check : iconos[i]; return <li key={n} className={e}><i><I size={18} aria-hidden /></i><b>{n}</b>{f ? corta(f) : e === 'aqui' ? 'Falta' : ''}</li> })}
    </ol>
  )
}

export function Ficha({ x, hoy, ocupado, avisar, onAccion }) {
  const g = grupo(x), r = x.recibido
  const copiar = () => navigator.clipboard.writeText(x.guia).then(() => avisar('Guía copiada'), () => avisar('No se pudo copiar la guía.', true))
  const boton = (accion, Icono, texto, clase = 'pv-claro dm-g') => <button type="button" className={clase} disabled={ocupado} onClick={() => onAccion(accion, x)}>{Icono && <Icono size={20} aria-hidden />}{texto}</button>
  const piezas = x.productos.reduce((a, p) => a + (p.cantidad || 1), 0)
  return (
    <section className="pv-vidrio cj-ta ng-fx">
      <div className="ng-cima">
        <Tienda x={x} grande />
        <div className="dm-q"><h2>{x.tienda}</h2><p className="cj-su">{x.numeros.length ? `Pedido ${x.numeros.join(' y ')}` : x.suelto ? 'Sin pedido ligado' : 'El correo no trae número de pedido'}</p></div>
        {x.total > 0 && <div className="dm-dt"><small>Costó el pedido</small><b>US${x.total.toFixed(2)}</b></div>}
      </div>
      <p className="ng-dice">{frase(x, hoy)}</p>
      {!x.suelto && g !== 'fuera' && <Pasos x={x} />}
      {x.guia ? (
        <div className="ng-guia">
          <div><small>Guía{x.paqueteria ? ` de ${x.paqueteria}` : ''}</small><code>{x.guia.slice(0, -5)}<b>{x.guia.slice(-5)}</b></code></div>
          <button type="button" className="pv-claro" onClick={copiar}><Copy size={18} aria-hidden />Copiar</button>
          <a className="pv-claro" href={rastreo(x)} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden />Rastrear</a>
        </div>
      ) : g === 'lle' || g === 'bus' ? <p className="ec-avi"><Info size={20} aria-hidden /><span>El correo no trajo la guía. Márcalo a mano, o lígalo cuando lo escaneen.</span></p> : null}
      <div className="ng-dos">
        <div>
          {x.productos.length ? <><h3>{plural(piezas, 'pieza', 'piezas')}</h3>{x.productos.map((p, i) => <div key={i} className="ng-pr"><em className={p.cantidad > 1 ? 'v' : ''}>×{p.cantidad || 1}</em><span>{p.nombre}</span></div>)}</> : <p className="cj-su">{contenido(x)}.</p>}
          {r?.fotos?.length > 0 && <><h3 className="ng-h">{r.danado ? 'Fotos del daño' : 'Fotos del paquete'}</h3><div className="ng-evi">{r.fotos.map(f => <button key={f} type="button" aria-label="Agrandar la foto" onClick={() => onAccion('foto', f)}><img src={f} alt={r.danado ? 'Daño del paquete' : 'Paquete'} /></button>)}</div></>}
        </div>
        <div className="ng-bts">
          {g === 'fuera' && x.estado !== 'cancelado' && boton('esperar', Undo2, 'Volver a esperarlo')}
          {g === 'fuera' && x.estado === 'cancelado' && boton('recibir', Check, 'Sí llegó a la bodega')}
          {g !== 'bod' && g !== 'fuera' && <>
            {boton('recibir', Check, g === 'rec' ? 'Ya lo recogimos' : 'Ya está en la bodega', 'pv-btn dm-g ve')}
            {(g !== 'lle' || tarde(x, hoy)) && boton('preguntar', MessageCircle, 'Preguntar a la bodega')}
            {boton('descartar', null, 'No va a llegar')}
          </>}
          {x.suelto && boton('ligar', Link2, 'Ligar a un pedido', 'pv-btn dm-g')}
          {r && (!r.escaneado ? boton('regresar', Undo2, 'No ha llegado, regresarlo') : r.ligado ? boton('regresar', Unlink, 'No es de este pedido') : boton('borrar', Trash2, 'Borrar este registro'))}
        </div>
      </div>
    </section>
  )
}
