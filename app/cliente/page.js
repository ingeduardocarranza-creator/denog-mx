'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import TarjetaCliente from '../components/cliente/TarjetaCliente'
import LineaProducto from '../components/cliente/LineaProducto'
import FechaEntrega from '../components/cliente/FechaEntrega'
import AvisosSinLlegar from '../components/cliente/AvisosSinLlegar'
import PerritoRincon from '../components/cliente/PerritoRincon'
import BotonCarrito from '../components/mercadito/BotonCarrito'
import { emojiPara } from '../../lib/mercadito/categorias'
import { leerCarrito, guardarCarrito, agregarAlCarrito } from '../../lib/mercadito/carritoUtils'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
)

const money = (n) => `$${Math.round(n || 0).toLocaleString('es-MX')}`

const fk = { fontFamily: 'var(--font-baloo2)' } // encabezados
// Tarjeta de vidrio (mismo look que la portada)
const vidrio = { background: 'rgba(255,255,255,0.72)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 14px 36px rgba(120,80,50,0.12), inset 0 1px 0 #fff' }

export default function ClienteInicio() {
  const [cliente, setCliente] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [pedidos, setPedidos] = useState([])
  const [domicilios, setDomicilios] = useState([])
  const [sinLlegar, setSinLlegar] = useState([])
  const [pagos, setPagos] = useState([])
  const [pedidosMercadito, setPedidosMercadito] = useState([])
  const [productosDestacados, setProductosDestacados] = useState([])
  const [categoriasMercadito, setCategoriasMercadito] = useState([])
  const [agregados, setAgregados] = useState({})
  const [domiciliosActivos, setDomiciliosActivos] = useState([])
  const [abiertosDom, setAbiertosDom] = useState({})
  const router = useRouter()

  useEffect(() => {
    const datos = localStorage.getItem('cliente')
    if (!datos) { router.push('/'); return }
    const c = JSON.parse(datos)
    setCliente(c)

    fetch(`/api/cliente/pedidos?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => {
        if (d.ok) {
          setPedidos(d.pedidos)
          setDomicilios(d.domicilios || [])
          setSinLlegar(d.sin_llegar || [])
        }
        setCargando(false)
      })

    fetch(`/api/anticipos?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setPagos(d.anticipos || []) })

    fetch(`/api/cliente/mercadito?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setPedidosMercadito(d.pedidos || []) })

    fetch(`/api/domicilios/listar?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => {
        if (d.ok) setDomiciliosActivos((d.domicilios || []).filter(dom => ['pendiente','confirmado','en_camino'].includes(dom.estado)))
      })

    // Productos destacados del catálogo público del Mercadito (mismo criterio
    // que la tira de la portada) — no depende de que el cliente ya haya
    // comprado algo, así siempre hay algo que mostrar.
    supabase.from('productos_tienda').select('id, nombre, precio_venta, imagen_url, categoria, stock, variante, grupo_id')
      .eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0).order('id', { ascending: false }).limit(300)
      .then(({ data }) => {
        // Los productos con foto van primero; los que no tienen foto siguen activos pero al final.
        const todos = data || []
        // Los artículos con tallas/variantes se muestran una sola vez (la cabeza del grupo).
        const cabezas = new Set(todos.map(x => x.grupo_id).filter(Boolean))
        const lista = todos.filter(x => !x.grupo_id).map(x => ({ ...x, conVariantes: cabezas.has(x.id) || !!x.variante }))
        setProductosDestacados([...lista.filter(p => p.imagen_url), ...lista.filter(p => !p.imagen_url)].slice(0, 8))
        // Categorías con más productos primero (las 6 más grandes se ven a la vez).
        const cuenta = {}
        lista.forEach(p => { if (p.categoria) cuenta[p.categoria] = (cuenta[p.categoria] || 0) + 1 })
        setCategoriasMercadito(Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]).slice(0, 6))
      })
  }, [])

  // Botón "+" de los productos: lo mete al carrito sin salir de la pantalla.
  // Si el artículo tiene tallas/variantes, mejor se abre su página para elegir.
  const agregarRapido = (e, p) => {
    e.stopPropagation()
    if (p.conVariantes) { router.push(`/mercadito/producto/${p.id}`); return }
    guardarCarrito(agregarAlCarrito(leerCarrito(), p, 1))
    setAgregados(a => ({ ...a, [p.id]: true }))
    setTimeout(() => setAgregados(a => ({ ...a, [p.id]: false })), 1600)
  }

  // ---- Agrupar pedidos (Encargos) por entrega — misma lógica que ya existía ----
  const porEntrega = pedidos.reduce((acc, p) => {
    const fecha = p.entregas?.fecha_entrega || 'Sin entrega'
    if (!acc[fecha]) acc[fecha] = { items: [], estado: p.entregas?.estado || 'futura', entrega_id: p.entrega_id }
    acc[fecha].items.push(p)
    return acc
  }, {})

  const getAnticiposEntrega = (entrega_id) => pagos.filter(a => a.entrega_id === entrega_id && a.tipo?.toLowerCase() === 'anticipo')
  const getTotalPagado = (entrega_id) => pagos.filter(a => a.entrega_id === entrega_id).reduce((s, a) => s + (a.monto || 0), 0)
  const getDomicilioEntrega = (entrega_id) => {
    const d = domicilios.find(d => d.entrega_ids?.includes(entrega_id))
    if (!d) return null
    return d.entrega_ids?.[0] === entrega_id ? d : null
  }

  const entregasPendientes = Object.entries(porEntrega)
    .filter(([, { items }]) => !items.every(p => p.estado?.toLowerCase() === 'entregado'))
    .map(([fecha, info]) => ({ fecha, ...info }))
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))

  // Tarjetas de entrega: las que tienen mercancía por entregar + las que solo tienen
  // artículos pendientes/cancelados (para que el cliente siempre se entere).
  const tarjetas = (() => {
    const mapa = {}
    entregasPendientes.forEach(e => { mapa[e.entrega_id || e.fecha] = { ...e, pendientes: [], cancelados: [] } })
    sinLlegar.forEach(p => {
      const k = p.entrega_id || p.entregas?.fecha_entrega || 'sin'
      if (!mapa[k]) mapa[k] = { fecha: p.entregas?.fecha_entrega || 'Sin entrega', items: [], estado: p.entregas?.estado || 'futura', entrega_id: p.entrega_id, pendientes: [], cancelados: [] }
      ;(p.tipo === 'pendiente' ? mapa[k].pendientes : mapa[k].cancelados).push(p)
    })
    return Object.values(mapa).sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
  })()

  const getPorPagarEntrega = (entrega) => {
    const domicilio = getDomicilioEntrega(entrega.entrega_id)
    const costoEnvio = domicilio?.costo_envio || 0
    const subtotal = entrega.items.reduce((s, p) => s + (p.precio_venta || 0), 0) + costoEnvio
    return Math.max(0, subtotal - getTotalPagado(entrega.entrega_id))
  }

  const totalEncargoPendiente = entregasPendientes.reduce((s, e) => s + getPorPagarEntrega(e), 0)

  // ---- Mercadito: pedidos ya confirmados/listos para recoger, aún no cobrados ----
  const mercaditoDebido = pedidosMercadito.filter(p => ['aprobado', 'agregado'].includes(p.estado))
  const totalMercaditoPedido = (p) => (p.items || []).reduce((s, it) => s + (Number(it.precio_unitario) || 0) * (Number(it.cantidad) || 0), 0)
  const totalMercadito = mercaditoDebido.reduce((s, p) => s + totalMercaditoPedido(p), 0)

  const totalAPagar = totalEncargoPendiente + totalMercadito


  const formatearFecha = (fecha) => {
    if (!fecha) return ''
    const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
    const d = new Date(fecha + 'T12:00:00')
    return `${d.getDate()} de ${meses[d.getMonth()]}`
  }

  const salir = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    localStorage.removeItem('cliente')
    router.push('/')
  }

  if (cargando) return (
    <div style={{ minHeight: '100vh', background: 'radial-gradient(60% 50% at 8% 4%, rgba(63,95,154,0.14), transparent 70%), radial-gradient(55% 45% at 96% 100%, rgba(193,85,58,0.16), transparent 70%), linear-gradient(175deg,#fdfaf5 0,#fbf8f3 40%,#f5ecdf 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: 'rgba(42,33,24,0.45)', fontSize: 14 }}>Cargando...</div>
    </div>
  )

  return (
    <TarjetaCliente maxWidth={1100} plano>
      <PerritoRincon />
      <style>{`.cl-grid{display:grid;grid-template-columns:1fr;gap:16px 26px;margin-bottom:28px}@media(min-width:900px){.cl-grid{grid-template-columns:1.15fr 1fr;align-items:stretch}}.cl-ent{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:18px;margin-bottom:18px;align-items:stretch}.cl-ent>div{margin-bottom:0!important;display:flex;flex-direction:column}.cl-tile{transition:transform .22s ease,box-shadow .22s ease}.cl-tile:hover{transform:translateY(-4px)}.cl-prod{display:grid;grid-template-columns:repeat(2,1fr);gap:16px;margin-bottom:18px}@media(min-width:700px){.cl-prod{grid-template-columns:repeat(4,1fr)}}.cl-card{transition:transform .25s ease,box-shadow .25s ease}.cl-card:hover{transform:translateY(-6px);box-shadow:0 30px 56px rgba(120,80,50,.22)!important}`}</style>
      <div style={{ paddingBottom: 40 }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 16px', borderRadius: 999, background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 18px 44px rgba(120,80,50,0.14), inset 0 1px 0 #fff', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/assets/wordmark-v2.png" alt="Denog" width={52} height={47} style={{ width: 48, height: 'auto', filter: 'drop-shadow(0 4px 10px rgba(63,95,154,.28))' }} />
            <div>
              <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 18, lineHeight: 1.1, ...fk }}>USA Compras</div>
              <div style={{ color: '#c1553a', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.1em', marginTop: 2 }}>MY HAPPY SHOPPING</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BotonCarrito />
            <button onClick={salir} style={{ background: 'rgba(255,255,255,0.85)', border: '1px solid #fff', boxShadow: '0 4px 12px rgba(120,80,50,0.1)', color: '#2a2118', fontSize: 13, fontWeight: 700, borderRadius: 12, padding: '9px 16px', cursor: 'pointer', fontFamily: 'inherit' }}>
              Salir
            </button>
          </div>
        </div>

        {/* Saludo */}
        <div style={{ color: 'rgba(42,33,24,0.7)', fontSize: 15, marginBottom: 2 }}>Hola 👋</div>
        <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 32, marginBottom: 12, lineHeight: 1.1, ...fk }}>{cliente?.nombre}</div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(193,85,58,0.1)', border: '1.5px solid rgba(193,85,58,0.4)', color: '#a3432b', borderRadius: 999, padding: '6px 14px', fontSize: 13, fontWeight: 700, marginBottom: 20 }}>
          ● Happy Shopper
        </div>

        <div className="cl-grid"><div style={{ display: 'flex' }}>
        {/* Total a pagar */}
        <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg,#c1553a 0%,#a3432b 100%)', borderRadius: 24, padding: 24, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', boxShadow: '0 18px 40px rgba(193,85,58,.32)' }}>
          <div style={{ position: 'absolute', right: -40, top: -40, width: 150, height: 150, borderRadius: '50%', background: 'rgba(255,255,255,0.1)' }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: 600 }}>💳 Total a pagar</div>
              <div style={{ color: '#fff', fontSize: 34, fontWeight: 800, marginTop: 4, lineHeight: 1.1, ...fk }}>{money(totalAPagar)}</div>
              <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: 600, marginTop: 6 }}>
                {tarjetas.length === 0 ? 'No tienes entregas pendientes' : `${tarjetas.length} ${tarjetas.length === 1 ? 'entrega' : 'entregas'} · detalle abajo`}
              </div>
            </div>
            <button onClick={() => router.push('/cliente/detalle')} style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: 'none', borderRadius: 12, padding: '12px 16px', whiteSpace: 'nowrap', cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 6px 16px rgba(0,0,0,.14)' }}>
              <div style={{ color: '#a3432b', fontSize: 14, fontWeight: 700 }}>Ver mi cuenta</div>
              <div style={{ color: '#a3432b', fontSize: 16 }}>→</div>
            </button>
          </div>
        </div>

        </div><div>
        {/* Qué quieres hacer */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr auto', gap: 12, height: '100%' }}>
          <button className="cl-tile" onClick={() => router.push('/cliente/domicilio')} style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 14, background: 'linear-gradient(135deg,#c1553a,#a3432b)', border: 'none', borderRadius: 20, padding: '18px 20px', minHeight: 84, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', boxShadow: '0 12px 28px rgba(193,85,58,.34)' }}>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M5 17H3V6a1 1 0 0 1 1-1h9v12m-4 0h6m4 0h2v-6h-8m0-5h5l3 5"/></svg>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: '#fff', fontSize: 18, fontWeight: 800, ...fk }}>Pedir domicilio</div>
              <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12.5, marginTop: 2 }}>Lunes a sábado · desde $50</div>
            </div>
            <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#fff', color: '#a3432b', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', fontSize: 18, fontWeight: 800 }}>→</div>
          </button>
          <button className="cl-tile" onClick={() => router.push('/cliente/historial')} style={{ ...vidrio, boxShadow: '0 10px 24px rgba(120,80,50,0.12), inset 0 1px 0 #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 999, padding: '12px 16px', cursor: 'pointer', fontFamily: 'inherit' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a3432b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4l2 1.5L9 4l2 1.5L13 4l2 1.5L17 4l2 1.5V21l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L7 21z"/><path d="M9 9h6M9 13h6"/></svg>
            <span style={{ color: '#2a2118', fontSize: 14.5, fontWeight: 700 }}>Historial</span>
          </button>
          <a className="cl-tile" href="https://wa.me/526625486432" target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: '#e6f6ec', border: '1.5px solid #b9e2c9', borderRadius: 999, padding: '12px 16px', textDecoration: 'none', boxShadow: '0 10px 24px rgba(37,211,102,.16)' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1f7a45" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21l1.7-4.8A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 10c0 3 2 5 5 5l1.2-1.2-2-1-.8.7c-.8-.4-1.4-1-1.8-1.8l.7-.8-1-2z"/></svg>
            <span style={{ color: '#14532d', fontSize: 14.5, fontWeight: 700 }}>WhatsApp</span>
          </a>
        </div>

        </div></div>
        {/* Tus entregas, una tarjeta por cada una */}
        {tarjetas.length > 0 && (
          <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 17, marginBottom: 12, ...fk }}>📦 Tus entregas</div>
        )}
        <div className="cl-ent">
        {tarjetas.map((t) => {
          const enTienda = t.estado === 'en_tienda'
          const conFoto = t.items.filter(p => p.imagen_url_firmada || p.imagen_url)
          const porPagar = t.items.length > 0 ? getPorPagarEntrega(t) : 0
                    return (
            <div key={t.entrega_id || t.fecha} role="link" tabIndex={0} className="cl-card" onClick={() => router.push(`/cliente/detalle#entrega-${t.entrega_id || t.fecha}`)} onKeyDown={(e) => { if (e.key === 'Enter') router.push(`/cliente/detalle#entrega-${t.entrega_id || t.fecha}`) }} style={{ ...vidrio, borderRadius: 22, padding: 16, marginBottom: 16, cursor: 'pointer' }}>
              <div style={{ paddingBottom: 12, borderBottom: '1.5px dashed rgba(42,33,24,0.12)' }}>
                <FechaEntrega fecha={t.fecha} derecha={t.items.length > 0 ? (
                  <div style={{ flex: 'none', background: enTienda ? 'rgba(46,125,79,0.12)' : 'rgba(224,150,40,0.16)', color: enTienda ? '#2e7d4f' : '#8a5a00', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 800 }}>
                    {enTienda ? '✅ Ya en tienda' : '🕐 En proceso'}
                  </div>
                ) : null} />
              </div>
              {t.items.length > 0 && (
                <>
                  <div style={{ color: 'rgba(42,33,24,0.6)', fontSize: 13, marginTop: 4 }}>
                    {enTienda ? 'Pasa por ella a la tienda o pídela a domicilio.' : 'Aún no llega a la tienda. Te avisaremos.'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', minHeight: 56 }}>
                      {conFoto.slice(0, 4).map((p, i) => (
                        <img key={p.id} src={p.imagen_url_firmada || p.imagen_url} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 14, border: '3px solid #fff', boxShadow: '0 8px 18px rgba(120,80,50,0.22)', marginLeft: i === 0 ? 0 : -14, transform: `rotate(${i % 2 ? 4 : -4}deg)`, background: '#fff' }} />
                      ))}
                      {conFoto.length === 0 && <div style={{ width: 56, height: 56, borderRadius: 14, background: 'rgba(193,85,58,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>📦</div>}
                      <div style={{ marginLeft: 12, color: 'rgba(42,33,24,0.65)', fontSize: 13, fontWeight: 600 }}>{t.items.length} {t.items.length === 1 ? 'artículo' : 'artículos'}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ color: 'rgba(42,33,24,0.55)', fontSize: 12 }}>Por pagar</div>
                      <div style={{ color: '#c1553a', fontSize: 20, fontWeight: 800, ...fk }}>{money(porPagar)}</div>
                    </div>
                  </div>
                </>
              )}

              {(t.pendientes.length > 0 || t.cancelados.length > 0) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                  {t.pendientes.length > 0 && <div style={{ background: 'rgba(224,150,40,0.16)', color: '#8a5a00', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 800 }}>⏳ {t.pendientes.length} aún {t.pendientes.length === 1 ? 'no llega' : 'no llegan'}</div>}
                  {t.cancelados.length > 0 && <div style={{ background: 'rgba(200,60,50,0.12)', color: '#b3372d', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 800 }}>❌ {t.cancelados.length} {t.cancelados.length === 1 ? 'cancelado' : 'cancelados'}</div>}
                </div>
              )}
              {t.items.length > 0 && t.pendientes.length === 0 && t.cancelados.length === 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: 'inline-block', background: 'rgba(46,125,79,0.12)', color: '#2e7d4f', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 800 }}>✔ Todo llegó</div>
                </div>
              )}
              <div style={{ marginTop: 'auto', paddingTop: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'rgba(193,85,58,0.10)', color: '#a3432b', borderRadius: 14, padding: '12px 14px', fontSize: 14, fontWeight: 800 }}>Ver el detalle en Mi cuenta <span aria-hidden="true">→</span></div>
              </div>
            </div>
          )
        })}
        </div>

        {/* Status domicilios activos */}
        <div className="cl-ent">
        {domiciliosActivos.map(dom => {
          const statusInfo = {
            pendiente:  { label: '⏳ Pendiente de confirmar', color: '#a3432b', bg: 'rgba(193,85,58,0.08)' },
            confirmado: { label: '✓ Confirmado',              color: '#2e7d4f', bg: 'rgba(46,125,79,0.08)' },
            en_camino:  { label: '🚚 En camino',              color: '#1a6fa0', bg: 'rgba(37,130,198,0.08)' },
          }[dom.estado] || { label: dom.estado, color: '#2a2118', bg: 'rgba(0,0,0,0.05)' }

          const meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
          const fmtFecha = (f) => { const d = new Date(f+'T12:00:00'); return `${d.getDate()} ${meses[d.getMonth()]}` }

          // Agrupar productos por entrega
          const gruposEntrega = Object.values(
            (dom.productos_detalle || []).reduce((acc, p) => {
              const key = p.entrega_id
              if (!acc[key]) acc[key] = { entrega_id: key, fecha: p.entregas?.fecha_entrega, items: [], total: 0 }
              acc[key].items.push(p)
              acc[key].total += p.precio_venta || 0
              return acc
            }, {})
          ).sort((a, b) => new Date(a.fecha) - new Date(b.fecha))

          const totalMerc = (dom.mercadito_detalle || []).reduce((s, mp) =>
            s + (mp.items || []).reduce((ss, it) => ss + (Number(it.precio_unitario)||0)*(Number(it.cantidad)||0), 0), 0)
          const totalProd = gruposEntrega.reduce((s, g) => s + g.total, 0)
          const totalAnticipo = (dom.anticipos_detalle || []).reduce((s, a) => s + (a.monto || 0), 0)
          const costoEnvio = dom.costo_envio || 0
          const subtotal = totalProd + totalMerc
          const total = subtotal + costoEnvio
          const porPagar = Math.max(0, total - totalAnticipo)

          const fechaStr = dom.fecha_preferida ? fmtFecha(dom.fecha_preferida) : null
          const toggleKey = (k) => setAbiertosDom(prev => ({ ...prev, [`${dom.id}_${k}`]: !prev[`${dom.id}_${k}`] }))
          const isOpen = (k) => !!abiertosDom[`${dom.id}_${k}`]

          return (
            <div key={dom.id} style={{ ...vidrio, borderRadius: 22, padding: 18, marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#2a2118' }}>🚚 Tu domicilio</div>
                <div style={{ background: statusInfo.bg, borderRadius: 999, padding: '4px 10px', fontSize: 11, fontWeight: 700, color: statusInfo.color }}>{statusInfo.label}</div>
              </div>

              {fechaStr && (
                <div style={{ fontSize: 13, color: 'rgba(42,33,24,0.6)', fontWeight: 600, marginBottom: 10 }}>
                  {fechaStr}{dom.horario ? ` · ${dom.horario}` : ''}
                </div>
              )}

              {/* Estados de cuenta colapsables por entrega */}
              {gruposEntrega.map((g) => (
                <div key={g.entrega_id} style={{ marginBottom: 4 }}>
                  <button onClick={() => toggleKey(`e_${g.entrega_id}`)} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.03)', border: 'none', borderRadius: 10, padding: '9px 12px', cursor: 'pointer', fontFamily: 'inherit' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 12 }}>📦</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#2a2118' }}>Estado de cuenta{g.fecha ? ` · ${fmtFecha(g.fecha)}` : ''}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#2a2118' }}>{money(g.total)}</span>
                      <span style={{ fontSize: 11, color: 'rgba(42,33,24,0.4)', transform: isOpen(`e_${g.entrega_id}`) ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
                    </div>
                  </button>
                  {isOpen(`e_${g.entrega_id}`) && (
                    <div style={{ padding: '8px 12px 4px' }}>
                      {g.items.map((p, i) => (
                        <div key={i} style={{ marginBottom: 8 }}>
                          <LineaProducto foto={p.imagen_url_firmada || p.imagen_url} descripcion={p.descripcion} cantidad={p.cantidad} precio={p.precio_venta} fragil={p.apartado_fragil} tamFoto={40} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {/* Mercadito colapsable */}
              {(dom.mercadito_detalle || []).length > 0 && (
                <div style={{ marginBottom: 4 }}>
                  <button onClick={() => toggleKey('merc')} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.03)', border: 'none', borderRadius: 10, padding: '9px 12px', cursor: 'pointer', fontFamily: 'inherit' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 12 }}>🛍️</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#2a2118' }}>Mercadito</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#2a2118' }}>{money(totalMerc)}</span>
                      <span style={{ fontSize: 11, color: 'rgba(42,33,24,0.4)', transform: isOpen('merc') ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
                    </div>
                  </button>
                  {isOpen('merc') && (
                    <div style={{ padding: '8px 12px 4px' }}>
                      {(dom.mercadito_detalle || []).map((mp, i) =>
                        (mp.items || []).map((it, j) => (
                          <div key={`${i}-${j}`} style={{ marginBottom: 8 }}>
                            <LineaProducto foto={it.imagen_url} descripcion={it.nombre} cantidad={it.cantidad} precio={(it.precio_unitario||0)*(it.cantidad||0)} fragil={it.apartado_fragil} tamFoto={40} />
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              <div style={{ borderTop: '1.5px solid rgba(0,0,0,0.06)', marginTop: 10, paddingTop: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <div style={{ fontSize: 13, color: 'rgba(42,33,24,0.6)' }}>Subtotal</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#2a2118' }}>{money(subtotal)}</div>
                </div>
                {costoEnvio > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ fontSize: 13, color: 'rgba(42,33,24,0.6)' }}>Costo de envío</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#2a2118' }}>{money(costoEnvio)}</div>
                  </div>
                )}
                {totalAnticipo > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ fontSize: 13, color: 'rgba(42,33,24,0.6)' }}>Anticipo pagado</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#2e7d4f' }}>− {money(totalAnticipo)}</div>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#2a2118' }}>Total</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#c1553a' }}>{money(porPagar)}</div>
                </div>
              </div>
              {dom.estado === 'pendiente' && (
                <div style={{ marginTop: 12, background: 'rgba(193,85,58,0.05)', borderRadius: 10, padding: '9px 12px', fontSize: 12, color: 'rgba(42,33,24,0.6)', lineHeight: 1.5 }}>
                  📝 Te confirmaremos la disponibilidad{(dom.mercadito_detalle||[]).length > 0 ? ' del Mercadito' : ''} y el costo de envío por WhatsApp.
                </div>
              )}
            </div>
          )
        })}
        </div>

        {/* Tu Mercadito */}
        {productosDestacados.length > 0 && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 17, ...fk }}>🛍️ Tu Mercadito</div>
              <button onClick={() => router.push('/mercadito')} style={{ background: 'none', border: 'none', color: '#a3432b', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>Ver todo →</button>
            </div>
            <div style={{ color: 'rgba(42,33,24,0.6)', fontSize: 12.5, marginTop: -6, marginBottom: 12 }}>Productos listos para agregar a tu próxima entrega o de entrega inmediata</div>
            {categoriasMercadito.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {categoriasMercadito.map(c => (
                  <button key={c} onClick={() => router.push(`/mercadito?categoria=${encodeURIComponent(c)}`)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.8)', color: '#2a2118', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 4px 12px rgba(120,80,50,0.08)', whiteSpace: 'nowrap' }}>
                    <span>{emojiPara(c)}</span>{c}
                  </button>
                ))}
                <button onClick={() => router.push('/mercadito')} style={{ padding: '9px 14px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, background: 'rgba(193,85,58,0.12)', color: '#a3432b', border: 'none', whiteSpace: 'nowrap' }}>Ver todas →</button>
              </div>
            )}
            <div className="cl-prod">
              {productosDestacados.map((p, k) => (
                <button key={p.id} onClick={() => router.push(`/mercadito/producto/${p.id}`)} className="cl-card" style={{ ...vidrio, boxShadow: '0 16px 36px rgba(120,80,50,0.15), inset 0 1px 0 #fff', position: 'relative', borderRadius: 22, padding: 10, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
                  {p.imagen_url && k < 2 && (
                    <span style={{ position: 'absolute', top: 16, left: 16, zIndex: 1, background: '#c1553a', color: '#fff', fontSize: 9.5, fontWeight: 800, letterSpacing: '0.06em', padding: '3px 8px', borderRadius: 999 }}>NUEVO</span>
                  )}
                  <div style={{ width: '100%', aspectRatio: '1/1', borderRadius: 13, background: p.imagen_url ? `center/cover no-repeat url(${p.imagen_url})` : 'rgba(193,85,58,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>
                    {!p.imagen_url && '🛍️'}
                  </div>
                  <div style={{ color: '#2a2118', fontSize: 12.5, fontWeight: 600, marginTop: 9, lineHeight: 1.3, height: 32, overflow: 'hidden' }}>{p.nombre}</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                    <span style={{ color: '#c1553a', fontSize: 15, fontWeight: 800, ...fk }}>{money(p.precio_venta)}</span>
                    <span role="button" aria-label={agregados[p.id] ? 'Agregado' : 'Agregar al carrito'} onClick={(e) => agregarRapido(e, p)} style={{ minWidth: 32, height: 32, padding: agregados[p.id] ? '0 10px' : 0, borderRadius: 10, background: agregados[p.id] ? '#2e7d4f' : '#c1553a', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: agregados[p.id] ? 12 : 20, fontWeight: 800, transition: 'background .2s' }}>{agregados[p.id] ? '✔ Agregado' : '+'}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
        <button onClick={() => router.push('/mercadito')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', background: '#c1553a', border: 'none', borderRadius: 14, padding: 15, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 8px 24px rgba(193,85,58,.3)' }}>
          <div style={{ color: '#fff', fontSize: 15, fontWeight: 700 }}>Ver todo el Mercadito</div>
          <div style={{ color: '#fff', fontSize: 16 }}>→</div>
        </button>
      </div>
    </TarjetaCliente>
  )
}
