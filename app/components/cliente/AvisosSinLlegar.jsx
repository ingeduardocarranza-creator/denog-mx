'use client'
import LineaProducto from './LineaProducto'

// Avisos de una entrega: artículos que aún no llegan (pendientes) y los que la
// tienda canceló. No se cobran. Textos cortos y claros a propósito.
export default function AvisosSinLlegar({ pendientes = [], cancelados = [], tamFoto = 40 }) {
  if (pendientes.length === 0 && cancelados.length === 0) return null
  return (
    <>
      {pendientes.length > 0 && (
        <div style={{ marginTop: 14, background: 'rgba(224,150,40,0.12)', border: '1.5px solid rgba(224,150,40,0.35)', borderRadius: 16, padding: 12 }}>
          <div style={{ color: '#8a5a00', fontWeight: 800, fontSize: 14, marginBottom: 8 }}>⏳ Aún no llegan ({pendientes.length})</div>
          {pendientes.map((p) => (
            <div key={p.id} style={{ marginBottom: 8 }}>
              <LineaProducto foto={p.imagen_url_firmada || p.imagen_url} descripcion={p.descripcion} cantidad={p.cantidad} precio={p.precio_venta} tamFoto={tamFoto} />
            </div>
          ))}
          <div style={{ color: 'rgba(42,33,24,0.7)', fontSize: 12.5, lineHeight: 1.5 }}>No se cobran todavía. Te avisaremos cuando lleguen; si prefieres cancelarlos, escríbenos por WhatsApp.</div>
        </div>
      )}
      {cancelados.length > 0 && (
        <div style={{ marginTop: 14, background: 'rgba(200,60,50,0.08)', border: '1.5px solid rgba(200,60,50,0.28)', borderRadius: 16, padding: 12 }}>
          <div style={{ color: '#a33228', fontWeight: 800, fontSize: 14, marginBottom: 8 }}>❌ Cancelados ({cancelados.length})</div>
          {cancelados.map((p) => (
            <div key={p.id} style={{ marginBottom: 8, opacity: 0.85 }}>
              <LineaProducto foto={p.imagen_url_firmada || p.imagen_url} descripcion={p.descripcion} cantidad={p.cantidad} precio={p.precio_venta} tamFoto={tamFoto} />
            </div>
          ))}
          <div style={{ color: 'rgba(42,33,24,0.7)', fontSize: 12.5, lineHeight: 1.5 }}>La tienda ya no los tiene y no se cobran. Una disculpa por las molestias.</div>
        </div>
      )}
    </>
  )
}
