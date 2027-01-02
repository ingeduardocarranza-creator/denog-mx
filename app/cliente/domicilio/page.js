'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { Check, MapPin, Plus } from 'lucide-react'
import Marco, { Cargando, useMarco } from '../../components/tienda/Marco'
import { Listo as Palomita } from '../../components/tienda/Carrito'
import { SinConexion, TarjetaDomicilio, VentanasCuenta } from '../../components/tienda/Cuenta'
import { cuantos, diaLargo, dinero, TarjetaProducto, Ventana } from '../../components/tienda/Piezas'
import { useCuenta } from '../../components/tienda/useCuenta'
import { Campo, CamposContacto, CamposDireccion, puntoDe } from '../../components/domicilios/CamposRutaDomicilio'
import EntregaCard from '../../components/domicilios/EntregaCard'
import FechaHorario, { horariosCliente } from '../../components/domicilios/FechaHorario'
import ResumenDomicilio from '../../components/domicilios/ResumenDomicilio'
import { Mini as MiniDom, Numero } from '../../components/domicilios/Partes'
import { COLUMNAS_PUBLICAS } from '../../../lib/mercadito/columnas'
import { fotoDe } from '../../../lib/mercadito/estudio'
import { presentar } from '../../../lib/mercadito/nombres'
import { sumaArticulos } from '../../../lib/cliente/cuenta'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')
const mandar = (url, method, cuerpo) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).then((r) => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta otra vez.' }))

export default function Domicilio() {
  return <Marco tab="domicilio" titulo="A domicilio"><Pedir /></Marco>
}

const VACIA = { direccion: '', colonia: '', entre_calles: '', codigo_postal: '', referencias: '', instrucciones_acceso: '', celular_contacto: '', celular_contacto_adicional: '', alias: '', lat: '', lng: '', lat_ok: '' }
const deGuardada = (d) => ({
  ...VACIA, direccion: d.direccion || '', colonia: d.colonia || '', entre_calles: d.entre_calles || '', codigo_postal: d.codigo_postal || '', referencias: d.referencias || '',
  instrucciones_acceso: d.instrucciones_acceso || '', celular_contacto: d.celular_contacto || '', alias: d.alias || '',
  lat: d.lat ?? '', lng: d.lng ?? '', lat_ok: d.lat != null ? `${d.direccion || ''}|${d.colonia || ''}` : '',
})
const Paso = ({ n, t, children }) => <section className="dm-paso"><h3><Numero n={n} />{t}</h3>{children}</section>

// Los mismos pasos y piezas que "Agendar" del panel y del punto de venta
// (app/components/domicilios), sin elegir cliente ni lo del empaque y la ruta.
function Pedir() {
  const { avisar } = useMarco()
  const { cuenta, recargar } = useCuenta()
  const [fuera, setFuera] = useState([]) // entregas que NO quiere en este domicilio
  const [conApartado, setConApartado] = useState({})
  const [direcciones, setDirecciones] = useState(null)
  const [dirId, setDirId] = useState(null) // id guardado o 'nueva'
  const [editar, setEditar] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [form, setForm] = useState({ ...VACIA, fecha_preferida: '', horario: '', notas: '' })
  const [ver, setVer] = useState(null)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(null)
  const celular = useRef('')
  const id = cuenta?.cliente.id
  const poner = (x) => { setError(''); setForm((f) => ({ ...f, ...x })) }

  const usar = (d) => { setDirId(d.id); setEditar(false); setForm((f) => ({ ...f, ...deGuardada(d), celular_contacto: d.celular_contacto || celular.current })) }
  const usarNueva = () => { setDirId('nueva'); setEditar(true); setForm((f) => ({ ...f, ...VACIA, celular_contacto: celular.current })) }

  useEffect(() => {
    if (!id) return
    fetch(`/api/clientes/direcciones?cliente_id=${id}`).then((r) => r.json()).catch(() => ({})).then((d) => {
      const l = d.direcciones || []
      celular.current = d.perfil?.celular || ''
      setDirecciones(l)
      if (l[0]) usar(l[0]); else usarNueva()
    })
  }, [id])

  const entregas = useMemo(() => {
    if (!cuenta) return []
    const yaVan = new Set(cuenta.activos.flatMap((d) => d.entrega_ids || []))
    return cuenta.entregas.filter((e) => e.lista && e.entrega_id && e.fecha && e.porRecoger.length && !yaVan.has(e.entrega_id))
      // Lo que ya se llevó de esa entrega también cuenta: sus pagos lo cubren.
      .map((e) => { const total = sumaArticulos(e.porRecoger); return { ...e, productos: e.porRecoger, total, paga: Math.min(total, e.falta) } })
  }, [cuenta])

  if (!cuenta || !direcciones) return <Cargando />
  if (!cuenta.ok) return <SinConexion onOtra={recargar} />
  if (listo) return <Listo {...listo} cliente={cuenta.cliente} />

  const apartados = cuenta.apartados.filter((a) => !a.domicilio_id)
  const lleva = entregas.filter((e) => !fuera.includes(e.entrega_id))
  const llevaAp = apartados.filter((a) => conApartado[a.id])
  const porPagar = lleva.reduce((s, e) => s + e.paga, 0) + llevaAp.reduce((s, a) => s + a.saldo, 0)
  const activos = cuenta.activos.map((d) => <TarjetaDomicilio key={d.id} d={d} cuenta={cuenta} onVer={setVer} />)
  const ventanas = <VentanasCuenta cuenta={cuenta} ver={ver} onVer={setVer} />
  const titulo = <div className="hola solo"><h1 style={{ fontSize: 44 }}>A domicilio</h1></div>

  if (!entregas.length && !apartados.length) {
    return (
      <>
        {titulo}
        <div className="pila" style={{ maxWidth: 720, width: '100%', margin: '0 auto' }}>
          {activos}
          {!activos.length && <div className="vacio"><h2>Nada por llevarte hoy</h2><p className="nota">Cuando tu entrega esté en la tienda, aquí la pides a tu casa.</p></div>}
          <Link className="btn" href="/mercadito">Ver el Mercadito</Link>
        </div>
        {ventanas}
      </>
    )
  }

  // Siempre de la más antigua a la más nueva: quitar una quita las que siguen.
  const tocar = (i) => { setError(''); setFuera(fuera.includes(entregas[i].entrega_id) ? entregas.slice(i + 1).map((e) => e.entrega_id).filter((x) => fuera.includes(x)) : entregas.slice(i).map((e) => e.entrega_id)) }
  const guardada = direcciones.find((d) => d.id === dirId)
  const punto = puntoDe(form)
  const verCampos = !guardada || editar
  const falta = !lleva.length && !llevaAp.length ? 'Elige qué te llevamos' : !form.direccion.trim() || !form.colonia.trim() ? 'Falta tu dirección' : verCampos && !punto ? 'Confirma tu casa en el mapa' : !form.fecha_preferida ? 'Elige el día' : !horariosCliente(form.fecha_preferida).includes(form.horario) ? 'Elige el horario' : ''

  const pedir = async () => {
    setEnviando(true); setError('')
    const { direccion, colonia, referencias, celular_contacto, entre_calles, instrucciones_acceso } = form
    // La dirección nueva, o lo que corrigió, queda guardado para la próxima.
    let direccion_id = guardada?.id || null
    if (verCampos) {
      const g = await mandar('/api/clientes/direcciones', guardada ? 'PATCH' : 'POST', { ...(guardada ? { id: guardada.id } : {}), cliente_id: id, alias: form.alias || null, direccion, colonia, referencias, celular_contacto, entre_calles, instrucciones_acceso, codigo_postal: form.codigo_postal || null, lat: punto.lat, lng: punto.lng })
      if (!g.ok) { setEnviando(false); setError(g.mensaje || 'No se pudo guardar tu dirección.'); return }
      direccion_id = g.direccion.id
      setDirecciones((l) => [g.direccion, ...l.filter((x) => x.id !== g.direccion.id)]); setDirId(g.direccion.id); setEditar(false)
    }
    const r = await mandar('/api/domicilios/crear', 'POST', {
      cliente_id: id, entrega_ids: lleva.map((e) => e.entrega_id), apartado_ids: llevaAp.map((a) => a.id),
      direccion, colonia, referencias, entre_calles, instrucciones_acceso, direccion_id, lat: punto?.lat ?? null, lng: punto?.lng ?? null,
      celular_contacto, celular_contacto_adicional: form.celular_contacto_adicional,
      fecha_preferida: form.fecha_preferida, horario: form.horario, notas: form.notas, distancia_km: null, costo_envio: null,
      // El total de la mercancía, igual que en el panel: lo pagado se descuenta allá.
      subtotal: lleva.reduce((s, e) => s + e.total, 0) + llevaAp.reduce((s, a) => s + (a.total || 0), 0), total: null,
    })
    setEnviando(false)
    if (!r.ok) { setError(r.mensaje || 'No se pudo pedir tu domicilio.'); return }
    setListo({ id: r.domicilio?.id, fecha: form.fecha_preferida, horario: form.horario })
    window.scrollTo({ top: 0 })
  }

  const borrar = async () => {
    const r = await mandar('/api/clientes/direcciones', 'DELETE', { id: guardada.id, cliente_id: id })
    setBorrando(false)
    if (!r.ok) { avisar('No se pudo borrar'); return }
    const l = direcciones.filter((x) => x.id !== guardada.id)
    setDirecciones(l)
    if (l[0]) usar(l[0]); else usarNueva()
  }

  return (
    <>
      {titulo}
      {activos}
      <section className="hoja dmc dm-ven dm-cu">
        <div className="dm-pasos">
          <Paso n={1} t="Qué te llevamos">
            {entregas.map((e, i) => (
              <EntregaCard key={e.k} cliente entrega={e} esPrimera={i === 0 && entregas.length > 1} seleccionada={lleva.includes(e)} bloqueada={i > 0 && !lleva.includes(entregas[i - 1])}
                anticipos={[{ monto: e.total - e.paga }]} onToggle={() => tocar(i)} />
            ))}
            {apartados.map((a) => (
              <button key={a.id} type="button" className="dm-eg" aria-pressed={!!conApartado[a.id]} onClick={() => { setError(''); setConApartado((c) => ({ ...c, [a.id]: !c[a.id] })) }}>
                <span className="pv-casilla" aria-hidden>{conApartado[a.id] && <Check size={18} />}</span>
                <MiniDom it={{ foto: fotoDe(a.producto_id, a.imagen_url, true)?.src, cantidad: a.cantidad }} />
                <span className="dm-q"><b>{presentar(a.nombre).nombre}</b><span className="cj-su">Apartado en la tienda</span></span>
                <span className={`dm-m ${a.saldo ? '' : 'ok'}`}>{a.saldo ? `Falta ${dinero(a.saldo)}` : 'Pagado'}</span>
              </button>
            ))}
          </Paso>
          <Paso n={2} t="A dónde">
            {direcciones.length > 0 && (
              <div className="dm-ops">
                {direcciones.map((d) => <button key={d.id} type="button" className="dm-op" aria-pressed={dirId === d.id} onClick={() => usar(d)}>{d.alias && <b>{d.alias}</b>}{d.direccion}<br />{d.colonia}</button>)}
                <button type="button" className="dm-op" aria-pressed={dirId === 'nueva'} onClick={usarNueva}><Plus size={22} aria-hidden /><b>Otra dirección</b></button>
              </div>
            )}
            {verCampos ? (
              <>
                <CamposDireccion key={dirId} form={form} onChange={poner} />
                <Campo form={form} onChange={poner} et="Ponle un nombre" k="alias" placeholder="Casa, Trabajo, Mamá" />
              </>
            ) : (
              <>
                {punto && <p className="dm-aviso"><MapPin size={20} aria-hidden />Punto confirmado en el mapa</p>}
                <div style={{ display: 'flex', gap: 22 }}><button type="button" className="dm-liga" onClick={() => setEditar(true)}>Ver o corregir esta dirección</button><button type="button" className="dm-liga" onClick={() => setBorrando(true)}>Borrarla</button></div>
              </>
            )}
            <CamposContacto form={form} onChange={poner} />
          </Paso>
          <Paso n={3} t="Cuándo">
            <FechaHorario cliente form={form} onChange={poner} />
            <Campo form={form} onChange={poner} et="Notas" k="notas" placeholder="Algo más que debamos saber" />
          </Paso>
        </div>
        <ResumenDomicilio cliente direccion={form.direccion} colonia={form.colonia} porPagar={porPagar}>
          {error && <p className="dm-msg mal" role="alert">{error}</p>}
          <button type="button" className="pv-btn dm-g" disabled={!!falta || enviando} onClick={pedir}>{enviando ? 'Mandando…' : falta || 'Pedir mi domicilio'}</button>
        </ResumenDomicilio>
      </section>
      {ventanas}
      {borrando && <Ventana titulo="¿Borrar esta dirección?" onCerrar={() => setBorrando(false)}><p className="nota">{guardada.direccion}, {guardada.colonia}</p><button type="button" className="btn" onClick={borrar}>Sí, borrarla</button><button type="button" className="cla" onClick={() => setBorrando(false)}>Dejarla</button></Ventana>}
    </>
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
      <div className="vacio"><Palomita /><h2>Ya quedó tu domicilio</h2><p className="nota">{diaLargo(fecha)}, {horario.replace(' - ', ' a ')}.<br />Te avisamos por WhatsApp cuando salga.</p></div>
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
