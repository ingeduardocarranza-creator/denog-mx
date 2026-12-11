'use client';

import Link from 'next/link';

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Tarjeta de producto de vidrio (mismo look que la portada). Usada en el grid
// del catálogo (app/mercadito/page.js). `etiqueta` (opcional) pone una cinta
// como "Nuevo" sobre la foto.
export default function ProductoCard({ producto, onAdd, enCarrito = 0, etiqueta = null }) {
  const stock = Number(producto.stock) || 0;
  const agotado = stock <= 0;
  const conVariantes = Array.isArray(producto.variantes) && producto.variantes.length > 1;
  const enTope = !conVariantes && !agotado && enCarrito >= stock;

  return (
    <div className="pcard" style={{
      display: 'flex', flexDirection: 'column', padding: 10, borderRadius: 22,
      background: 'rgba(255,255,255,0.72)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)',
      border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 22px 44px rgba(120,80,50,0.16), 0 4px 10px rgba(120,80,50,0.06), inset 0 1px 0 #fff',
      opacity: agotado ? 0.78 : 1,
    }}>
      <Link href={`/mercadito/producto/${producto.id}`} style={{ textDecoration: 'none', cursor: 'pointer' }}>
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '1 / 1',
            borderRadius: 14,
            background: producto.imagen_url
              ? `center / cover no-repeat url(${producto.imagen_url})`
              : 'rgba(193,85,58,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 36,
            filter: agotado ? 'grayscale(0.5)' : 'none',
          }}
        >
          {!producto.imagen_url && '🛍️'}
          {etiqueta && !agotado && (
            <div style={{ position: 'absolute', top: 8, left: 8, background: '#c1553a', color: '#fff', fontSize: 9.5, fontWeight: 800, letterSpacing: '0.06em', padding: '3px 9px', borderRadius: 999 }}>
              {etiqueta}
            </div>
          )}
          {agotado && (
            <div style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,0.6)', color: '#fca5a5', fontSize: 9.5, fontWeight: 800, letterSpacing: '0.05em', padding: '3px 8px', borderRadius: 6 }}>
              AGOTADO
            </div>
          )}
        </div>
        <div style={{ color: '#2a2118', fontSize: 13, fontWeight: 600, marginTop: 10, lineHeight: 1.3, height: 34, overflow: 'hidden', fontFamily: 'var(--font-poppins)' }}>
          {producto.nombre}
        </div>
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        <div style={{ color: '#c1553a', fontSize: 16, fontWeight: 800, fontFamily: 'var(--font-baloo2)' }}>
          {conVariantes && producto.precioVaria && <span style={{ fontSize: 10.5, fontWeight: 600, color: 'rgba(42,33,24,0.5)', marginRight: 4 }}>Desde</span>}
          ${money(producto.precio_venta)}
        </div>
        {conVariantes ? (
          <Link
            href={`/mercadito/producto/${producto.id}`}
            style={{ fontSize: 10.5, fontWeight: 700, color: agotado ? 'rgba(42,33,24,0.4)' : '#a3432b', background: 'rgba(193,85,58,0.1)', borderRadius: 8, padding: '5px 9px', textDecoration: 'none', whiteSpace: 'nowrap' }}
          >
            {producto.variantes.length} opciones ›
          </Link>
        ) : (
        <button
          type="button"
          disabled={agotado || enTope}
          title={enTope ? `Ya tienes ${enCarrito} en tu carrito (todo el stock disponible)` : undefined}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onAdd?.(producto); }}
          style={{
            width: 32, height: 32, borderRadius: 10,
            background: agotado || enTope ? 'rgba(0,0,0,0.06)' : '#c1553a',
            color: agotado || enTope ? 'rgba(42,33,24,0.3)' : '#fff',
            border: 'none', fontSize: 17, fontWeight: 800, cursor: agotado || enTope ? 'not-allowed' : 'pointer',
            lineHeight: 1,
            boxShadow: agotado || enTope ? 'none' : '0 6px 14px rgba(193,85,58,0.32)',
          }}
        >
          +
        </button>
        )}
      </div>
      {enTope && !agotado && (
        <div style={{ color: 'rgba(42,33,24,0.4)', fontSize: 10, marginTop: 4 }}>Ya tienes todo el stock ({stock}) en tu carrito</div>
      )}
    </div>
  );
}
