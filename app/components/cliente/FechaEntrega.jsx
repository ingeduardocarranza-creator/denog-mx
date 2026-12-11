'use client'

// Encabezado visual de una entrega: hoja de calendario con el día grande + texto
// "Entrega del sábado 5 de diciembre". Así el cliente identifica sus pedidos de un vistazo.
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

export default function FechaEntrega({ fecha, derecha, tam = 64 }) {
  const d = fecha && /^\d{4}-\d{2}-\d{2}/.test(fecha) ? new Date(fecha.slice(0, 10) + 'T12:00:00') : null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
        {d ? (
          <div style={{ flex: 'none', width: tam, borderRadius: 16, overflow: 'hidden', background: '#fff', border: '1px solid rgba(42,33,24,0.1)', boxShadow: '0 10px 22px rgba(120,80,50,0.2)', textAlign: 'center' }}>
            <div style={{ background: 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', fontSize: 11.5, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', padding: '4px 0' }}>{MESES[d.getMonth()].slice(0, 3)}</div>
            <div style={{ color: '#2a2118', fontSize: 28, fontWeight: 800, lineHeight: 1, padding: '6px 0 2px', fontFamily: 'var(--font-baloo2)' }}>{d.getDate()}</div>
            <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 10.5, fontWeight: 700, paddingBottom: 5 }}>{d.getFullYear()}</div>
          </div>
        ) : (
          <div style={{ flex: 'none', width: tam, height: tam, borderRadius: 16, background: 'rgba(193,85,58,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>📦</div>
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'rgba(42,33,24,0.55)', fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Entrega del</div>
          <div style={{ color: '#2a2118', fontSize: 19, fontWeight: 800, lineHeight: 1.15, fontFamily: 'var(--font-baloo2)' }}>
            {d ? `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}` : 'Sin fecha'}
          </div>
        </div>
      </div>
      {derecha}
    </div>
  )
}
