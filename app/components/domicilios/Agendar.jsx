'use client'
// Agendar un domicilio en cuatro pasos, con el resumen siempre a la vista.
// Solo crea el domicilio; el costo de envío se confirma después en su tarjeta.
import { useEffect, useRef, useState } from 'react'
import { Check, MapPin, Plus } from 'lucide-react'
import { pesos } from '@/app/components/caja/Piezas'
import { plural } from '@/lib/domicilios/cuentas'
import { Campo, CamposContacto, CamposCuando, CamposDireccion, puntoDe } from './CamposRutaDomicilio'
import EntregaCard from './EntregaCard'
import ResumenDomicilio from './ResumenDomicilio'
import SelectorCliente from './SelectorCliente'
import { Caja, Mini, Numero } from './Partes'

const VACIO = {
  cliente_id: '', direccion: '', colonia: '', referencias: '', celular_contacto: '', celular_contacto_adicional: '',
  fecha_preferida: '', horario: '', notas: '', entre_calles: '', recibe_nombre: '', instrucciones_acceso: '',
  hora_exacta: '', direccion_id: '', lat: '', lng: '', lat_ok: '', codigo_postal: '',
}
const leer = url => fetch(url).then(r => r.json()).catch(() => ({}))
const mandar = (url, cuerpo) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
const igual = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

const Paso = ({ n, t, children }) => <section className="dm-paso"><h3><Numero n={n} />{t}</h3>{children}</section>

export default function Agendar({ onCreado, onCerrar, avisar }) {
  const [clientes, setClientes] = useState([])
  const [form, setForm] = useState(VACIO)
  const [pedidos, setPedidos] = useState(null)
  const [anticipos, setAnticipos] = useState([])
  const [elegidas, setElegidas] = useState([]) // fechas de entrega
  const [apartados, setApartados] = useState([])
  const [conApartado, setConApartado] = useState({})
  const [direcciones, setDirecciones] = useState([])
  const [direccionId, setDireccionId] = useState(null) // id guardado o 'nueva'
  const [editar, setEditar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const turno = useRef(0) // si cambian rápido de cliente, solo vale el último
  const poner = p => setForm(f => ({ ...f, ...p }))

  useEffect(() => { leer('/api/clientes/listar').then(d => { if (d.ok) setClientes(d.clientes.filter(c => c.rol !== 'admin')) }) }, [])

  const usarGuardada = d => {
    setDireccionId(d.id); setEditar(false)
    setForm(f => ({
      ...f, direccion: d.direccion || '', colonia: d.colonia || '', referencias: d.referencias || '',
      celular_contacto: d.celular_contacto || f.celular_contacto,
      entre_calles: d.entre_calles || '', recibe_nombre: d.recibe_nombre || '', instrucciones_acceso: d.instrucciones_acceso || '',
      direccion_id: d.id, codigo_postal: d.codigo_postal || '',
      lat: d.lat ?? '', lng: d.lng ?? '', lat_ok: d.lat != null ? `${d.direccion || ''}|${d.colonia || ''}` : '',
    }))
  }
  const usarNueva = () => {
    setDireccionId('nueva')
    poner({ direccion: '', colonia: '', referencias: '', entre_calles: '', recibe_nombre: '', instrucciones_acceso: '', direccion_id: '', lat: '', lng: '', lat_ok: '', codigo_postal: '' })
  }

  const elegirCliente = async id => {
    const n = ++turno.current
    const c = clientes.find(x => String(x.id) === id)
    setForm(f => ({ ...VACIO, fecha_preferida: f.fecha_preferida, horario: f.horario, cliente_id: id, celular_contacto: c?.celular_contacto || c?.telefono || '' }))
    setPedidos(null); setAnticipos([]); setElegidas([]); setApartados([]); setConApartado({}); setDirecciones([]); setDireccionId(null); setEditar(false)
    if (!id) return
    const [p, a, ap, d] = await Promise.all([
      leer(`/api/cliente/pedidos?cliente_id=${id}`), leer(`/api/anticipos?cliente_id=${id}`),
      leer(`/api/apartados?cliente_id=${id}`), leer(`/api/clientes/direcciones?cliente_id=${id}`),
    ])
    if (n !== turno.current) return
    if (!p.ok) avisar('No se pudieron leer los pedidos del cliente. Vuelve a elegirlo.', true)
    setPedidos(p.ok ? p.pedidos.filter(x => x.estado?.toLowerCase() !== 'entregado') : [])
    setAnticipos(a.ok ? a.anticipos || [] : [])
    const aps = ap.ok ? ap.apartados || [] : []
    setApartados(aps)
    setConApartado(Object.fromEntries(aps.map(x => [x.id, true])))
    const dirs = d.ok ? d.direcciones || [] : []
    setDirecciones(dirs)
    // La más reciente viene primero: lo normal es que sea la misma de la última vez.
    if (dirs.length) usarGuardada(dirs[0]); else usarNueva()
  }

  const entregas = Object.values((pedidos || []).reduce((acc, p) => {
    const f = p.entregas?.fecha_entrega
    if (!f) return acc
    acc[f] ||= { fecha: f, entrega_id: p.entrega_id, productos: [], total: 0 }
    acc[f].productos.push(p)
    acc[f].total += p.precio_venta || 0
    return acc
  }, {})).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const lleva = entregas.filter(e => elegidas.includes(e.fecha))
  const llevaAp = apartados.filter(a => conApartado[a.id])
  const ids = new Set(lleva.map(e => e.entrega_id))
  const subtotal = lleva.reduce((s, e) => s + e.total, 0) + llevaAp.reduce((s, a) => s + (a.total || 0), 0)
  const pagado = anticipos.filter(a => ids.has(a.entrega_id)).reduce((s, a) => s + (a.monto || 0), 0) + llevaAp.reduce((s, a) => s + (a.anticipado || 0), 0)
  const sinEmpacar = lleva.flatMap(e => e.productos).filter(p => String(p.estado || '').toLowerCase() !== 'empacado').reduce((s, p) => s + (p.cantidad || 1), 0)

  // Siempre de la más antigua a la más nueva: quitar una quita las que siguen.
  const tocar = (e, i) => setElegidas(elegidas.includes(e.fecha) ? entregas.slice(0, i).map(x => x.fecha).filter(f => elegidas.includes(f)) : [...elegidas, e.fecha])

  const hay = lleva.length + llevaAp.length > 0
  const punto = puntoDe(form)
  const falta = !form.cliente_id ? 'Elige al cliente' : !hay ? 'Elige qué se entrega' : !form.direccion || !form.colonia ? 'Falta la dirección' : !punto ? 'Confirma el punto en el mapa' : !form.fecha_preferida ? 'Elige el día' : !form.horario ? 'Elige el horario' : ''

  const crear = async () => {
    setGuardando(true)
    const { cliente_id, direccion, colonia, referencias, celular_contacto, entre_calles, recibe_nombre, instrucciones_acceso } = form
    const r = await mandar('/api/domicilios/crear', {
      cliente_id, entrega_ids: lleva.map(e => e.entrega_id), apartado_ids: llevaAp.map(a => a.id),
      direccion, colonia, referencias, celular_contacto, celular_contacto_adicional: form.celular_contacto_adicional,
      fecha_preferida: form.fecha_preferida, horario: form.horario, hora_exacta: form.hora_exacta || null,
      entre_calles, recibe_nombre, instrucciones_acceso, direccion_id: form.direccion_id || null,
      lat: punto.lat, lng: punto.lng, notas: form.notas,
      distancia_km: null, costo_envio: null, subtotal, total: null, estado: 'pendiente',
    }).then(x => x.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión.' }))
    if (!r.ok) { setGuardando(false); avisar(`No se agendó: ${r.mensaje || 'intenta de nuevo'}`, true); return }
    mandar('/api/clientes/actualizar-direccion', { cliente_id, direccion, colonia, referencias, celular_contacto }).catch(() => {})
    // Una dirección nueva se guarda para la próxima, sin repetir las que ya tiene.
    if (direccionId === 'nueva' && !direcciones.some(d => igual(d.direccion, direccion) && igual(d.colonia, colonia))) {
      mandar('/api/clientes/direcciones', { cliente_id, direccion, colonia, referencias, celular_contacto, entre_calles, recibe_nombre, instrucciones_acceso, lat: punto.lat, lng: punto.lng, codigo_postal: form.codigo_postal || null }).catch(() => {})
    }
    onCreado(form.fecha_preferida)
  }

  const verCampos = direccionId === 'nueva' || editar || (direccionId && !punto)
  return (
    <Caja titulo="Agendar domicilio" ancha onCerrar={() => !guardando && onCerrar()}>
      <div className="dm-cu">
        <div className="dm-pasos">
          <Paso n={1} t="Cliente"><SelectorCliente clientes={clientes} valor={form.cliente_id} onSelect={elegirCliente} /></Paso>
          {form.cliente_id && (
            <Paso n={2} t="Qué se le entrega">
              {pedidos === null && <p className="cj-su" role="status">Buscando sus entregas…</p>}
              {pedidos !== null && !entregas.length && <p className="cj-su">{apartados.length ? 'No tiene estados de cuenta pendientes, solo apartados de tienda.' : 'Este cliente no tiene pedidos pendientes.'}</p>}
              {entregas.map((e, i) => (
                <EntregaCard key={e.fecha} entrega={e} esPrimera={i === 0 && entregas.length > 1} seleccionada={elegidas.includes(e.fecha)}
                  bloqueada={i > 0 && !elegidas.includes(entregas[i - 1].fecha)} anticipos={anticipos.filter(a => a.entrega_id === e.entrega_id)} onToggle={() => tocar(e, i)} />
              ))}
              {apartados.length > 0 && <h4 className="cj-su">Apartados de tienda. Toca para quitar o agregar.</h4>}
              {apartados.map(a => {
                const debe = Math.max(0, (a.total || 0) - (a.anticipado || 0))
                return (
                  <button key={a.id} type="button" className="dm-eg" aria-pressed={!!conApartado[a.id]} onClick={() => setConApartado(c => ({ ...c, [a.id]: !c[a.id] }))}>
                    <span className="pv-casilla" aria-hidden>{conApartado[a.id] && <Check size={18} />}</span>
                    <Mini it={{ foto: a.imagen_url, cantidad: a.cantidad }} />
                    <span className="dm-q"><b>{a.nombre_producto}</b><span className="cj-su">Total {pesos(a.total)}{a.anticipado > 0 && `, dejó ${pesos(a.anticipado)}`}</span></span>
                    <span className={`dm-m ${debe ? '' : 'ok'}`}>{debe ? `Debe ${pesos(debe)}` : 'Pagado'}</span>
                  </button>
                )
              })}
              {sinEmpacar > 0 && <p className="dm-msg ojo">Falta empacar {plural(sinEmpacar, 'pieza', 'piezas')}. Hazlo antes de salir, para no olvidar nada.</p>}
            </Paso>
          )}
          {form.cliente_id && direccionId && (
            <Paso n={3} t="A dónde">
              {direcciones.length > 0 && (
                <div className="dm-ops">
                  {direcciones.map(d => <button key={d.id} type="button" className="dm-op" aria-pressed={direccionId === d.id} onClick={() => usarGuardada(d)}>{d.alias && <b>{d.alias}</b>}{d.direccion}<br />{d.colonia}</button>)}
                  <button type="button" className="dm-op" aria-pressed={direccionId === 'nueva'} onClick={usarNueva}><Plus size={22} aria-hidden /><b>Otra dirección</b></button>
                </div>
              )}
              {verCampos ? <CamposDireccion key={direccionId} form={form} onChange={poner} /> : (
                <><p className="dm-aviso"><MapPin size={20} aria-hidden />Punto confirmado en el mapa</p>
                <button type="button" className="dm-liga" onClick={() => setEditar(true)}>Ver o corregir esta dirección</button></>
              )}
              <CamposContacto form={form} onChange={poner} />
            </Paso>
          )}
          {form.cliente_id && direccionId && (
            <Paso n={4} t="Cuándo">
              <CamposCuando form={form} onChange={poner} />
              <Campo form={form} onChange={poner} et="Notas" k="notas" placeholder="Algo más que se deba saber de esta entrega" />
            </Paso>
          )}
        </div>
        <ResumenDomicilio direccion={form.direccion} colonia={form.colonia} porPagar={Math.max(0, subtotal - pagado)}>
          <button type="button" className="pv-btn dm-g" disabled={!!falta || guardando} onClick={crear}>{guardando ? 'Agendando…' : falta || 'Agendar domicilio'}</button>
        </ResumenDomicilio>
      </div>
    </Caja>
  )
}
