'use client';

import { useState } from 'react';
import { ANIMACIONES } from '../../lib/pantalla/animaciones';
import { COLORES_ANUNCIO } from '../../lib/pantalla/colores';
import { clipPerrito, estiloPerrito } from '../../lib/pantalla/perrito';

// Chapo animado, parado sobre la franja de abajo. Con `clip` sale con el traje
// de la temporada (lib/pantalla/temporadas.js) en vez de la animación normal.
export function Chapo({ animacion, clip, ligera, quieto, alto = 62 }) {
  const [sinVideo, setSinVideo] = useState(false);
  const clave = quieto ? 'quieto' : animacion;
  const base = clip || ANIMACIONES[clave] || ANIMACIONES.quieto;
  const nitido = !clip && clipPerrito(clave);
  const a = nitido ? { ...base, ...nitido } : base;
  const tresD = !!nitido && estiloPerrito() === '3d';
  const ancho = a.ancho * (alto / 62);
  const safari = typeof navigator !== 'undefined' && /Apple/.test(navigator.vendor || '');
  const estilo = { width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'bottom', display: 'block' };
  return (
    <div style={{ width: '100%', height: `${alto}cqw`, flex: 'none', position: 'relative', overflow: 'hidden' }}>
      {a.cruza && <style>{'@keyframes pn-cruza { from { transform: translateX(100cqw); } to { transform: translateX(-52cqw); } }'}</style>}
      <div style={{
        position: 'absolute', bottom: 0, left: a.cruza ? 0 : `${(100 - ancho) / 2}cqw`, width: `${ancho}cqw`, height: `${ancho / a.aspecto}cqw`,
        animation: a.cruza ? 'pn-cruza 5s linear infinite' : 'none',
      }}>
        {/* En 3D se mece un poco, como si girara frente a la cámara (no en modo ligero) */}
        <div style={{ width: '100%', height: '100%', transformOrigin: '50% 100%', animation: tresD && !ligera && !quieto ? 'pn-mece 4.5s ease-in-out infinite' : 'none' }}>
          {tresD && !ligera && <style>{'@keyframes pn-mece { 0%, 100% { transform: perspective(90cqw) rotateY(-9deg); } 50% { transform: perspective(90cqw) rotateY(9deg); } }'}</style>}
          {a.webm && !ligera && !safari && !sinVideo
            ? <video src={a.webm} autoPlay muted playsInline loop onError={() => setSinVideo(true)} style={estilo} />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={a.webp} alt="" style={estilo} />}
        </div>
      </div>
    </div>
  );
}

// Un anuncio a pantalla completa. Lo usan la TV y la vista previa del panel:
// las medidas van en cqw, así que se adapta al tamaño de quien lo contenga
// (el contenedor necesita container-type: inline-size y position: relative).
// compacta: la pantalla está partida (video de YouTube abajo), Chapo más chico.
export default function Anuncio({ anuncio: a, ligera = false, quieto = false, repetir = false, compacta = false, onFin, onError }) {
  const base = { position: 'absolute', inset: 0, overflow: 'hidden', animation: ligera ? 'none' : 'pn-entra 0.9s ease-out both' };

  if (a.tipo === 'video') {
    return (
      <div style={{ ...base, background: '#000' }}>
        {a.media_url && (
          <video src={a.media_url} autoPlay muted playsInline loop={repetir} onEnded={onFin} onError={onError}
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
        )}
      </div>
    );
  }

  if (a.tipo === 'foto') {
    return (
      <div style={{ ...base, background: '#f9eae5' }}>
        {a.media_url && !ligera && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.media_url} alt="" style={{ position: 'absolute', inset: '-10%', width: '120%', height: '120%', objectFit: 'cover', filter: 'blur(9cqw)', opacity: 0.6 }} />
        )}
        {a.media_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.media_url} alt="" onError={onError} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
        )}
      </div>
    );
  }

  const c = COLORES_ANUNCIO[a.color] || COLORES_ANUNCIO.terracota;
  const largo = (a.mensaje || '').length;
  const tam = largo <= 9 ? 19 : largo <= 18 ? 15 : largo <= 34 ? 11.5 : 9;
  return (
    <div style={{ ...base, background: `linear-gradient(165deg, ${c.de}, ${c.a})`, color: c.texto || '#ffffff', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', fontFamily: 'var(--font-baloo2), var(--font-poppins), sans-serif' }}>
      <div style={{ background: '#ffffff', width: '100%', borderRadius: '0 0 6cqw 6cqw', padding: '2cqw 0 1.6cqw', display: 'flex', justifyContent: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/wordmark-v2.png" alt="Denog" style={{ width: '21cqw', height: 'auto', display: 'block' }} />
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '3cqw', padding: '4cqw 6cqw', overflowWrap: 'anywhere' }}>
        {a.arriba && <div style={{ fontSize: '7cqw', fontWeight: 600, lineHeight: 1.15 }}>{a.arriba}</div>}
        <div style={{ fontSize: `${tam}cqw`, fontWeight: 800, lineHeight: 1.05 }}>{a.mensaje || 'Tu mensaje'}</div>
        {a.abajo && <div style={{ fontSize: '6.4cqw', fontWeight: 500, lineHeight: 1.2 }}>{a.abajo}</div>}
      </div>
      <Chapo key={a.animacion} animacion={a.animacion} clip={a.clip} ligera={ligera} quieto={quieto} alto={compacta ? 40 : 62} />
      <div style={{ width: '100%', background: '#466d9b', color: '#ffffff', fontSize: '4.4cqw', fontWeight: 700, padding: '2.4cqw 0' }}>Pregunta en caja ✦ denog.mx</div>
    </div>
  );
}
