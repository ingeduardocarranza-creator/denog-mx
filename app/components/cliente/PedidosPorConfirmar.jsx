'use client'
import LineaProducto from './LineaProducto'
import { totalPedidoMercadito } from '../../../lib/cliente/cuenta'

// Lo que el cliente acaba de pedir en el Mercadito y Denog todavía no confirma.
// Se ve desde que lo manda, pero no suma en lo que debe.
export default function PedidosPorConfirmar({ pedidos }) {
  if (!pedidos.length) return null
  return pedidos.map(p => (
    <div key={p.id} style={{ background: 'rgba(224,150,40,0.12)', border: '1.5px solid rgba(224,150,40,0.35)', borderRadius: 16, padding: 14, marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, color: '#7a4f00', fontWeight: 800, fontSize: 14.5, marginBottom: 10 }}>
        <span>{p.estado === 'esperando_anticipo' ? '⏳ Falta tu anticipo' : '⏳ Por confirmar'}</span><span style={{ fontSize: 12.5 }}>{p.folio}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(p.items || []).map((it, i) => (
          <LineaProducto key={i} foto={it.imagen_url} descripcion={it.nombre} cantidad={it.cantidad} precio={(it.precio_unitario || 0) * (it.cantidad || 1)} fragil={it.apartado_fragil} tamFoto={44} />
        ))}
      </div>
      <div style={{ color: 'rgba(42,33,24,0.72)', fontSize: 13, lineHeight: 1.5, marginTop: 10 }}>
        Total ${Math.round(totalPedidoMercadito(p)).toLocaleString('es-MX')}. {p.estado === 'esperando_anticipo' ? 'Mándanos tu anticipo por WhatsApp para apartarlo.' : 'Estamos revisando que esté en la tienda. Se suma a tu cuenta cuando lo confirmemos.'}
      </div>
    </div>
  ))
}
