'use client';

// Prueba del perrito de la pantalla: las tres versiones lado a lado, sobre el
// mismo fondo de la TV, para escoger cuál se queda. Página pública, solo
// muestra videos. La que sale en la TV se cambia en lib/pantalla/perrito.js
// (ESTILO_PERRITO), o para probar: /pantalla?perrito=nitido
import { useState } from 'react';
import { clipPerrito, ESTILO_PERRITO } from '../../../lib/pantalla/perrito';
import { ANIMACIONES } from '../../../lib/pantalla/animaciones';

const ESTILOS = [
  { id: 'original', nombre: 'Antes' },
  { id: 'nitido', nombre: 'Nítido' },
  { id: '3d', nombre: '3D' },
];

function Clip({ id, estilo, imagen }) {
  const n = clipPerrito(id, estilo);
  const src = n ? (imagen ? n.webp : n.webm) : (imagen ? ANIMACIONES[id].webp : ANIMACIONES[id].webm);
  const estiloCaja = { width: '100%', aspectRatio: `${ANIMACIONES[id].aspecto}`, display: 'block', objectFit: 'contain' };
  const mece = estilo === '3d' && !imagen;
  return (
    <div style={{ transformOrigin: '50% 100%', animation: mece ? 'pn-mece 4.5s ease-in-out infinite' : 'none' }}>
      {imagen
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" style={estiloCaja} />
        : <video src={src} autoPlay muted playsInline loop style={estiloCaja} />}
    </div>
  );
}

export default function PruebaPerrito() {
  const [imagen, setImagen] = useState(false);
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #ffffff 0%, #f9eae5 100%)', color: '#16283b', fontFamily: 'var(--font-baloo2), var(--font-poppins), sans-serif', padding: '24px 16px' }}>
      <style>{'@keyframes pn-mece { 0%, 100% { transform: perspective(900px) rotateY(-9deg); } 50% { transform: perspective(900px) rotateY(9deg); } }'}</style>
      <h1 style={{ textAlign: 'center', margin: '0 0 6px', fontSize: 30 }}>El perrito de la pantalla</h1>
      <p style={{ textAlign: 'center', margin: '0 0 14px', color: '#466d9b' }}>
        En la TV sale: <b>{ESTILOS.find((e) => e.id === ESTILO_PERRITO)?.nombre}</b>
      </p>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 18 }}>
        {[[false, 'Como en Chrome (video)'], [true, 'Como en Roku (imagen)']].map(([v, t]) => (
          <button key={t} type="button" onClick={() => setImagen(v)}
            style={{ border: 0, borderRadius: 999, padding: '10px 16px', fontWeight: 700, cursor: 'pointer', background: imagen === v ? '#466d9b' : '#ffffff', color: imagen === v ? '#ffffff' : '#16283b', boxShadow: '0 4px 12px rgba(70,109,155,.18)' }}>
            {t}
          </button>
        ))}
      </div>
      {['saludar', 'senalar'].map((id) => (
        <div key={id} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, maxWidth: 1100, margin: '0 auto 20px' }}>
          {ESTILOS.map((e) => (
            <div key={e.id} style={{ background: 'rgba(255,255,255,.6)', borderRadius: 20, padding: 10, border: e.id === ESTILO_PERRITO ? '3px solid #ef8faf' : '3px solid transparent' }}>
              <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 20 }}>{e.nombre}</div>
              <Clip key={`${id}-${e.id}-${imagen}`} id={id} estilo={e.id} imagen={imagen} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
