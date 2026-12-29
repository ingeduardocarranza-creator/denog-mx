'use client'

// Pantalla de la tienda (menú del colaborador): los dos enlaces para abrir en
// la TV. Solo abre; el enlace del video y el sonido se cambian en
// Admin → Pantalla.

const OPCIONES = [
  {
    href: '/pantalla', titulo: 'Pantalla normal', icono: '📺',
    texto: 'La publicidad ocupa toda la TV.',
  },
  {
    href: '/pantalla/video', titulo: 'Pantalla con video', icono: '🎬',
    texto: 'La publicidad arriba y el video de YouTube abajo. Al abrirla, toca “Activar sonido” para que se oiga.',
  },
]

export default function PantallaTienda() {
  return (
    <div style={{ padding: '20px 16px 100px', maxWidth: 720, margin: '0 auto', color: 'var(--tinta)' }}>
      <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Pantalla de la tienda</h1>
      <p style={{ fontSize: 15, color: 'var(--w70)', margin: '6px 0 18px', lineHeight: 1.45 }}>
        Abre una en el navegador de la TV y presiona F11 para verla a pantalla completa.
      </p>
      <div style={{ display: 'grid', gap: 14 }}>
        {OPCIONES.map((o) => (
          <a key={o.href} href={o.href} target="_blank" rel="noreferrer"
            style={{ display: 'flex', gap: 14, alignItems: 'center', textDecoration: 'none', color: 'var(--tinta)', background: 'var(--sup)', border: '1px solid var(--w10)', borderRadius: 16, padding: 18 }}>
            <span style={{ fontSize: 34 }} aria-hidden="true">{o.icono}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 18 }}>{o.titulo}</b>
              <span style={{ display: 'block', fontSize: 14, color: 'var(--w70)', marginTop: 2, lineHeight: 1.4 }}>{o.texto}</span>
              <span style={{ display: 'block', fontSize: 13, color: 'var(--marca-t)', marginTop: 6, fontWeight: 600 }}>denog.mx{o.href}</span>
            </span>
            <span style={{ background: 'var(--marca)', color: 'white', borderRadius: 12, padding: '10px 14px', fontWeight: 700, fontSize: 15, flex: 'none' }}>Abrir</span>
          </a>
        ))}
      </div>
    </div>
  )
}
