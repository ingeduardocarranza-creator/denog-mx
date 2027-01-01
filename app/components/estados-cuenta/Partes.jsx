'use client'
import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Check, CircleAlert, Copy, History, MessageCircle, Package, PackageCheck, Pause, Pencil, PhoneOff, PiggyBank, Play, RefreshCw, Search, Send, Trash2 } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { Sello } from '@/app/components/domicilios/Partes'
import { fecha } from '@/app/components/pedidos/Piezas'
import { fmt, netoDeGrupo } from '@/lib/estadosCuenta/dibujar'
import { EN, avance, coincide, cuando, plural, textoCambio, textoFallo } from '@/lib/estadosCuenta/lista'
import { mensajeEstadoCuenta } from '@/lib/estadosCuenta/mensaje'
import { dibujarEnNavegador } from '@/lib/estadosCuenta/navegador'
import { separarTalla } from '@/lib/tallas'
import { paraWaMe } from '@/lib/whatsapp/telefono'

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const diaLargo = f => { const d = new Date(`${String(f).slice(0, 10)}T12:00:00`); return `${DIA[d.getDay()]} ${d.getDate()} de ${MES[d.getMonth()]}` }

export function Franja({ lista, entrega, envio, n, onLimite, onTodos, onPausa }) {
  const a = avance(lista), parte = envio ? envio.ya / envio.total : a.total ? a.enviados / a.total : 0
  return (
    <section className="pv-vidrio ec-av">
      <div className="ec-bar" role="status"><b>{envio ? `Enviando, ${envio.ya} de ${envio.total}` : `${a.enviados} de ${a.total} enviados`}</b><i><s style={{ width: `${parte * 100}%` }} /></i></div>
      <div className="dm-dt"><small>Por cobrar</small><b>{fmt(a.cobrar)}</b></div>
      <button type="button" className={`ec-lim ${entrega.fecha_limite ? '' : 'no'}`} disabled={!!envio} onClick={onLimite}>
        <CalendarDays size={23} aria-hidden /><span><small>Recogen hasta el</small><b>{entrega.fecha_limite ? diaLargo(entrega.fecha_limite) : 'Falta la fecha'}</b></span>
      </button>
      {envio
        ? <button type="button" className="pv-claro" onClick={onPausa}>{envio.pausa ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}{envio.pausa ? 'Continuar' : 'Pausar'}</button>
        : <button type="button" className="pv-btn" disabled={!n} onClick={onTodos}><Send size={21} aria-hidden />{n ? n === 1 ? 'Enviar al que falta' : `Enviar a los ${n} que faltan` : 'No falta nadie'}</button>}
    </section>
  )
}

function nota(x) {
  if (x.recogioEsta && !x.enviado) return x.saldo > 0 ? ['am', History, 'Recogió esta, debe otra'] : ['ok', PackageCheck, 'Ya recogió']
  if (!x.conTel && !x.recogioEsta) return ['ro', PhoneOff, x.cliente.telefono ? 'Teléfono incompleto' : 'Sin teléfono']
  if (x.fallo && !x.recogioEsta) return ['ro', CircleAlert, 'No salió, hay que reintentar']
  if (x.cambio) return ['am', RefreshCw, x.cambio.abonos > 0 ? 'Abonó después' : 'Cambió después']
  if (x.enviado) return ['ok', Check, `Enviado ${cuando(x.enviado)}`]
  if (x.sinMercancia) return ['am', Package, 'Nada ha llegado']
  if (x.otra) return ['am', History, 'Debe otra entrega']
  return ['', Package, plural(x.piezas, 'pieza', 'piezas')]
}

export function Renglon({ x, actual, onElegir }) {
  const [tono, Icono, texto] = nota(x)
  return (
    <button type="button" className="ec-cl" aria-current={actual} onClick={() => onElegir(x.id)}>
      <span className="dm-q"><b>{x.cliente.nombre || 'Sin nombre'}</b><span className={`ec-no ${tono}`}><Icono size={16} aria-hidden />{texto}</span></span>
      {x.saldo > 0 ? <span className="dm-m">{fmt(x.saldo)}</span> : x.sinMercancia ? null : <Sello tono="ok">Pagado</Sello>}
    </button>
  )
}

const VACIO = { por: 'Ya se mandaron todos los que tienen teléfono.', env: 'Todavía no mandas ninguno.', ate: 'Nada por atender.' }
export function Lista({ lista, tab, sel, onElegir }) {
  const [q, setQ] = useState('')
  const [recogidos, setRecogidos] = useState(false)
  // Al buscar se busca en toda la entrega, no solo en la pestaña.
  const ver = lista.filter(x => (q.trim() ? coincide(q, x.cliente.nombre, x.cliente.telefono) : EN[tab](x)))
  const ya = !q.trim() && tab === 'por' ? lista.filter(x => x.recogioEsta && !x.enviado) : []
  return (
    <section className="pv-vidrio ec-lista">
      <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o teléfono" aria-label="Buscar en esta entrega" /></label>
      <div className="ec-rol">
        {ver.map(x => <Renglon key={x.id} x={x} actual={x.id === sel} onElegir={onElegir} />)}
        {!ver.length && <p className="ct-nada">{q.trim() ? 'Nadie de esta entrega con ese nombre o teléfono.' : VACIO[tab]}</p>}
        {ya.length > 0 && <button type="button" className="pv-claro dm-g" style={{ marginTop: 8 }} aria-expanded={recogidos} onClick={() => setRecogidos(!recogidos)}>{recogidos ? 'Ocultar' : 'Ver'} {plural(ya.length, 'que ya recogió', 'que ya recogieron')}</button>}
        {recogidos && ya.map(x => <Renglon key={x.id} x={x} actual={x.id === sel} onElegir={onElegir} />)}
      </div>
    </section>
  )
}

// La imagen es la misma que se manda: mismo dibujo, mismos datos.
function Hoja({ x, avisar }) {
  const caja = useRef(null)
  const lienzo = useRef(null)
  const [estado, setEstado] = useState('')
  useEffect(() => {
    let vivo = true
    dibujarEnNavegador({ cliente: x.cliente, grupos: x.grupos }).then(c => {
      if (!vivo) return
      lienzo.current = c
      caja.current?.replaceChildren(c)
      setEstado('lista')
    }).catch(() => { if (vivo) setEstado('mal') })
    return () => { vivo = false }
  }, [x.cliente, x.grupos])
  const copiar = async () => {
    try {
      // El navegador pide la promesa de la imagen dentro del mismo toque.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise((ok, mal) => lienzo.current.toBlob(b => (b ? ok(b) : mal(new Error('sin imagen'))), 'image/png')) })])
      avisar('Imagen copiada, pégala en el chat')
    } catch {
      const a = document.createElement('a')
      a.href = lienzo.current.toDataURL('image/png')
      a.download = `estado de cuenta ${x.cliente.nombre}.png`
      a.click()
      avisar('No se pudo copiar, se descargó')
    }
  }
  return (
    <section className="ec-hoja" aria-label="Como le llega por WhatsApp">
      <div className="ec-pie"><span>Así le llega por WhatsApp</span><button type="button" disabled={estado !== 'lista'} onClick={copiar}><Copy size={18} aria-hidden />Copiar imagen</button></div>
      <div className="ec-glo">
        <div className="ec-pap" role="img" aria-label={`Estado de cuenta de ${x.cliente.nombre}`}>
          {estado === 'mal' && <p>No se pudo dibujar la imagen. Recarga la página.</p>}
          <div ref={caja} />
        </div>
        <p>{mensajeEstadoCuenta(x, x.libre)}</p>
      </div>
    </section>
  )
}

function Cuenta({ x }) {
  const mercancia = x.grupos.reduce((s, g) => s + (g.totalEntregadosOriginal || 0) + g.pedidos.reduce((t, p) => t + (p.precio_venta || 0), 0), 0)
  const abonado = x.grupos.reduce((s, g) => s + g.pagos.reduce((t, p) => t + (p.monto || 0), 0), 0) + (x.cliente.pagadoSinMercancia || 0)
  return (
    <div className="ec-din">
      <div>{x.saldo > 0 ? <><small>Debe</small><b>{fmt(x.saldo)}</b></> : <><small>Su cuenta</small><b className="ok">{x.sinMercancia ? 'Nada que pagar' : x.recogido ? 'Ya recogió' : 'Todo pagado'}</b></>}</div>
      <div><small>Mercancía {fmt(mercancia)}</small><small className="ok">Abonado {fmt(abonado)}</small></div>
    </div>
  )
}

function Articulo({ p, tipo, foto, onEditar, onEliminar }) {
  const { nombre, talla } = separarTalla(p.descripcion || 'Sin descripción'), n = p.cantidad || 1
  const fijo = p.es_apartado || p.estado === 'Entregado'
  const Marco = fijo ? 'div' : 'button'
  return (
    <div className={`ec-art ${tipo ? 'no' : ''}`}>
      <Marco {...(fijo ? {} : { type: 'button', onClick: () => onEditar(p, foto), 'aria-label': `Corregir ${nombre}` })}>
        <span className="ec-mi"><Foto url={foto} />{n > 1 && <b>×{n}</b>}</span>
        <span className="dm-q"><b>{nombre}</b>{talla && <span className="ec-no">Talla {talla}</span>}
          {tipo === 'pendiente' ? <Sello tono="ojo">Aún no llega</Sello> : tipo ? <Sello tono="mal">No llegó</Sello> : p.estado === 'Entregado' ? <Sello tono="ok">Entregado</Sello> : null}</span>
        <span className="dm-m">{p.precio_venta == null ? 'Sin precio' : fmt(p.precio_venta)}</span>
        {!fijo && <Pencil size={18} aria-hidden />}
      </Marco>
      {!fijo && <button type="button" className="pd-ic pd-quita" aria-label={`Eliminar ${nombre}`} onClick={() => onEliminar(p)}><Trash2 size={18} aria-hidden /></button>}
    </div>
  )
}

// Las fotos se firman por una hora: se piden al abrir la ficha de cada cliente.
function useFotos(ids) {
  const [fotos, setFotos] = useState({})
  const clave = ids.join(',')
  useEffect(() => {
    if (!clave) return
    let vivo = true
    fetch(`/api/pedidos/fotos?ids=${clave}`).then(r => r.json()).then(d => { if (vivo && d.ok) setFotos(d.fotos) }).catch(() => {})
    return () => { vivo = false }
  }, [clave])
  return fotos
}

function Articulos({ x, onEditar, onEliminar }) {
  const sin = (x.cliente.sinLlegar || []).filter(a => a.pedido)
  const fotos = useFotos([...x.grupos.flatMap(g => g.pedidos), ...sin.map(a => a.pedido)].filter(p => p.imagen_url).map(p => p.id).slice(0, 200))
  const uno = (p, tipo) => <Articulo key={p.id} p={p} tipo={tipo} foto={fotos[p.id] || null} onEditar={onEditar} onEliminar={onEliminar} />
  return (
    <section className="pv-vidrio cj-ta">
      <h2>Sus artículos</h2>
      <p className="cj-su" style={{ marginTop: -8 }}>Toca uno para corregirlo. La imagen cambia al guardar.</p>
      <div>
        {x.grupos.map((g, i) => (
          <div key={g.entrega?.id || (g.esApartados ? 'ap' : 'sin')}>
            {(x.grupos.length > 1 || g.esApartados) && <div className="ec-g"><span>{g.esApartados ? 'Apartado en la tienda' : g.entrega ? `Entrega del ${fecha(g.entrega.fecha_entrega)}` : 'Sin entrega'}</span><span>{fmt(netoDeGrupo(g).neto)}</span></div>}
            {g.pedidos.map(p => uno(p))}
          </div>
        ))}
        {sin.length > 0 && <div className="ec-g"><span>No se cobran todavía</span></div>}
        {sin.map(a => uno(a.pedido, a.tipo))}
      </div>
    </section>
  )
}

export function Ficha({ x, entrega, otra, ocupado, avisar, onVolver, onEnviar, onTelefono, onEditar, onEliminar }) {
  const avisos = [
    otra && ['', History, entrega ? `Es su última entrega, la del ${fecha(entrega.fecha_entrega)}` : 'No tiene encargos, solo lo que apartó en la tienda', onVolver && ['Volver a la lista', onVolver]],
    x.cambio && ['am', RefreshCw, textoCambio(x.cambio)],
    x.fallo && !x.recogioEsta && ['ro', CircleAlert, `No salió: ${textoFallo(x.fallo)}`],
    !x.conTel && ['ro', PhoneOff, x.cliente.telefono ? 'Su teléfono no tiene diez dígitos' : 'No tiene teléfono guardado', [x.cliente.telefono ? 'Corregir' : 'Agregar', onTelefono]],
    ...(x.deMas || []).map(m => ['', PiggyBank, `Pagó ${fmt(m.monto)} de más en la entrega del ${fecha(m.fecha)}. No está descontado aquí.`]),
  ].filter(Boolean)
  const repetir = x.enviado && !x.cambio && !x.fallo
  return (
    <div className="ec-fic">
      <Hoja key={x.id} x={x} avisar={avisar} />
      <div className="pv-col">
        <section className="pv-vidrio cj-ta">
          <div className="ec-nom"><h2>{x.cliente.nombre}</h2><p className="cj-su">{x.cliente.telefono || 'Sin teléfono'}</p></div>
          <Cuenta x={x} />
          {avisos.map(([tono, Icono, texto, b]) => <div key={texto} className={`ec-avi ${tono}`}><Icono size={20} aria-hidden /><span>{texto}</span>{b && <button type="button" className="pv-claro" onClick={b[1]}>{b[0]}</button>}</div>)}
          {entrega && (repetir
            ? <button type="button" className="pv-claro dm-g" disabled={ocupado} onClick={() => onEnviar(true)}><Check size={21} aria-hidden />{ocupado ? 'Enviando…' : `Enviado ${cuando(x.enviado)}. Mandar otra vez`}</button>
            : <button type="button" className="pv-btn dm-g ve" disabled={ocupado || !x.conTel} onClick={() => onEnviar(false)}><Send size={21} aria-hidden />{ocupado ? 'Enviando…' : x.fallo ? 'Reintentar' : x.cambio ? 'Mandar el actualizado' : 'Enviar por WhatsApp'}</button>)}
          {x.conTel && <a className="pv-claro dm-g" href={`https://wa.me/${paraWaMe(x.cliente.telefono)}`} target="_blank" rel="noreferrer"><MessageCircle size={20} aria-hidden />Abrir su chat</a>}
        </section>
        <Articulos key={x.id} x={x} onEditar={onEditar} onEliminar={onEliminar} />
      </div>
    </div>
  )
}
