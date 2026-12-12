'use client'
import { emojiPara } from '../../../lib/mercadito/categorias'

const fk = { fontFamily: 'var(--font-baloo2)' }
const money = (n) => `$${Math.round(n || 0).toLocaleString('es-MX')}`
const TINTES = ['#fde7dc', '#e3ecfa', '#e6f4ea', '#fdf1d6', '#f3e4f5', '#e0f2f1']

// "Tu Mercadito" de la pantalla de inicio del cliente: encabezado, categorías visibles,
// tarjetas de producto con botón Agregar y una invitación final para entrar al catálogo.
export default function SeccionMercadito({ productos, categorias, total, agregados, onAgregar, onIr }) {
  if (!productos.length) return null
  const fotos = productos.filter(p => p.imagen_url).slice(0, 4)
  return (
    <section style={{ marginTop: 8 }}>
      <style>{`
        .mc-chip{transition:transform .2s ease,box-shadow .2s ease}.mc-chip:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(120,80,50,.16)!important}
        .mc-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}
        @media(min-width:760px){.mc-grid{grid-template-columns:repeat(4,1fr);gap:18px}}
        .mc-card{transition:transform .28s cubic-bezier(.2,.8,.2,1),box-shadow .28s ease}
        .mc-card:hover{transform:translateY(-6px);box-shadow:0 30px 56px rgba(120,80,50,.22)!important}
        .mc-card:hover .mc-img{transform:scale(1.05)}
        .mc-img{transition:transform .4s ease}
        .mc-add{transition:transform .15s ease,filter .15s ease}.mc-add:hover{filter:brightness(1.06)}.mc-add:active{transform:scale(.95)}
        .mc-txt{display:none}@media(min-width:760px){.mc-txt{display:inline}}
        .mc-cta{transition:transform .25s ease,box-shadow .25s ease}.mc-cta:hover{transform:translateY(-3px)}
      `}</style>

      {/* Encabezado */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', background: 'rgba(255,255,255,0.7)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,0.95)', borderRadius: 24, padding: '14px 18px', boxShadow: '0 14px 32px rgba(120,80,50,0.12), inset 0 1px 0 #fff' }}>
        <div style={{ width: 48, height: 48, borderRadius: 16, background: 'linear-gradient(135deg,#c1553a,#a3432b)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', boxShadow: '0 8px 18px rgba(193,85,58,.35)' }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8h12l1 12H5L6 8z"/><path d="M9 8V6a3 3 0 016 0v2"/></svg>
        </div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ color: '#2a2118', fontWeight: 800, fontSize: 21, lineHeight: 1.1, ...fk }}>Tu Mercadito</div>
          <div style={{ color: 'rgba(42,33,24,0.62)', fontSize: 13, marginTop: 3 }}>Productos listos para tu próxima entrega o de entrega inmediata{total ? ` · ${total}${total >= 300 ? '+' : ''} disponibles` : ''}</div>
        </div>
        <button onClick={() => onIr('/mercadito')} style={{ background: '#fff', border: 'none', borderRadius: 999, padding: '10px 18px', color: '#a3432b', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 6px 16px rgba(120,80,50,.14)' }}>Ver todo →</button>
      </div>

      {/* Categorías (todas visibles) */}
      {categorias.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '16px 0 18px' }}>
          {categorias.map((c, i) => (
            <button key={c} className="mc-chip" onClick={() => onIr(`/mercadito?categoria=${encodeURIComponent(c)}`)} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 16px 6px 6px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, background: 'rgba(255,255,255,0.85)', color: '#2a2118', border: '1px solid #fff', boxShadow: '0 6px 14px rgba(120,80,50,0.1)', whiteSpace: 'nowrap' }}>
              <span style={{ width: 32, height: 32, borderRadius: '50%', background: TINTES[i % TINTES.length], display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17 }}>{emojiPara(c)}</span>{c}
            </button>
          ))}
        </div>
      )}

      {/* Productos */}
      <div className="mc-grid">
        {productos.map((p, k) => (
          <div key={p.id} className="mc-card" role="link" tabIndex={0} onClick={() => onIr(`/mercadito/producto/${p.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') onIr(`/mercadito/producto/${p.id}`) }} style={{ position: 'relative', display: 'flex', flexDirection: 'column', cursor: 'pointer', background: 'rgba(255,255,255,0.82)', border: '1px solid #fff', borderRadius: 26, padding: 10, boxShadow: '0 16px 36px rgba(120,80,50,0.14), inset 0 1px 0 #fff' }}>
            <div style={{ position: 'relative', aspectRatio: '1/1', borderRadius: 18, overflow: 'hidden', background: 'linear-gradient(160deg,#ffffff,#f6ece1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {p.imagen_url
                ? <img className="mc-img" src={p.imagen_url} alt={p.nombre} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 10, boxSizing: 'border-box' }} />
                : <span style={{ fontSize: 40 }}>🛍️</span>}
              {p.imagen_url && k < 2 && (
                <span style={{ position: 'absolute', top: 10, left: 10, background: 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', padding: '4px 9px', borderRadius: 999, boxShadow: '0 4px 10px rgba(193,85,58,.35)' }}>NUEVO</span>
              )}
              {p.categoria && (
                <span style={{ position: 'absolute', left: 8, bottom: 8, maxWidth: 'calc(100% - 16px)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', background: 'rgba(255,255,255,0.88)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', color: 'rgba(42,33,24,0.75)', fontSize: 10.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999 }}>{emojiPara(p.categoria)} {p.categoria}</span>
              )}
            </div>
            <div style={{ color: '#2a2118', fontSize: 13.5, fontWeight: 700, lineHeight: 1.3, margin: '11px 4px 0', height: 35, overflow: 'hidden' }}>{p.nombre}</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, margin: '10px 4px 4px', marginTop: 'auto', paddingTop: 10 }}>
              <span style={{ color: '#c1553a', fontSize: 21, fontWeight: 800, lineHeight: 1, ...fk }}>{money(p.precio_venta)}</span>
              <button className="mc-add" aria-label={agregados[p.id] ? 'Agregado' : `Agregar ${p.nombre} al carrito`} onClick={(e) => onAgregar(e, p)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 40, height: 40, padding: '0 12px', border: 'none', borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', color: '#fff', fontWeight: 800, fontSize: 13, background: agregados[p.id] ? 'linear-gradient(135deg,#2e7d4f,#245f3d)' : 'linear-gradient(135deg,#c1553a,#a3432b)', boxShadow: agregados[p.id] ? '0 8px 18px rgba(46,125,79,.32)' : '0 8px 18px rgba(193,85,58,.34)' }}>
                {agregados[p.id]
                  ? <><span aria-hidden="true">✔</span><span className="mc-txt">Agregado</span></>
                  : <><span aria-hidden="true" style={{ fontSize: 20, lineHeight: 1 }}>+</span><span className="mc-txt">Agregar</span></>}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Invitación final */}
      <button className="mc-cta" onClick={() => onIr('/mercadito')} style={{ marginTop: 22, width: '100%', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', border: '1px solid #fff', borderRadius: 26, padding: '16px 20px', background: 'linear-gradient(120deg,rgba(255,255,255,0.9),rgba(253,231,220,0.85))', boxShadow: '0 18px 38px rgba(120,80,50,0.16), inset 0 1px 0 #fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', flex: 'none' }}>
          {fotos.map((p, i) => (
            <img key={p.id} src={p.imagen_url} alt="" style={{ width: 54, height: 54, objectFit: 'contain', background: '#fff', borderRadius: '50%', border: '3px solid #fff', boxShadow: '0 6px 14px rgba(120,80,50,.2)', marginLeft: i === 0 ? 0 : -16, padding: 4, boxSizing: 'border-box' }} />
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 190 }}>
          <div style={{ color: '#2a2118', fontWeight: 800, fontSize: 18, lineHeight: 1.15, ...fk }}>Hay más esperándote en el Mercadito</div>
          <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 13, marginTop: 4 }}>Productos nuevos cada semana, listos para agregar a tu entrega.</div>
        </div>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', fontWeight: 800, fontSize: 14.5, padding: '13px 22px', borderRadius: 16, boxShadow: '0 10px 22px rgba(193,85,58,.34)', whiteSpace: 'nowrap' }}>Explorar el Mercadito <span aria-hidden="true">→</span></span>
      </button>
    </section>
  )
}
