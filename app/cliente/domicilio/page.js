'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { Clock, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import Marco, { Cargando, useMarco } from '../../components/tienda/Marco'
import { Chapo } from '../../components/tienda/Carrito'
import { SinConexion, TarjetaDomicilio, VentanasCuenta } from '../../components/tienda/Cuenta'
import { cuantos, diaLargo, diaMes, dinero, Elegir, Mini, TarjetaProducto, Ventana } from '../../components/tienda/Piezas'
import { useCuenta } from '../../components/tienda/useCuenta'
import FormDireccion, { FORM_VACIO } from '../../components/cliente/FormDireccion'
import CalendarioEntrega, { iso } from '../../components/cliente/CalendarioEntrega'
import { COLUMNAS_PUBLICAS } from '../../../lib/mercadito/columnas'
import { fotoDe } from '../../../lib/mercadito/estudio'
import { horariosDelDia, parsearVentana } from '../../../lib/domicilios/horarios'
import { sumaArticulos } from '../../../lib/cliente/cuenta'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')
const mandar = (url, method, cuerpo) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).then((r) => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta otra vez.' }))

// Horarios de ese día; si es hoy, solo los que todavía no terminan.
function horariosLibres(f) {
  const ahora = new Date()
  const min = ahora.getHours() * 60 + ahora.getMinutes()
  return horariosDelDia(f).filter((h) => f !== iso(ahora) || (parsearVentana(h)?.finMin ?? 1440) > min)
}

// 14 días, sin domingos. Después de las 4:15 pm ya no se alcanza hoy.
function diasDisponibles() {
  const ahora = new Date()
  const dias = []
  for (let i = ahora.getHours() * 60 + ahora.getMinutes() >= 16 * 60 + 15 ? 1 : 0; dias.length < 14; i++) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i)
    if (horariosLibres(iso(d)).length) dias.push(d)
  }
  return dias
}

export default function Domicilio() {
  return <Marco tab="domicilio" titulo="A domicilio"><Pedir /></Marco>
}

function Pedir() {
  const { avisar } = useMarco()
  const { cuenta, recargar } = useCuenta()
  const [fuera, setFuera] = useState([]) // entregas que NO quiere en este domicilio
  const [direcciones, setDirecciones] = useState(null)
  const [dirId, setDirId] = useState(null)
  const [dias] = useState(diasDisponibles)
  const [fecha, setFecha] = useState(() => iso(dias[0]))
  const [horario, setHorario] = useState('')
  const [notas, setNotas] = useState('')
  const [ventana, setVentana] = useState(null) // { dir } | { borrar }
  const [ver, setVer] = useState(null)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(null)
  const id = cuenta?.cliente.id

  useEffect(() => {
    if (!id) return
    fetch(`/api/clientes/direcciones?cliente_id=${id}`).then((r) => r.json()).then((d) => {
      const l = d.direcciones || []
      setDirecciones(l); setDirId((x) => x || l[0]?.id || null)
    }).catch(() => setDirecciones([]))
  }, [id])

  const entregas = useMemo(() => {
    if (!cuenta) return []
    const yaVan = new Set(cuenta.activos.flatMap((d) => d.entrega_ids || []))
    return cuenta.entregas.filter((e) => e.lista && e.entrega_id && e.porRecoger.length && !yaVan.has(e.entrega_id))
      // Lo que ya se llevó de esa entrega también cuenta: sus pagos lo cubren.
      .map((e) => ({ ...e, paga: Math.min(sumaArticulos(e.porRecoger), e.falta) }))
  }, [cuenta])
  const elegidas = entregas.filter((e) => !fuera.includes(e.entrega_id))
  const productos = elegidas.reduce((s, e) => s + e.paga, 0)
  const dir = direcciones?.find((d) => d.id === dirId)
  const envio = useEnvio(dir)

  // Primero sale lo más antiguo: al quitar una, se quitan las que le siguen.
  const tocar = (i) => setFuera(fuera.includes(entregas[i].entrega_id) ? entregas.slice(i + 1).map((e) => e.entrega_id).filter((x) => fuera.includes(x)) : entregas.slice(i).map((e) => e.entrega_id))

  const pedir = async () => {
    if (!elegidas.length) return setError('Elige qué te llevamos.')
    if (!dir) return setError('Agrega tu dirección.')
    if (!horario) return setError('Elige a qué hora.')
    setEnviando(true); setError('')
    const r = await mandar('/api/domicilios/crear', 'POST', {
      cliente_id: id, entrega_ids: elegidas.map((e) => e.entrega_id),
      direccion: dir.direccion, colonia: dir.colonia, referencias: dir.referencias || '', entre_calles: dir.entre_calles || '',
      instrucciones_acceso: dir.instrucciones_acceso || '', direccion_id: dir.id,
      lat: typeof dir.lat === 'number' ? dir.lat : null, lng: typeof dir.lng === 'number' ? dir.lng : null, celular_contacto: dir.celular_contacto || '',
      fecha_preferida: fecha, horario, notas, distancia_km: null, costo_envio: null, subtotal: productos, total: null,
    })
    setEnviando(false)
    if (!r.ok) return setError(r.mensaje || 'No se pudo pedir tu domicilio.')
    setListo({ id: r.domicilio?.id, fecha, horario })
    window.scrollTo({ top: 0 })
  }

  const borrar = async (d) => {
    const r = await mandar('/api/clientes/direcciones', 'DELETE', { id: d.id, cliente_id: id })
    if (!r.ok) return avisar('No se pudo borrar')
    const l = direcciones.filter((x) => x.id !== d.id)
    setDirecciones(l); setVentana(null)
    if (dirId === d.id) setDirId(l[0]?.id || null)
  }

  if (!cuenta || !direcciones) return <Cargando />
  if (!cuenta.ok) return <SinConexion onOtra={recargar} />
  if (listo) return <Listo {...listo} cliente={cuenta.cliente} />

  const activos = cuenta.activos.map((d) => <TarjetaDomicilio key={d.id} d={d} onVer={setVer} />)
  const ventanas = <VentanasCuenta cuenta={cuenta} ver={ver} onVer={setVer} />
  if (!entregas.length) {
    return (
      <>
        <div className="hola solo"><h1 style={{ fontSize: 44 }}>A domicilio</h1></div>
        <div className="pila" style={{ maxWidth: 620, width: '100%', margin: '0 auto' }}>
          {activos}
          {!activos.length && <div className="vacio"><Chapo /><h2>Nada por llevarte hoy</h2><p className="nota">Cuando tu entrega esté en la tienda, aquí la pides a tu casa.</p></div>}
          <Link className="btn" href="/mercadito">Ver el Mercadito</Link>
        </div>
        {ventanas}
      </>
    )
  }

  return (
    <>
      <div className="hola solo"><h1 style={{ fontSize: 44 }}>A domicilio</h1></div>
      <div className="dosc">
        <div className="pila">
          {activos}
          <section className="hoja"><h3>Te llevamos</h3>
            <div className="grup">{entregas.map((e, i) => (
              <div key={e.k} className="grup" style={{ gap: 12 }}>
                <Elegir on={!fuera.includes(e.entrega_id)} onClick={() => tocar(i)} titulo={`Entrega del ${diaMes(e.fecha)}`}>{cuantos(e.porRecoger.length, 'artículo', 'artículos')}{e.paga > 0 ? `, faltan ${dinero(e.paga)}` : ', ya pagada'}</Elegir>
                <div className="mins" style={{ paddingLeft: 6 }}>{e.porRecoger.slice(0, 4).map((p) => <Mini key={p.id} url={p.imagen_url_firmada} cantidad={p.cantidad} nombre={p.descripcion} onClick={() => setVer({ v: 'entrega', k: e.k })} />)}{e.porRecoger.length > 4 && <span className="nota">+{e.porRecoger.length - 4}</span>}</div>
              </div>
            ))}</div>
          </section>
          <section className="hoja"><h3>A dónde</h3>
            <div className="grup">{direcciones.map((d) => (
              <div key={d.id} style={{ display: 'grid', gap: 2 }}>
                <Elegir on={d.id === dirId} onClick={() => setDirId(d.id)} icono={MapPin} titulo={d.alias || d.direccion}>{d.alias ? `${d.direccion}, ${d.colonia}` : d.colonia}</Elegir>
                {d.id === dirId && <div style={{ display: 'flex', gap: 22, paddingLeft: 10 }}><button type="button" className="link" onClick={() => setVentana({ dir: d })}><Pencil size={16} />Cambiar</button><button type="button" className="link" onClick={() => setVentana({ borrar: d })}><Trash2 size={16} />Borrar</button></div>}
              </div>
            ))}</div>
            <button type="button" className="cla" onClick={() => setVentana({ dir: null })}><Plus size={20} />Agregar dirección</button>
          </section>
        </div>
        <div className="pila">
          <section className="hoja"><h3>Cuándo</h3>
            <CalendarioEntrega dias={dias} seleccionada={fecha} onSelect={(f) => { setFecha(f); if (!horariosLibres(f).includes(horario)) setHorario('') }} />
            <div className="grup">{horariosLibres(fecha).map((h) => <Elegir key={h} on={horario === h} onClick={() => { setHorario(h); setError('') }} icono={Clock} titulo={h.replace(' - ', ' a ').replace(/(am|pm)/g, ' $1')}>{diaLargo(fecha)}</Elegir>)}</div>
            <label className="cam">¿Algo que debamos saber?<textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" /></label>
          </section>
          <section className="hoja">
            <div className="sum">
              <div>Lo que falta pagar<b>{dinero(productos)}</b></div>
              <div>Envío<b>{!dir ? 'Elige tu dirección' : !envio ? 'Calculando…' : envio.costo != null ? dinero(envio.costo) : 'Te lo confirmamos'}</b></div>
              <div className="tt">Pagas al recibir<b>{dinero(productos + (envio?.costo || 0))}</b></div>
            </div>
            {error && <div className="avi r" role="alert">{error}</div>}
            <button type="button" className="btn" disabled={enviando} onClick={pedir}>{enviando ? 'Mandando…' : 'Pedir mi domicilio'}</button>
          </section>
        </div>
      </div>
      {ventanas}
      {ventana && 'dir' in ventana && <VentanaDireccion clienteId={id} dir={ventana.dir} onCerrar={() => setVentana(null)} onListo={(d) => { setDirecciones((l) => (ventana.dir ? l.map((x) => (x.id === d.id ? d : x)) : [d, ...l])); setDirId(d.id); setVentana(null); setError('') }} />}
      {ventana?.borrar && <Ventana titulo="¿Borrar esta dirección?" onCerrar={() => setVentana(null)}><p className="nota">{ventana.borrar.direccion}, {ventana.borrar.colonia}</p><button type="button" className="btn" onClick={() => borrar(ventana.borrar)}>Sí, borrarla</button><button type="button" className="cla" onClick={() => setVentana(null)}>Dejarla</button></Ventana>}
    </>
  )
}

// Envío: $50 hasta 5 km, $70 de ahí en adelante. A más de 15 km se confirma
// por WhatsApp (lo calcula /api/domicilios/distancia).
function useEnvio(dir) {
  const [res, setRes] = useState(null)
  const clave = dir ? `${dir.direccion}|${dir.colonia}` : ''
  useEffect(() => {
    if (!clave) return
    let vivo = true
    const [direccion, colonia] = clave.split('|')
    mandar('/api/domicilios/distancia', 'POST', { direccion, colonia }).then((d) => { if (vivo) setRes({ clave, costo: d.ok && d.dentroCobertura ? d.costoEnvio : null }) })
    return () => { vivo = false }
  }, [clave])
  return res?.clave === clave ? res : null
}

function VentanaDireccion({ clienteId, dir, onCerrar, onListo }) {
  const [f, setF] = useState(() => (dir ? {
    alias: dir.alias || '', calle: dir.direccion || '', colonia: dir.colonia || '', cp: dir.codigo_postal || '', entre_calles: dir.entre_calles || '', referencias: dir.referencias || '',
    instrucciones_acceso: dir.instrucciones_acceso || '', celular: dir.celular_contacto || '', lat: dir.lat ?? '', lng: dir.lng ?? '', punto_ok: typeof dir.lat === 'number' && typeof dir.lng === 'number',
  } : FORM_VACIO))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (!f.calle.trim() || !f.colonia.trim()) return setError('Escribe tu calle y tu colonia.')
    if (!f.punto_ok || f.lat === '' || f.lng === '') return setError('Falta confirmar tu casa en el mapa.')
    setGuardando(true); setError('')
    const r = await mandar('/api/clientes/direcciones', dir ? 'PATCH' : 'POST', {
      ...(dir ? { id: dir.id } : {}), cliente_id: clienteId, lat: Number(f.lat), lng: Number(f.lng), alias: f.alias || null, direccion: f.calle, colonia: f.colonia, codigo_postal: f.cp || null,
      entre_calles: f.entre_calles, referencias: f.referencias, instrucciones_acceso: f.instrucciones_acceso, celular_contacto: f.celular,
    })
    setGuardando(false)
    if (!r.ok) return setError(r.mensaje || 'No se pudo guardar.')
    onListo(r.direccion)
  }
  return (
    <Ventana titulo={dir ? 'Cambiar dirección' : 'Nueva dirección'} onCerrar={onCerrar}>
      <FormDireccion f={f} setF={setF} />
      {error && <div className="avi r" role="alert">{error}</div>}
      <button type="button" className="btn" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar dirección'}</button>
    </Ventana>
  )
}

// Ya quedó. De una vez puede sumar algo del Mercadito al mismo viaje.
function Listo({ id, fecha, horario, cliente }) {
  const { avisar } = useMarco()
  const [l, setL] = useState([])
  const [lleva, setLleva] = useState({})
  const [estado, setEstado] = useState('') // '' | 'mandando' | 'sumado' | mensaje de error
  useEffect(() => {
    supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0).order('id', { ascending: false }).limit(300)
      .then(({ data }) => setL((data || []).filter((p) => fotoDe(p.id, p.imagen_url)?.linda).slice(0, 12)))
  }, [])
  const items = l.filter((p) => lleva[p.id])
  const total = items.reduce((s, p) => s + p.precio_venta * lleva[p.id], 0)
  const sumar = (p) => {
    const n = (lleva[p.id] || 0) + 1
    if (n > p.stock) return avisar(`Solo hay ${cuantos(p.stock, 'pieza', 'piezas')}`)
    setLleva({ ...lleva, [p.id]: n })
  }
  const agregar = async () => {
    setEstado('mandando')
    const r = await mandar('/api/mercadito/pedidos', 'POST', { items: items.map((p) => ({ producto_id: p.id, cantidad: lleva[p.id] })), cliente_id: cliente.id, domicilio_id: id, recibir: 'domicilio' })
    setEstado(r.ok ? 'sumado' : r.mensaje || 'No se pudo agregar. Tu domicilio sí quedó.')
  }
  return (
    <div className="pila" style={{ paddingTop: 20 }}>
      <div className="vacio"><Chapo /><h2>Ya quedó tu domicilio</h2><p className="nota">{diaLargo(fecha)}, {horario.replace(' - ', ' a ')}.<br />Te avisamos por WhatsApp cuando salga.</p></div>
      {estado === 'sumado' ? <div className="avi v cen">Lo del Mercadito va en el mismo viaje.</div> : l.length > 0 && id && (
        <section className="sec"><div className="cabs"><div><h2>¿Te llevamos algo más?</h2><p>Va en el mismo viaje</p></div></div>
          <div className="riel">{l.map((p) => <TarjetaProducto key={p.id} producto={p} href={null} enCarrito={lleva[p.id] || 0} onAgregar={sumar} />)}</div>
          {estado && estado !== 'mandando' && <div className="avi r" role="alert">{estado}</div>}
          {items.length > 0 && <div style={{ display: 'grid', gap: 6, maxWidth: 480, width: '100%', margin: '0 auto' }}><button type="button" className="btn" disabled={estado === 'mandando'} onClick={agregar}>{estado === 'mandando' ? 'Agregando…' : `Agregar, ${dinero(total)}`}</button><button type="button" className="link" onClick={() => setLleva({})}>Quitar lo que elegí</button></div>}
        </section>
      )}
      <Link className={items.length && estado !== 'sumado' ? 'cla' : 'btn'} style={{ maxWidth: 480, width: '100%', margin: '0 auto' }} href="/cliente">Ir al inicio</Link>
    </div>
  )
}
