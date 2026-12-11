'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import TarjetaCliente from '../../components/cliente/TarjetaCliente'
import BotonCarrito from '../../components/mercadito/BotonCarrito'

const money = (n) => `$${Math.round(n || 0).toLocaleString('es-MX')}`
const fk = { fontFamily: 'var(--font-baloo2)' }
const cristal = { background: 'rgba(255,255,255,0.62)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 18px 44px rgba(120,80,50,0.13), inset 0 1px 0 #fff' }

const badgeFragil = (
  <div style={{ background: 'rgba(250,204,21,0.18)', color: '#8a6d00', fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '3px 9px', whiteSpace: 'nowrap', flexShrink: 0 }}>
    ⚠️ Frágil
  </div>
)

export default function HistorialCompras() {
  const [cargando, setCargando] = useState(true)
  const [pedidos, setPedidos] = useState([])
  const [pagos, setPagos] = useState([])
  const [pedidosMercadito, setPedidosMercadito] = useState([])
  const [abierto, setAbierto] = useState(null)
  const router = useRouter()

  useEffect(() => {
    const datos = localStorage.getItem('cliente')
    if (!datos) { router.push('/'); return }
    const c = JSON.parse(datos)

    fetch(`/api/cliente/pedidos?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setPedidos(d.pedidos); setCargando(false) })

    fetch(`/api/anticipos?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setPagos(d.anticipos || []) })

    fetch(`/api/cliente/mercadito?cliente_id=${c.id}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setPedidosMercadito(d.pedidos || []) })
  }, [])

  const formatearFecha = (fecha) => {
    if (!fecha) return ''
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
    const d = new Date(fecha + 'T12:00:00')
    return `${d.getDate()} ${meses[d.getMonth()]}`
  }

  const getTotalPagado = (entrega_id) => pagos.filter(a => a.entrega_id === entrega_id).reduce((s, a) => s + (a.monto || 0), 0)

  const porEntrega = pedidos.reduce((acc, p) => {
    const fecha = p.entregas?.fecha_entrega || 'Sin entrega'
    if (!acc[fecha]) acc[fecha] = { fecha, items: [], entrega_id: p.entrega_id }
    acc[fecha].items.push(p)
    return acc
  }, {})

  const entregasEntregadas = Object.values(porEntrega)
    .filter(e => e.items.every(p => p.estado?.toLowerCase() === 'entregado'))
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    .map(e => {
      const lugares = [...new Set(e.items.map(p => p.lugar_compra).filter(Boolean))]
      const total = e.items.reduce((s, p) => s + (p.precio_venta || 0), 0)
      return {
        key: 'encargo-' + e.fecha,
        tipo: 'encargo',
        nombre: lugares[0] ? `Pedido de ${lugares[0]}` : 'Tu pedido',
        fecha: e.fecha,
        total,
        pagado: getTotalPagado(e.entrega_id),
        items: e.items.map(p => ({ nombre: p.descripcion, cantidad: p.cantidad, precio: p.precio_venta, fragil: p.apartado_fragil, foto: p.imagen_url_firmada || null })),
      }
    })

  const mercaditoEntregado = pedidosMercadito
    .filter(p => p.estado === 'entregado')
    .sort((a, b) => new Date(b.actualizado_en || b.creado_en) - new Date(a.actualizado_en || a.creado_en))
    .map(p => {
      const primerItem = p.items?.[0]?.nombre || 'Producto'
      const extra = (p.items?.length || 0) - 1
      const total = (p.items || []).reduce((s, it) => s + (Number(it.precio_unitario) || 0) * (Number(it.cantidad) || 0), 0)
      return {
        key: 'mercadito-' + p.id,
        tipo: 'mercadito',
        nombre: `Mercadito · ${primerItem}${extra > 0 ? ` +${extra} más` : ''}`,
        folio: p.folio,
        fecha: (p.actualizado_en || p.creado_en || '').slice(0, 10),
        total,
        items: (p.items || []).map(it => ({ nombre: it.nombre, cantidad: it.cantidad, precio: it.precio_unitario, fragil: it.apartado_fragil, foto: it.imagen_url || null })),
      }
    })

  const historial = [...entregasEntregadas, ...mercaditoEntregado].sort((a, b) => new Date(b.fecha) - new Date(a.fecha))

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
            <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 19, ...fk }}>Historial</div>
          </div>
          <BotonCarrito />
        </div>

        {historial.length === 0 ? (
          <div style={{ ...cristal, borderRadius: 24, padding: 40, textAlign: 'center', color: 'rgba(42,33,24,0.4)', fontSize: 13 }}>
            Todavía no tienes compras completadas.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {historial.map(h => {
              const expandido = abierto === h.key
              return (
                <div key={h.key} style={{ ...cristal, borderRadius: 14, overflow: 'hidden' }}>
                  <button
                    onClick={() => setAbierto(expandido ? null : h.key)}
                    style={{ width: '100%', background: 'transparent', border: 'none', cursor: 'pointer', padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', textAlign: 'left', fontFamily: 'inherit' }}
                  >
                    <div>
                      <div style={{ color: '#2a2118', fontSize: 14, fontWeight: 600 }}>{h.nombre}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 4 }}>
                        <div style={{ background: 'rgba(22,163,74,0.13)', color: '#15803d', fontSize: 11, fontWeight: 700, borderRadius: 999, padding: '2px 8px' }}>✓ Entregado</div>
                        <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 12 }}>{formatearFecha(h.fecha)}{h.folio ? ` · ${h.folio}` : ''}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ color: '#2a2118', fontSize: 14, fontWeight: 800 }}>{money(h.total)}</div>
                      <div style={{ color: 'rgba(42,33,24,0.4)', fontSize: 12, transform: expandido ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</div>
                    </div>
                  </button>

                  {expandido && (
                    <div style={{ borderTop: '1.5px solid rgba(0,0,0,0.06)', padding: '14px 16px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                        {h.items.map((it, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                              {it.foto && <img src={it.foto} alt="" style={{ flex: 'none', width: 44, height: 44, objectFit: 'cover', borderRadius: 12, border: '2px solid #fff', boxShadow: '0 4px 10px rgba(120,80,50,0.15)' }} />}
                              <div style={{ color: '#2a2118', fontSize: 13.5 }}>{it.cantidad}x {it.nombre}</div>
                              {it.fragil && badgeFragil}
                            </div>
                            <div style={{ color: '#2a2118', fontSize: 13.5, fontWeight: 700, flexShrink: 0 }}>{money(it.precio)}</div>
                          </div>
                        ))}
                      </div>
                      <div style={{ borderTop: '1.5px solid rgba(0,0,0,0.06)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {h.tipo === 'encargo' && h.pagado > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ color: 'rgba(42,33,24,0.6)', fontSize: 12.5 }}>Anticipo pagado</div>
                            <div style={{ color: '#2e7d4f', fontSize: 13, fontWeight: 700 }}>{money(h.pagado)}</div>
                          </div>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ color: '#2a2118', fontSize: 13.5, fontWeight: 700 }}>Total</div>
                          <div style={{ color: '#c1553a', fontSize: 15, fontWeight: 800 }}>{money(h.total)}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </TarjetaCliente>
  )
}
