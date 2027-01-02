'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import TarjetaCliente from '../../components/cliente/TarjetaCliente'
import LineaProducto from '../../components/cliente/LineaProducto'
import FechaEntrega from '../../components/cliente/FechaEntrega'
import AvisosSinLlegar from '../../components/cliente/AvisosSinLlegar'
import PedidosPorConfirmar from '../../components/cliente/PedidosPorConfirmar'
import { sumaArticulos, pagadoDeEntrega, faltaDeEntrega, saldoMercadito, saldoApartados, CONFIRMADOS, POR_CONFIRMAR } from '../../../lib/cliente/cuenta'
import BotonCarrito from '../../components/mercadito/BotonCarrito'

const money = (n) => `$${Math.round(n || 0).toLocaleString('es-MX')}`
const fk = { fontFamily: 'var(--font-baloo2)' }
const cristal = { background: 'rgba(255,255,255,0.62)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 18px 44px rgba(120,80,50,0.13), inset 0 1px 0 #fff' }

const badgeFragil = (
  <div style={{ background: 'rgba(250,204,21,0.18)', color: '#8a6d00', fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '3px 9px', whiteSpace: 'nowrap' }}>
    ⚠️ Frágil
  </div>
)

export default function DetalleCuenta() {
  const [cargando, setCargando] = useState(true)
  const [pedidos, setPedidos] = useState([])
  const [apartados, setApartados] = useState([])
  const [sinLlegar, setSinLlegar] = useState([])
  const [pagos, setPagos] = useState([])
  const [pedidosMercadito, setPedidosMercadito] = useState([])
  const [fotoModal, setFotoModal] = useState(null)
  const router = useRouter()

  useEffect(() => {
    if (cargando) return
    const h = window.location.hash
    if (!h) return
    const t = setTimeout(() => { const el = document.getElementById(decodeURIComponent(h.slice(1))); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, 250)
    return () => clearTimeout(t)
  }, [cargando])

  useEffect(() => {
    const datos = localStorage.getItem('cliente')
    if (!datos) { router.push('/'); return }
    const c = JSON.parse(datos)

    fetch(`/api/cliente/pedidos?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => {
        if (d.ok) { setPedidos(d.pedidos); setSinLlegar(d.sin_llegar || []); setPagos(d.pagos || []); setApartados(d.apartados || []) }
        setCargando(false)
      })

    fetch(`/api/cliente/mercadito?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setPedidosMercadito(d.pedidos || []) })
  }, [])

  const porEntrega = pedidos.reduce((acc, p) => {
    const fecha = p.entregas?.fecha_entrega || 'Sin entrega'
    if (!acc[fecha]) acc[fecha] = { items: [], estado: p.entregas?.estado || 'futura', entrega_id: p.entrega_id }
    acc[fecha].items.push(p)
    return acc
  }, {})

  const entregasPendientes = Object.entries(porEntrega)
    .filter(([, { items }]) => !items.every(p => p.estado?.toLowerCase() === 'entregado'))
    .map(([fecha, info]) => ({ fecha, ...info }))
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))

  // Entregas con mercancía + entregas que solo tienen artículos pendientes/cancelados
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

  const formatearFecha = (fecha) => {
    if (!fecha) return ''
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
    const d = new Date(fecha + 'T12:00:00')
    return `${d.getDate()} ${meses[d.getMonth()]}`
  }

  const estadoPill = (entrega) => {
    if (entrega.estado === 'en_tienda') return { label: 'En tienda', bg: 'rgba(46,125,79,0.12)', color: '#2e7d4f' }
    return { label: 'En camino', bg: 'rgba(193,85,58,0.1)', color: '#a3432b' }
  }

  const mercaditoDebido = pedidosMercadito.filter(p => CONFIRMADOS.includes(p.estado))
  const porConfirmar = pedidosMercadito.filter(p => POR_CONFIRMAR.includes(p.estado))
  const itemsMercadito = mercaditoDebido.flatMap(p => p.items || [])
  const pagadoMercadito = mercaditoDebido.reduce((s, p) => s + (p.pagado || 0), 0)
  const totalMercadito = mercaditoDebido.reduce((s, p) => s + saldoMercadito(p), 0)
  const totalApartados = saldoApartados(apartados)

  let totalEncargoPendiente = 0

  if (cargando) return (
    <TarjetaCliente maxWidth={760} plano>
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(42,33,24,0.4)', fontSize: 14 }}>Cargando...</div>
      </div>
    </TarjetaCliente>
  )

  return (
    <TarjetaCliente maxWidth={760} plano>
      <div style={{ paddingBottom: 40 }}>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 18px 44px rgba(120,80,50,0.14), inset 0 1px 0 #fff', marginBottom: 22 }}>
          <div onClick={() => router.push('/cliente')} style={{ flex: 'none', width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.8)', border: '1px solid #fff', boxShadow: '0 4px 12px rgba(120,80,50,0.1)', color: '#2a2118', fontSize: 20 }}>←</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src="/assets/wordmark-v2.png" alt="Denog" width={44} height={40} style={{ width: 44, height: 'auto', filter: 'drop-shadow(0 4px 10px rgba(63,95,154,.28))' }} />
            <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 19, ...fk }}>Mi cuenta</div>
          </div>
          <BotonCarrito />
        </div>

        {tarjetas.length === 0 && itemsMercadito.length === 0 && porConfirmar.length === 0 && apartados.length === 0 && (
          <div style={{ ...cristal, borderRadius: 24, padding: 40, textAlign: 'center', color: 'rgba(42,33,24,0.5)', fontSize: 14 }}>
            No tienes saldos pendientes. 🎉
          </div>
        )}

        <PedidosPorConfirmar pedidos={porConfirmar} />

        {tarjetas.length > 0 && <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 17, marginBottom: 12, fontFamily: 'var(--font-baloo2)' }}>📦 Tus pedidos de EE. UU.</div>}
        {tarjetas.map((entrega) => {
          const subtotal = sumaArticulos(entrega.items)
          const pagado = pagadoDeEntrega(pagos, entrega.entrega_id)
          const saldoPendiente = faltaDeEntrega(entrega.items, pagos, entrega.entrega_id)
          totalEncargoPendiente += saldoPendiente
          const pill = estadoPill(entrega)
          const hayFragil = entrega.items.some(p => p.apartado_fragil)

          return (
            <div key={entrega.fecha} id={`entrega-${entrega.entrega_id || entrega.fecha}`} style={{ scrollMarginTop: 90 }}>
              <div style={{ ...cristal, borderRadius: 16, padding: '16px 18px', marginBottom: 16 }}>
                <div style={{ marginBottom: 16, paddingBottom: 14, borderBottom: '1.5px dashed rgba(42,33,24,0.12)' }}>
                  <FechaEntrega fecha={entrega.fecha} derecha={entrega.items.length > 0 ? <div style={{ flex: 'none', background: pill.bg, color: pill.color, fontSize: 12.5, fontWeight: 800, borderRadius: 999, padding: '6px 12px' }}>{pill.label}</div> : null} />
                </div>
                {entrega.items.length > 0 && (<>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                  {entrega.items.map(p => (
                    <LineaProducto key={p.id} foto={p.imagen_url_firmada || p.imagen_url} descripcion={p.descripcion} cantidad={p.cantidad} precio={p.precio_venta} fragil={p.apartado_fragil}
                      onFoto={() => setFotoModal({ url: p.imagen_url_firmada || p.imagen_url, descripcion: p.descripcion })} tamFoto={56} />
                  ))}
                </div>
                <div style={{ borderTop: '1.5px solid rgba(0,0,0,0.08)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 6, marginBottom: hayFragil ? 10 : 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 13.5 }}>Total del pedido</div>
                    <div style={{ color: '#2a2118', fontSize: 14.5, fontWeight: 700 }}>{money(subtotal)}</div>
                  </div>
                  {pagado > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 13.5 }}>Ya pagaste</div>
                      <div style={{ color: '#2e7d4f', fontSize: 14.5, fontWeight: 700 }}>{money(pagado)}</div>
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ color: '#2a2118', fontSize: 15, fontWeight: 700 }}>Saldo pendiente</div>
                    <div style={{ color: '#c1553a', fontSize: 18, fontWeight: 800 }}>{money(saldoPendiente)}</div>
                  </div>
                </div>
                {hayFragil && (
                  <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 11.5, lineHeight: 1.5 }}>⚠️ Los artículos frágiles se entregan por separado, en su propio empaque.</div>
                )}
                </>)}
                <AvisosSinLlegar pendientes={entrega.pendientes} cancelados={entrega.cancelados} tamFoto={48} />
              </div>
            </div>
          )
        })}

        {itemsMercadito.length > 0 && (
          <>
            <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 16, marginBottom: 12 }}>🛍️ Tu Mercadito</div>
            <div style={{ ...cristal, borderRadius: 16, padding: '16px 18px', marginBottom: 16 }}>
              <div style={{ color: 'rgba(42,33,24,0.6)', fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Comprado directo del catálogo · disponible para recoger en tienda</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                {itemsMercadito.map((it, i) => (
                  <LineaProducto key={i} foto={it.imagen_url} descripcion={it.nombre} cantidad={it.cantidad} precio={(it.precio_unitario || 0) * (it.cantidad || 1)} fragil={it.apartado_fragil} tamFoto={44} />
                ))}
              </div>
              <div style={{ borderTop: '1.5px solid rgba(0,0,0,0.08)', paddingTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: itemsMercadito.some(it => it.apartado_fragil) ? 10 : 0 }}>
                <div style={{ color: '#2a2118', fontSize: 15, fontWeight: 700 }}>{pagadoMercadito > 0 ? `Falta por pagar (ya diste ${money(pagadoMercadito)})` : 'Total Mercadito'}</div>
                <div style={{ color: '#2a2118', fontSize: 18, fontWeight: 800 }}>{money(totalMercadito)}</div>
              </div>
              {itemsMercadito.some(it => it.apartado_fragil) && (
                <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 11.5, lineHeight: 1.5 }}>⚠️ Los artículos frágiles se entregan por separado, en su propio empaque.</div>
              )}
            </div>
          </>
        )}

        {apartados.length > 0 && (
          <>
            <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 16, marginBottom: 12 }}>🏷️ Tus apartados en la tienda</div>
            <div style={{ ...cristal, borderRadius: 16, padding: '16px 18px', marginBottom: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                {apartados.map(a => <LineaProducto key={a.id} foto={a.imagen_url} descripcion={a.nombre} cantidad={a.cantidad} precio={a.total} tamFoto={44} />)}
              </div>
              <div style={{ borderTop: '1.5px solid rgba(0,0,0,0.08)', paddingTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ color: '#2a2118', fontSize: 15, fontWeight: 700 }}>Falta por pagar</div>
                <div style={{ color: '#2a2118', fontSize: 18, fontWeight: 800 }}>{money(totalApartados)}</div>
              </div>
            </div>
          </>
        )}

        {(entregasPendientes.length > 0 || itemsMercadito.length > 0 || apartados.length > 0) && (
          <div style={{ background: 'linear-gradient(135deg,#c1553a,#a3432b)', borderRadius: 24, padding: '20px 22px', boxShadow: '0 18px 40px rgba(193,85,58,0.35)' }}>
            <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Resumen — todo lo que debes hoy</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>Saldo pendiente del encargo</div>
              <div style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>{money(totalEncargoPendiente)}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>+ Tu Mercadito</div>
              <div style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>{money(totalMercadito)}</div>
            </div>
            {apartados.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>+ Tus apartados</div>
                <div style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>{money(totalApartados)}</div>
              </div>
            )}
            <div style={{ borderTop: '1.5px solid rgba(255,255,255,0.2)', paddingTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>Total a pagar</div>
              <div style={{ color: '#fff', fontSize: 24, fontWeight: 800 }}>{money(totalEncargoPendiente + totalMercadito + totalApartados)}</div>
            </div>
            <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 10, lineHeight: 1.5 }}>El encargo se cobra cuando llegue tu entrega; el Mercadito ya está listo para recoger en tienda.</div>
          </div>
        )}
      </div>

      {fotoModal && (
        <div onClick={() => setFotoModal(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.92)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'zoom-out' }}>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', marginBottom: 14, textAlign: 'center', maxWidth: 320 }}>{fotoModal.descripcion}</div>
          <img src={fotoModal.url} alt={fotoModal.descripcion}
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 16, boxShadow: '0 20px 60px rgba(0,0,0,0.7)' }} />
          <button onClick={() => setFotoModal(null)}
            style={{ marginTop: 24, background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)', borderRadius: 12, padding: '12px 32px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
            Cerrar
          </button>
        </div>
      )}
    </TarjetaCliente>
  )
}
