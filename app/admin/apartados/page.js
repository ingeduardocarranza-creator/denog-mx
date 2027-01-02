'use client'
import '@/app/components/pos/vidrio.css'
import './apartados.css'
import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { ArrowRight, Camera, Check, Clock, Minus, Pencil, Plus, Search, ShoppingBag, Trash2, Undo2, UserPlus, X } from 'lucide-react'
import CamaraLector from '@/app/components/CamaraLector'
import AccesoNuevo from '@/app/components/clientes/AccesoNuevo'
import { claveNueva } from '@/lib/clientes/acceso'
import ProductoFoto, { FotoGrande } from '@/app/components/pos/ProductoFoto'
import { UMBRAL_DESCUENTO_PCT, UMBRAL_DESCUENTO_MONTO } from '@/lib/pos/tiendaUtils'
import { diasApartado, venceAviso, DIAS_PARA_LIBERAR } from '@/lib/pos/apartadosUtils'

// ---------------------------------------------------------------------------
// Apartados de tienda: apartar artículos para un cliente y ver qué hay guardado.
//
// Aquí NO se cobra ni se abona: los abonos van en Anticipos (pestaña
// Apartados) y la entrega en el punto de venta. Dos vistas: "Apartar" y
// "Guardados" (esta última solo admin). Mismo diseño que el punto de venta.
// ---------------------------------------------------------------------------

const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`
const fechaCorta = (f) => { if (!f) return ''; const d = new Date(String(f).replace(' ', 'T')); return `${d.getDate()} ${MESES[d.getMonth()]}` }
const iniciales = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()
const pl = (n, uno, varios = uno + 's') => `${n} ${n === 1 ? uno : varios}`
const post = (cuerpo) => fetch('/api/apartados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(r => r.json()).catch(() => ({ ok: false, mensaje: 'Sin conexión' }))

// Mismas reglas de remate que el punto de venta.
const remateDe = (l) => {
  const cat = Number(l.producto.precio_venta) || 0
  const total = Math.max(0, (cat - l.precio) * l.cantidad)
  const pct = cat > 0 ? total / (cat * l.cantidad) : 0
  return { pct, grande: total > UMBRAL_DESCUENTO_MONTO || pct > UMBRAL_DESCUENTO_PCT }
}

export default function Apartados() {
  const [vista, setVista] = useState('apartar')
  const [rol, setRol] = useState(null)
  const [clientes, setClientes] = useState([])
  const [productos, setProductos] = useState([])
  const [apartados, setApartados] = useState([])
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState(null)
  const [foto, setFoto] = useState(null)

  const notificar = (tipo, texto) => { setAviso({ tipo, texto }); setTimeout(() => setAviso(null), 4500) }
  const cargarApartados = async () => {
    const r = await fetch('/api/apartados').then(r => r.json()).catch(() => ({ ok: false }))
    if (r.ok) setApartados(r.apartados)
    else notificar('error', r.mensaje || 'No se pudieron cargar los apartados')
    setCargando(false)
  }
  const cargarProductos = async () => {
    const r = await fetch('/api/productos?stock=true').then(r => r.json()).catch(() => ({ ok: false }))
    if (r.ok) setProductos(r.productos)
  }
  useEffect(() => {
    fetch('/api/clientes/listar').then(r => r.json()).then(d => { if (d.ok) setClientes((d.clientes || []).filter(c => c.activo !== false)) })
    let r = null
    try { r = JSON.parse(localStorage.getItem('cliente') || 'null')?.rol || '' } catch { r = '' }
    // El colaborador solo aparta: no necesita (ni ve) la lista.
    const iniciar = async () => {
      await Promise.all([cargarProductos(), r === 'admin' ? cargarApartados() : null])
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRol(r)
    iniciar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const esAdmin = rol === 'admin'

  return (
    <div className="pv ap">
      <div className="pv-marco">
        <header className="pv-vidrio pv-cab">
          <div key={vista} className="pv-titulo">
            <div className="pv-suave" style={{ fontSize: 13, fontWeight: 600 }}>Apartados · estás en</div>
            <h1 className="ap-h1">{vista === 'apartar' ? 'Apartar' : 'Guardados'}</h1>
            <div className="pv-suave" style={{ fontSize: 13, marginTop: 2 }}>
              {vista === 'apartar' ? 'Guarda artículos de la tienda para un cliente' : 'Lo que está guardado y de quién es'}
            </div>
          </div>
          {esAdmin && (
            <nav className="pv-vidrio pv-tabs ap-tabs" data-vista={vista} aria-label="Vistas">
              <span className="pv-gota ap-gota" aria-hidden />
              <button type="button" className="pv-tab" aria-pressed={vista === 'apartar'} onClick={() => setVista('apartar')}><Plus size={19} aria-hidden /> Apartar</button>
              <button type="button" className="pv-tab" aria-pressed={vista === 'guardados'} onClick={() => setVista('guardados')}><ShoppingBag size={19} aria-hidden /> Guardados <span className="ap-n">{apartados.length}</span></button>
            </nav>
          )}
          {esAdmin && <Link href="/admin/anticipos?pestana=apartados" className="pv-claro">Abonar en Anticipos <ArrowRight size={17} aria-hidden /></Link>}
        </header>

        {aviso && <div className="pv-vidrio" role="status" style={{ padding: '14px 20px', textAlign: 'center', fontSize: 15, fontWeight: 700, color: aviso.tipo === 'error' ? 'var(--rojo-t)' : '#0b6e4f' }}>{aviso.texto}</div>}

        <div key={vista} className="pv-entra" style={{ '--lado': vista === 'apartar' ? -1 : 1 }}>
          {vista === 'apartar'
            ? <Apartar clientes={clientes} setClientes={setClientes} productos={productos} esAdmin={esAdmin} notificar={notificar} onFoto={setFoto}
                alTerminar={() => { cargarProductos(); if (esAdmin) cargarApartados() }} />
            : <Guardados apartados={apartados} cargando={cargando} notificar={notificar} onFoto={setFoto}
                recargar={() => { cargarApartados(); cargarProductos() }} />}
        </div>
      </div>
      {foto && <FotoGrande foto={foto} onCerrar={() => setFoto(null)} />}
    </div>
  )
}

// ═══ Apartar ══════════════════════════════════════════════════════════════
function Apartar({ clientes, setClientes, productos, esAdmin, notificar, onFoto, alTerminar }) {
  const [cliente, setCliente] = useState(null)
  const [qCliente, setQCliente] = useState('')
  const [alta, setAlta] = useState(null)
  const [acceso, setAcceso] = useState(null) // { c, clave } de quien se acaba de dar de alta
  const [errorAlta, setErrorAlta] = useState('')
  const [q, setQ] = useState('')
  const [camara, setCamara] = useState(false)
  const [lineas, setLineas] = useState([])
  const [editando, setEditando] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [ultimo, setUltimo] = useState(null)

  const hallados = useMemo(() => {
    const t = qCliente.trim().toLowerCase()
    return t ? clientes.filter(c => (c.nombre || '').toLowerCase().includes(t) || (c.telefono || '').includes(t)).slice(0, 5) : []
  }, [qCliente, clientes])
  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase()
    return productos.filter(p => !t || (p.nombre || '').toLowerCase().includes(t) || (p.codigo_barras || '') === t).slice(0, 24)
  }, [q, productos])

  const cambiar = (id, datos) => setLineas(ls => ls.map(l => l.producto.id === id ? { ...l, ...datos } : l))
  const agregar = (p) => {
    const l = lineas.find(x => x.producto.id === p.id)
    if ((l?.cantidad || 0) + 1 > Number(p.stock || 0)) return notificar('error', `Solo hay ${p.stock} de ${p.nombre}`)
    setUltimo(null)
    if (l) cambiar(p.id, { cantidad: l.cantidad + 1 })
    else setLineas(ls => [...ls, { producto: p, cantidad: 1, precio: Number(p.precio_venta) || 0, autoriza: '' }])
  }
  const limpio = (c) => String(c || '').trim().replace(/^0+/, '')
  const alLeer = (textos) => {
    const p = productos.find(x => textos.some(t => limpio(t) && limpio(x.codigo_barras) === limpio(t)))
    if (!p) { notificar('error', `No hay producto con stock con el código ${String(textos[0]).slice(0, 24)}`); return false }
    agregar(p); setCamara(false); return true
  }
  const crear = async () => {
    const nombre = alta.nombre.trim(), tel = alta.telefono.replace(/\D/g, '')
    if (nombre.length < 2) return setErrorAlta('Escribe el nombre')
    if (tel.length < 10) return setErrorAlta('Escribe el teléfono a 10 dígitos')
    const igual = clientes.find(c => (c.telefono || '').replace(/\D/g, '').slice(-10) === tel.slice(-10))
    if (igual) return setErrorAlta(`Ese teléfono ya es de ${igual.nombre}`)
    const clave = claveNueva()
    const r = await fetch('/api/clientes/crear', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre, telefono: tel, usuario: tel, password: clave, limite_credito: 0, requiere_anticipo: false }) })
      .then(r => r.json()).catch(() => ({ ok: false, mensaje: 'Sin conexión' }))
    if (!r.ok) return setErrorAlta(r.mensaje || 'No se pudo crear el cliente')
    setClientes(cs => [...cs, r.cliente]); setCliente(r.cliente); setAcceso({ c: r.cliente, clave }); setAlta(null); setQCliente('')
  }

  const total = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0)
  const piezas = lineas.reduce((s, l) => s + l.cantidad, 0)
  const faltaAutoriza = lineas.some(l => remateDe(l).grande && !l.autoriza.trim())
  const confirmar = async () => {
    setGuardando(true)
    const quedan = []; let hechos = 0, monto = 0, falla = ''
    for (const l of lineas) {
      const r = await post({ accion: 'apartar', cliente_id: cliente.id, producto_id: l.producto.id, cantidad: l.cantidad, precio: l.precio, autorizado_por: l.autoriza })
      if (r.ok) { hechos += l.cantidad; monto += l.precio * l.cantidad } else { quedan.push(l); falla = `${l.producto.nombre}: ${r.mensaje || 'no se pudo apartar'}` }
    }
    setGuardando(false); setLineas(quedan); setEditando(null); alTerminar()
    if (hechos) setUltimo({ nombre: cliente.nombre, hechos, monto })
    if (quedan.length) notificar('error', falla); else setCliente(null)
  }

  return (
    <div className="pv-dos">
      <section className="pv-vidrio ap-panel">
        <h2 className="ap-h2">¿Qué se aparta?</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="pv-campo" style={{ flex: 1 }}><Search size={20} aria-hidden /><input placeholder="Busca o escanea un producto" value={q} onChange={e => setQ(e.target.value)} />
            {q && <button type="button" aria-label="Borrar búsqueda" onClick={() => setQ('')}><X size={18} /></button>}</label>
          <button type="button" className="pv-claro ap-camara" aria-label="Escanear con la cámara" style={{ minHeight: 50 }} aria-pressed={camara} onClick={() => setCamara(c => !c)}><Camera size={20} aria-hidden /> <span>Cámara</span></button>
        </div>
        <CamaraLector abiertaExterna={camara} alCambiar={setCamara} onLeer={alLeer} cerrarAlLeer pausa={1500} claseCerrar="pv-claro" ayuda="Apunta al código del producto" />
        <div className="ap-productos">
          {visibles.map(p => {
            const lleva = lineas.find(l => l.producto.id === p.id)?.cantidad || 0
            return (
              <div key={p.id} className="pv-item ap-prod" data-lleva={lleva > 0}>
                <ProductoFoto imagenUrl={p.imagen_url} categoria={p.categoria} nombre={p.nombre} size={76} onAmpliar={onFoto} />
                <div className="ap-prod-t">
                  <div className="ap-nombre">{p.nombre}</div>
                  <div className="ap-pie"><b>{fmt(p.precio_venta)}</b><span className="pv-suave">{p.stock - lleva === 0 ? 'Ya no quedan' : `Quedan ${p.stock - lleva}`}</span></div>
                </div>
                <button type="button" className="pv-btn pv-mas" aria-label={`Agregar ${p.nombre}`} disabled={lleva >= p.stock} onClick={() => agregar(p)}>{lleva ? <b>{lleva}</b> : <Plus size={20} />}</button>
              </div>
            )
          })}
        </div>
        {!visibles.length && <p className="pv-suave ap-vacio">{q ? 'No hay productos con stock que coincidan' : 'Cargando productos…'}</p>}
      </section>

      <aside className="pv-col pv-lado">
        <section className="pv-vidrio ap-panel">
          <h2 className="ap-h2">¿Para quién?</h2>
          {cliente ? (<>
            <div className="ap-cliente"><span className="ap-inicial">{iniciales(cliente.nombre)}</span>
              <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.2 }}>{cliente.nombre}</div><div className="pv-suave" style={{ fontSize: 13.5 }}>{cliente.telefono}</div></div>
              <button type="button" className="pv-claro" onClick={() => setCliente(null)}>Cambiar</button></div>
            {acceso?.c.id === cliente.id && <AccesoNuevo acceso={acceso} />}</>
          ) : alta ? (
            <>
              <label className="pv-campo"><input autoFocus placeholder="Nombre completo" value={alta.nombre} onChange={e => setAlta({ ...alta, nombre: e.target.value })} /></label>
              <label className="pv-campo"><input inputMode="tel" placeholder="Teléfono a 10 dígitos" value={alta.telefono} onChange={e => setAlta({ ...alta, telefono: e.target.value })} /></label>
              {errorAlta && <div style={{ color: 'var(--rojo-t)', fontSize: 14, fontWeight: 700 }}>{errorAlta}</div>}
              <div className="ap-dos"><button type="button" className="pv-claro" onClick={() => setAlta(null)}>Cancelar</button><button type="button" className="pv-btn" onClick={crear}>Crear cliente</button></div>
            </>
          ) : (
            <>
              <label className="pv-campo"><Search size={20} aria-hidden /><input placeholder="Nombre o teléfono" value={qCliente} onChange={e => setQCliente(e.target.value)} /></label>
              {hallados.map(c => <button key={c.id} type="button" className="pv-item ap-res" onClick={() => { setCliente(c); setQCliente('') }}><span className="ap-inicial chica">{iniciales(c.nombre)}</span>{c.nombre}</button>)}
              <button type="button" className="pv-claro" onClick={() => { setAlta({ nombre: qCliente, telefono: '' }); setErrorAlta('') }}><UserPlus size={18} aria-hidden /> Cliente nuevo</button>
            </>
          )}
        </section>

        <section className="pv-vidrio pv-caja">
          {ultimo && !lineas.length ? (
            <div style={{ textAlign: 'center', padding: '14px 0', color: '#0b6e4f' }}><Check size={40} style={{ margin: '0 auto 6px' }} aria-hidden />
              <div style={{ fontSize: 19, fontWeight: 800 }}>Apartado para {ultimo.nombre}</div><div style={{ fontSize: 14.5, fontWeight: 600 }}>{pl(ultimo.hechos, 'pieza')} · {fmt(ultimo.monto)}</div></div>
          ) : (
            <>
              {!lineas.length && <p className="pv-suave ap-vacio">Toca + en un producto para agregarlo.</p>}
              {lineas.map(l => {
                const { pct, grande } = remateDe(l), id = l.producto.id, abierto = editando === id || (grande && !l.autoriza.trim())
                return (
                  <div key={id} className="ap-linea">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                      <ProductoFoto imagenUrl={l.producto.imagen_url} categoria={l.producto.categoria} size={48} />
                      <div style={{ flex: 1, minWidth: 0 }}><div className="ap-nombre">{l.producto.nombre}</div>
                        <button type="button" className="ap-precio" onClick={() => setEditando(abierto ? null : id)}>{fmt(l.precio)} c/u <Pencil size={13} aria-label="Cambiar precio" />{pct > 0 && <span className="pv-pildora pv-alerta" style={{ padding: '2px 8px', fontSize: 12 }}>−{Math.round(pct * 100)}%</span>}</button></div>
                      <b className="tabular-nums" style={{ fontSize: 16 }}>{fmt(l.precio * l.cantidad)}</b>
                    </div>
                    <div className="ap-cant">
                      <button type="button" className="pv-claro pv-cant" aria-label="Quitar uno" onClick={() => l.cantidad > 1 ? cambiar(id, { cantidad: l.cantidad - 1 }) : setLineas(ls => ls.filter(x => x !== l))}>{l.cantidad > 1 ? <Minus size={17} /> : <Trash2 size={17} />}</button>
                      <b className="tabular-nums">{l.cantidad}</b>
                      <button type="button" className="pv-claro pv-cant" aria-label="Agregar uno" disabled={l.cantidad >= l.producto.stock} onClick={() => agregar(l.producto)}><Plus size={17} /></button>
                      {esAdmin && l.producto.costo != null && <span className="pv-suave" style={{ marginLeft: 'auto', fontSize: 13 }}>Ganas {fmt((l.precio - l.producto.costo) * l.cantidad)}</span>}
                    </div>
                    {abierto && <div className="ap-dos">
                      <label className="pv-campo">$<input type="number" aria-label="Precio de cada uno" value={l.precio} onChange={e => cambiar(id, { precio: Math.max(0, Number(e.target.value)) })} /></label>
                      {grande && <label className="pv-campo"><input placeholder="¿Quién autoriza?" value={l.autoriza} onChange={e => { setEditando(id); cambiar(id, { autoriza: e.target.value }) }} /></label>}
                    </div>}
                  </div>
                )
              })}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span className="pv-suave" style={{ fontSize: 15, fontWeight: 600 }}>Total · {pl(piezas, 'pieza')}</span><span className="pv-total" style={{ fontSize: 40 }}>{fmt(total)}</span></div>
              <button type="button" className="pv-btn pv-cobrar" disabled={!cliente || !lineas.length || faltaAutoriza || guardando} onClick={confirmar}>
                {guardando ? 'Apartando…' : !lineas.length ? 'Agrega un producto' : !cliente ? 'Elige un cliente' : faltaAutoriza ? 'Falta quién autoriza' : `Apartar para ${cliente.nombre.split(' ')[0]}`}
              </button>
            </>
          )}
        </section>
      </aside>
    </div>
  )
}

// ═══ Guardados ════════════════════════════════════════════════════════════
function Guardados({ apartados, cargando, notificar, onFoto, recargar }) {
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [soltar, setSoltar] = useState(null)

  const estado = (a) => a.total - a.anticipado <= 0.5 ? 'pagado' : venceAviso(a) ? 'vencido' : 'debe'
  const cuenta = (e) => apartados.filter(a => estado(a) === e).length
  const grupos = useMemo(() => {
    const m = {}, t = q.trim().toLowerCase()
    for (const a of apartados) {
      if (filtro !== 'todos' && estado(a) !== filtro) continue
      if (t && !`${a.cliente_nombre} ${a.nombre_producto}`.toLowerCase().includes(t)) continue
      ;(m[a.cliente_id] ||= { id: a.cliente_id, nombre: a.cliente_nombre, items: [] }).items.push(a)
    }
    return Object.values(m).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [apartados, q, filtro])

  const confirmar = async () => {
    const a = soltar, conDinero = a.anticipado > 0
    const r = await post({ accion: conDinero ? 'liberar' : 'quitar', apartado_id: a.id })
    setSoltar(null)
    if (!r.ok) return notificar('error', r.mensaje || 'No se pudo completar')
    notificar('exito', `${a.nombre_producto} regresó a la tienda`); recargar()
  }

  return (
    <div className="pv-col">
      <div className="ap-filtros">
        {[['todos', 'Todo lo guardado', apartados.length, '#98391f'], ['pagado', 'Pagados, por entregar', cuenta('pagado'), '#0b6e4f'], ['debe', 'Todavía deben', cuenta('debe'), '#2f4f78'], ['vencido', `Más de ${DIAS_PARA_LIBERAR} días`, cuenta('vencido'), '#7a4a05']].map(([v, t, n, c]) => (
          <button key={v} type="button" className="pv-vidrio ap-filtro" style={{ '--c': c }} aria-pressed={filtro === v} onClick={() => setFiltro(v)}><strong>{n}</strong><span>{t}</span></button>
        ))}
      </div>
      <label className="pv-campo"><Search size={20} aria-hidden /><input placeholder="Busca por cliente o artículo" value={q} onChange={e => setQ(e.target.value)} /></label>

      {!grupos.length && <div className="pv-vidrio ap-panel pv-suave ap-vacio">{cargando ? 'Cargando…' : 'No hay nada guardado aquí'}</div>}
      <div className="ap-grupos">
        {grupos.map(g => {
          const debe = g.items.reduce((s, a) => s + Math.max(0, a.total - a.anticipado), 0)
          return (
            <section key={g.id} className="pv-vidrio" style={{ overflow: 'hidden' }}>
              <div className="ap-cab"><span className="ap-inicial">{iniciales(g.nombre)}</span>
                <div style={{ flex: 1, minWidth: 0 }}><h3>{g.nombre}</h3><div className="pv-suave" style={{ fontSize: 13.5, fontWeight: 600 }}>{pl(g.items.length, 'artículo')}</div></div>
                {debe > 0.5 ? <Link href={`/admin/anticipos?pestana=apartados&cliente=${g.id}`} className="pv-claro">Debe {fmt(debe)} · Abonar</Link> : <span className="pv-pildora ap-ok"><Check size={16} aria-hidden /> Todo pagado</span>}
              </div>
              {g.items.map(a => {
                const e = estado(a), dias = diasApartado(a)
                return (
                  <div key={a.id} className="ap-guardado">
                    <ProductoFoto imagenUrl={a.imagen_url} categoria={a.categoria} nombre={a.nombre_producto} size={72} onAmpliar={onFoto} />
                    <div className="ap-guardado-t">
                      <div className="ap-nombre">{a.nombre_producto}{a.cantidad > 1 && <b> ×{a.cantidad}</b>}</div>
                      <div className="ap-etqs">
                        <span className={`pv-pildora ${e === 'pagado' ? 'ap-ok' : ''}`}>{e === 'pagado' ? 'Pagado, listo para entregar' : `Debe ${fmt(a.total - a.anticipado)} de ${fmt(a.total)}`}</span>
                        <span className={`pv-pildora ${e === 'vencido' ? 'pv-alerta' : ''}`}><Clock size={14} aria-hidden /> {fechaCorta(a.creado_en)} · {pl(dias, 'día')}</span>
                      </div>
                    </div>
                    {e !== 'pagado' && <button type="button" className="pv-claro ap-soltar" onClick={() => setSoltar(a)}><Undo2 size={17} aria-hidden /> Regresar a tienda</button>}
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>

      {soltar && (
        <div className="pv-velo ap-velo" role="dialog" aria-modal="true" aria-label="Regresar a la tienda" onClick={() => setSoltar(null)}>
          <div className="pv-ventana ap-ventana" onClick={e => e.stopPropagation()}>
            <ProductoFoto imagenUrl={soltar.imagen_url} categoria={soltar.categoria} size={96} />
            <h2 className="ap-h2">¿Regresar a la tienda?</h2>
            <p style={{ fontSize: 15.5, fontWeight: 600 }}>{soltar.nombre_producto}, de {soltar.cliente_nombre}</p>
            {soltar.anticipado > 0
              ? <div className="pv-cambio sobra" style={{ textAlign: 'left', fontSize: 14.5, fontWeight: 600 }}>Ya dejó {fmt(soltar.anticipado)}. Ese dinero se queda como utilidad de la tienda.</div>
              : <p className="pv-suave" style={{ fontSize: 14.5 }}>No ha dejado dinero. El artículo vuelve a estar a la venta.</p>}
            <div className="ap-dos" style={{ width: '100%' }}><button type="button" className="pv-claro" onClick={() => setSoltar(null)}>No, dejarlo</button><button type="button" className="pv-btn" onClick={confirmar}>Sí, regresar</button></div>
          </div>
        </div>
      )}
    </div>
  )
}
