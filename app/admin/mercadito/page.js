'use client'
// Pedidos del Mercadito, para admin y colaborador. Tres pestañas: lo que hay
// que ir a buscar, lo que ya está apartado y lo que ya se cerró.
// La dinámica contra la caja está en lib/mercadito/reservas.js.
import '../../components/pos/vidrio.css'
import '../../components/catalogo/catalogo.css'
import '../../components/mercadito/mercadito.css'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Banknote, Check, ChevronRight, Clock, MessageCircle, Minus, PackageCheck, Plus, Search, Store, Truck, X } from 'lucide-react'
import Encabezado from '../../components/catalogo/Encabezado'
import { Cerrar, Foto as FotoNormal, Ventana } from '../../components/catalogo/Piezas'
import { useAvisos } from '../../components/pedidos/Piezas'
import { fotoDe } from '../../../lib/mercadito/estudio'
import { avisoDelPedido, guardadoHasta, hace, ligaWa, nombreCorto, sumar } from '../../../lib/mercadito/mensajes'

const PESTANAS = [['confirmar', 'Por confirmar'], ['apartados', 'Apartados'], ['historial', 'Historial']]
const CERRADOS = ['entregado', 'cancelado']
const ABIERTOS = ['nuevo', 'confirmado', 'esperando_anticipo']
const pesos = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })
const piezas = (n) => `${n} ${n === 1 ? 'pieza' : 'piezas'}`
const libres = (i) => Math.max(0, i.cantidad - (i.vendidas || 0))
const enFecha = (f, largo) => new Date(String(f).length === 10 ? f + 'T12:00:00' : f).toLocaleDateString('es-MX', { day: 'numeric', month: largo ? 'long' : 'short' })
const limpio = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const mandar = (cuerpo, url = '/api/admin/mercadito') => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then((r) => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta de nuevo.' }))

function Foto({ i }) {
  const f = fotoDe(i.producto_id, i.imagen_url, true)
  return <span className="mk-foto" style={f?.tono ? { '--t': f.tono } : undefined}>{f?.estudio ? <img className="mk-est" src={f.src} alt="" loading="lazy" /> : <FotoNormal url={i.imagen_url} />}</span>
}

const entrega = (p) => (p.domicilio_id ? `Domicilio${p.domicilio?.fecha_preferida ? `, ${enFecha(p.domicilio.fecha_preferida, true)}` : ''}`
  : p.recibir === 'domicilio' ? 'Lo quiere a domicilio' : p.recibir === 'entrega' ? 'Con su próxima entrega' : 'Recoge en tienda')

// Un pedido por revisar. Cada pieza se busca en el anaquel y se marca.
function PorConfirmar({ p, ahora, onConfirmar, onCancelar }) {
  const [marcas, setMarcas] = useState({}) // producto_id -> cuántas sí están
  const [guardando, setGuardando] = useState(false)
  // Lo que se vendió en la caja mientras tanto ya no se puede confirmar.
  const hay = (i) => (libres(i) === 0 ? 0 : marcas[i.producto_id] === undefined ? undefined : Math.min(marcas[i.producto_id], libres(i)))
  const faltan = p.items.filter((i) => hay(i) === undefined).length
  const total = p.items.reduce((s, i) => s + (hay(i) || 0), 0)
  const poner = (i, n) => setMarcas((m) => ({ ...m, [i.producto_id]: n }))
  const tarde = ahora - new Date(p.creado_en).getTime() >= 600000
  const confirmar = async () => {
    setGuardando(true)
    await onConfirmar(p, Object.fromEntries(p.items.map((i) => [i.producto_id, hay(i)])))
    setGuardando(false)
  }
  return (
    <article className="pv-vidrio mk-ped">
      <div className="mk-pcab">
        <div>
          <h2>{p.nombre}</h2>
          <div className="mk-sub">{p.domicilio_id || p.recibir === 'domicilio' ? <Truck size={17} aria-hidden /> : <Store size={17} aria-hidden />}{entrega(p)}</div>
        </div>
        <span className={`mk-hace ${tarde ? 'mk-tarde' : ''}`}><Clock size={16} aria-hidden />{hace(p.creado_en, ahora).replace(/^h/, 'H')}</span>
      </div>
      {p.items.map((i) => {
        const h = hay(i), max = libres(i)
        return (
          <div className="mk-pz" key={i.producto_id}>
            <Foto i={i} />
            <div>
              <b>{nombreCorto(i.nombre)}</b>
              <small>{i.cantidad > 1 ? `${piezas(i.cantidad)}, ` : ''}{pesos(i.precio_unitario * i.cantidad)}</small>
              {i.vendidas > 0
                ? <small className="mk-ult">{i.vendidas === 1 ? 'Se vendió' : `Se vendieron ${i.vendidas}`} en la caja</small>
                : i.quedan === 0 && <small className="mk-ult">{i.cantidad > 1 ? `Son las últimas ${i.cantidad}` : 'Es la última'}</small>}
            </div>
            {max > 0 && (
              <div className="mk-dos">
                <button type="button" className="mk-op mk-si" aria-pressed={h > 0} onClick={() => poner(i, max)}><Check size={18} aria-hidden />Sí está</button>
                <button type="button" className="mk-op" aria-pressed={h === 0} onClick={() => poner(i, 0)}><X size={18} aria-hidden />Ya no hay</button>
              </div>
            )}
            {max > 1 && h > 0 && (
              <div className="mk-cant">
                <button type="button" aria-label="Una menos" disabled={h <= 1} onClick={() => poner(i, h - 1)}><Minus size={18} aria-hidden /></button>
                <span>Hay {h} de {max}</span>
                <button type="button" aria-label="Una más" disabled={h >= max} onClick={() => poner(i, h + 1)}><Plus size={18} aria-hidden /></button>
              </div>
            )}
          </div>
        )
      })}
      <button type="button" className={`mk-gr ${!faltan && !total ? 'mk-ter' : ''}`} disabled={!!faltan || guardando} onClick={confirmar}>
        {guardando ? 'Guardando…' : faltan ? 'Búscalo y marca si está' : total ? `Apartar ${piezas(total)} y avisarle` : 'Cerrar y avisarle que ya no hay'}
      </button>
      <button type="button" className="mk-texto" disabled={guardando} onClick={() => onCancelar(p)}>El cliente ya no lo quiere</button>
    </article>
  )
}

function Fila({ p, onVer }) {
  const debe = Math.max(0, sumar(p.items) - p.pagado)
  const apartado = !CERRADOS.includes(p.estado)
  const nota = apartado ? `${entrega(p)}${p.domicilio_id ? '' : `. Hasta el ${guardadoHasta(p.confirmado_en || p.creado_en)}`}`
    : p.estado === 'entregado' ? `Entregado el ${enFecha(p.actualizado_en, true)}` : `${p.motivo_cancelacion || 'Cancelado'}, ${enFecha(p.actualizado_en)}`
  return (
    <button type="button" className="pv-vidrio mk-fila" onClick={() => onVer(p.id)}>
      <span className="mk-fs">{p.items.slice(0, 3).map((i, n) => <Foto key={n} i={i} />)}</span>
      <span className="mk-n"><b>{p.nombre}</b><small>{nota}</small></span>
      <span className="mk-d"><b>{p.estado === 'cancelado' ? 'Cancelado' : pesos(sumar(p.items))}</b>
        {apartado && <small className={debe > 0 ? 'mk-debe' : 'mk-listo'}>{debe > 0 ? `Debe ${pesos(debe)}` : 'Pagado'}</small>}</span>
      <ChevronRight size={20} aria-hidden />
    </button>
  )
}

function Avisar({ r, cerrar }) {
  const listo = r.items.length > 0
  const texto = avisoDelPedido(r)
  const wa = ligaWa(r.telefono, texto)
  return (
    <Ventana titulo="Avisarle al cliente" onCerrar={cerrar}>
      <div className="mk-hoja">
        <div className="mk-hcab"><h2>{listo ? `Apartado para ${r.nombre}` : 'Pedido cerrado'}</h2><Cerrar onClick={cerrar} /></div>
        <p>{listo ? 'Ponle su nombre y guárdalo aparte. Avísale con este mensaje.' : 'No se le cobró nada. Avísale con este mensaje.'}</p>
        <p className="mk-msj">{texto}</p>
        {wa ? <a className="mk-gr" href={wa} target="_blank" rel="noopener" onClick={cerrar}><MessageCircle size={20} aria-hidden />Abrir WhatsApp</a> : <p>Este cliente no tiene teléfono guardado.</p>}
      </div>
    </Ventana>
  )
}

function Detalle({ p, esAdmin, cerrar, alTerminar, preguntar }) {
  const [nota, setNota] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const apartado = p.estado === 'apartado'
  const debe = Math.max(0, sumar(p.items) - p.pagado)
  const wa = ligaWa(p.telefono, `Hola, ${p.nombre.split(' ')[0]}. Te escribimos por tu pedido del Mercadito.`)
  const hacer = async (cuerpo, dicho, seguir) => {
    setGuardando(true); setError('')
    const r = await mandar(cuerpo)
    setGuardando(false)
    if (!r.ok) { setError(r.mensaje || 'No se pudo guardar'); return }
    await alTerminar(dicho)
    if (!seguir) cerrar()
  }
  const devolver = async () => {
    if (await preguntar({ titulo: '¿Regresarlo a la venta?', texto: `${p.nombre} deja de tenerlo apartado y sale otra vez en el Mercadito.`, si: 'Sí, regresarlo', peligro: true })) hacer({ accion: 'devolver', id: p.id }, 'Regresó a la venta')
  }
  return (
    <Ventana titulo={`Pedido de ${p.nombre}`} onCerrar={cerrar}>
      <div className="mk-hoja">
        <div className="mk-hcab"><div><h2>{p.nombre}</h2><p>{entrega(p)}{apartado && !p.domicilio_id ? `. Se guarda hasta el ${guardadoHasta(p.confirmado_en)}` : ''}</p></div><Cerrar onClick={cerrar} /></div>
        {p.items.map((i, n) => <div className="mk-ren" key={n}><Foto i={i} /><span><b>{nombreCorto(i.nombre)}</b><small>{piezas(i.cantidad)}, {pesos(i.precio_unitario * i.cantidad)}</small></span></div>)}
        {p.estado !== 'cancelado' && p.faltantes.map((i, n) => <div className="mk-ren" key={`f${n}`}><Foto i={i} /><span><b>{nombreCorto(i.nombre)}</b><small className="mk-debe">{i.cantidad > 1 ? `Ya no había ${i.cantidad}` : 'Ya no había'}</small></span></div>)}
        {apartado && <div className="mk-cta"><div>Pagado<b>{pesos(p.pagado)}</b></div><div>Debe<b>{pesos(debe)}</b></div></div>}
        {error && <div role="alert" className="mk-error">{error}</div>}
        {apartado && (p.domicilio_id
          ? <p>Se cobra y se entrega en su domicilio.</p>
          : <Link className="mk-gr mk-ter" href={`${esAdmin ? '/admin' : '/pos'}/punto-venta?cliente=${p.cliente_id}`}>{debe > 0 ? <><Banknote size={20} aria-hidden />Cobrar {pesos(debe)} en la caja</> : <><PackageCheck size={20} aria-hidden />Entregar en la caja</>}</Link>)}
        {wa && <a className="mk-cl" href={wa} target="_blank" rel="noopener"><MessageCircle size={19} aria-hidden />Escribirle</a>}
        {apartado && p.vivos > 0 && <button type="button" className="mk-cl mk-rojo" disabled={guardando} onClick={devolver}>Cancelar y regresar a la venta</button>}
        <div className="mk-hist">
          <span>Pedido {p.folio}, {enFecha(p.creado_en, true)}</span>
          {(p.historial || []).slice(1).map((h, n) => <span key={n}>{h.label}{h.actor_nombre ? `, ${h.actor_nombre}` : ''}</span>)}
          {(p.notas_internas || []).map((n, k) => <span key={`n${k}`}><b>{n.author_nombre || 'Equipo'}:</b> {n.text}</span>)}
        </div>
        <form className="mk-nota" onSubmit={(e) => { e.preventDefault(); if (nota.trim()) { hacer({ accion: 'nota', id: p.id, texto: nota }, 'Nota guardada', true); setNota('') } }}>
          <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota para el equipo" aria-label="Nota para el equipo" />
          <button type="submit" className="mk-cl" disabled={guardando || !nota.trim()}>Guardar</button>
        </form>
      </div>
    </Ventana>
  )
}

export default function PedidosMercadito() {
  const [pedidos, setPedidos] = useState(null)
  const [falla, setFalla] = useState('')
  const [tab, setTab] = useState('confirmar')
  const [q, setQ] = useState('')
  const [ver, setVer] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [esAdmin, setEsAdmin] = useState(false)
  const [ahora, setAhora] = useState(() => Date.now())
  const { avisar, preguntar, mensajes } = useAvisos()

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/mercadito').then((x) => x.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión.' }))
    setAhora(Date.now())
    if (r.ok) { setPedidos(r.pedidos); setFalla('') } else setFalla(r.mensaje || 'No se pudo cargar')
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setEsAdmin(JSON.parse(localStorage.getItem('cliente'))?.rol === 'admin') } catch { /* sin sesión guardada */ }
    const ver = () => { if (!document.hidden) cargar() }
    ver()
    const reloj = setInterval(ver, 30000)
    document.addEventListener('visibilitychange', ver)
    return () => { clearInterval(reloj); document.removeEventListener('visibilitychange', ver) }
  }, [cargar])

  const grupos = useMemo(() => {
    const l = pedidos || []
    return {
      confirmar: l.filter((p) => ABIERTOS.includes(p.estado)),
      apartados: l.filter((p) => !ABIERTOS.includes(p.estado) && !CERRADOS.includes(p.estado)).sort((a, b) => (b.confirmado_en || '').localeCompare(a.confirmado_en || '')),
      historial: l.filter((p) => CERRADOS.includes(p.estado)),
    }
  }, [pedidos])
  const dia = useMemo(() => {
    const l = pedidos || [], mes = l.filter((p) => ahora - new Date(p.creado_en) < 30 * 86400000)
    const t = mes.filter((p) => p.confirmado_en).map((p) => (new Date(p.confirmado_en) - new Date(p.creado_en)) / 60000)
    const min = t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : null
    return { mes: mes.length, tarda: min === null ? 'Sin datos' : min < 60 ? `${min} min` : `${Math.round(min / 6) / 10} h`, apartado: grupos.apartados.reduce((s, p) => s + sumar(p.items), 0) }
  }, [pedidos, grupos, ahora])

  const confirmar = async (p, cantidades) => {
    const r = await mandar({ accion: 'confirmar', id: p.id, cantidades })
    await cargar()
    if (!r.ok) { avisar(r.mensaje || 'No se pudo guardar', true); return }
    setAviso({ nombre: p.nombre, telefono: p.telefono, items: r.items, faltantes: r.faltantes, domicilio: !!p.domicilio_id })
  }
  const cancelar = async (p) => {
    if (!(await preguntar({ titulo: `¿Cancelar el pedido de ${p.nombre}?`, texto: 'Las piezas regresan a la venta. Si ya no están en la tienda, mejor marca "Ya no hay".', si: 'Sí, cancelarlo', peligro: true }))) return
    const r = await mandar({ accion: 'cancelar', id: p.id })
    avisar(r.ok ? 'Pedido cancelado' : r.mensaje, !r.ok)
    cargar()
  }

  const n = grupos.confirmar.length
  const lista = tab === 'confirmar' ? [] : grupos[tab].filter((p) => limpio([p.nombre, p.telefono, p.folio, ...p.items.map((i) => i.nombre)].join(' ')).includes(limpio(q.trim())))
  const abierto = ver && (pedidos || []).find((p) => p.id === ver)
  return (
    <div className="pv ct mk">
      <div className="pv-marco">
        <Encabezado seccion="Mercadito" titulo={PESTANAS.find((t) => t[0] === tab)[1]} pestanas={PESTANAS} tab={tab} cuenta={{ confirmar: n, apartados: grupos.apartados.length }} onTab={(t) => { setTab(t); setQ('') }} />
        {falla && <div role="alert" className="mk-error">{falla} <button type="button" onClick={cargar} style={{ textDecoration: 'underline', minHeight: 44 }}>Intentar otra vez</button></div>}
        {!pedidos ? !falla && <div className="mk-vacio">Cargando pedidos…</div> : tab === 'confirmar' ? (
          <>
            {n > 0 ? <div className="mk-peds">{grupos.confirmar.map((p) => <PorConfirmar key={p.id} p={p} ahora={ahora} onConfirmar={confirmar} onCancelar={cancelar} />)}</div>
              : <div className="mk-vacio"><PackageCheck size={44} aria-hidden /><b>Nada por confirmar</b>Cuando llegue un pedido sale aquí y avisa en la caja.</div>}
            {esAdmin && <div className="mk-dia"><div><b>{dia.tarda}</b><span>en confirmar un pedido</span></div><div><b>{dia.mes}</b><span>pedidos en 30 días</span></div><div><b>{pesos(dia.apartado)}</b><span>apartado ahora</span></div></div>}
          </>
        ) : (
          <>
            <label className="pv-campo" style={{ maxWidth: 480, width: '100%' }}><Search size={20} aria-hidden /><input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por cliente o producto" aria-label="Buscar pedido" /></label>
            <div className="mk-lista">{lista.map((p) => <Fila key={p.id} p={p} onVer={setVer} />)}</div>
            {!lista.length && <div className="mk-vacio">{q ? 'No hay ninguno con esa búsqueda.' : tab === 'apartados' ? 'No hay nada apartado del Mercadito.' : 'Aquí quedan los pedidos entregados y cancelados.'}</div>}
          </>
        )}
      </div>
      {abierto && <Detalle key={abierto.id} p={abierto} esAdmin={esAdmin} cerrar={() => setVer(null)} preguntar={preguntar} alTerminar={async (t) => { await cargar(); avisar(t) }} />}
      {aviso && <Avisar r={aviso} cerrar={() => setAviso(null)} />}
      {mensajes}
    </div>
  )
}
