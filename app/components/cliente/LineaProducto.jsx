'use client'
import { separarTalla } from '../../../lib/tallas'

// Renglón de producto para las pantallas del cliente: foto, nombre limpio,
// talla en etiqueta, frágil, cantidad en cuadrito y precio. Misma lógica que
// Empacado y los estados de cuenta (la talla sale de la descripción).
export function CantidadBox({ n }) {
  const mas = (n || 1) > 1
  return (
    <div style={{ flex: 'none', minWidth: 34, height: 34, padding: '0 7px', borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 900, fontFamily: 'var(--font-baloo2)',
      background: mas ? 'linear-gradient(135deg,#c1553a,#a3432b)' : 'rgba(63,95,154,0.12)', color: mas ? '#fff' : '#3f5f9a',
      boxShadow: mas ? '0 6px 14px rgba(193,85,58,0.3)' : 'none', border: mas ? 'none' : '1.5px solid rgba(63,95,154,0.25)' }}>
      ×{n || 1}
    </div>
  )
}

export function TallaTag({ talla }) {
  if (!talla) return null
  return <span style={{ display: 'inline-block', background: 'rgba(193,85,58,0.14)', color: '#a3432b', borderRadius: 8, padding: '2px 9px', fontSize: 11.5, fontWeight: 800 }}>Talla {talla}</span>
}

export default function LineaProducto({ foto, descripcion, cantidad, precio, fragil, onFoto, tamFoto = 52 }) {
  const { nombre, talla } = separarTalla(descripcion || '')
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {foto
        ? <img src={foto} alt="" onClick={onFoto} style={{ flex: 'none', width: tamFoto, height: tamFoto, objectFit: 'cover', borderRadius: 14, border: '2px solid #fff', boxShadow: '0 6px 14px rgba(120,80,50,0.18)', background: '#f5f0eb', cursor: onFoto ? 'pointer' : 'default' }} />
        : <div style={{ flex: 'none', width: tamFoto, height: tamFoto, borderRadius: 14, background: 'rgba(193,85,58,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🛍️</div>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: '#2a2118', fontSize: 13.5, fontWeight: 600, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{nombre || descripcion}</div>
        {(talla || fragil) && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            <TallaTag talla={talla} />
            {fragil && <span style={{ background: 'rgba(250,204,21,0.2)', color: '#8a6d00', borderRadius: 8, padding: '2px 9px', fontSize: 11.5, fontWeight: 800 }}>⚠️ Frágil</span>}
          </div>
        )}
      </div>
      <CantidadBox n={cantidad} />
      {precio != null && <div style={{ flex: 'none', minWidth: 56, textAlign: 'right', color: '#2a2118', fontSize: 14, fontWeight: 800 }}>{'$' + Math.round(precio || 0).toLocaleString('es-MX')}</div>}
    </div>
  )
}
