'use client';

import { useEffect, useState } from 'react';

// El trineo de temporada: cada tanto cruza la pantalla en zigzag, primero por
// arriba y luego por abajo. Para verlo de inmediato: /pantalla?trineo=1
const PRIMERA_SEG = 12; // cuánto tarda en salir la primera vez
const CADA_SEG = 45; // cada cuánto vuelve a pasar
const VUELO_SEG = 9; // cuánto tarda en cruzar

export default function Trineo({ clip }) {
  const [pasada, setPasada] = useState(0); // 0 = no está
  const [sinVideo, setSinVideo] = useState(false);

  useEffect(() => {
    let n = 0;
    let fin;
    const volar = () => {
      n += 1;
      setPasada(n);
      clearTimeout(fin);
      fin = setTimeout(() => setPasada(0), VUELO_SEG * 1000);
    };
    const ya = new URLSearchParams(window.location.search).get('trineo') === '1';
    let repetir;
    const primera = setTimeout(() => {
      volar();
      repetir = setInterval(volar, CADA_SEG * 1000);
    }, ya ? 0 : PRIMERA_SEG * 1000);
    return () => { clearTimeout(primera); clearTimeout(fin); clearInterval(repetir); };
  }, []);

  if (!pasada) return null;
  const safari = /Apple/.test(navigator.vendor || '');
  const estilo = { width: '100%', height: '100%', display: 'block' };
  return (
    <div
      key={pasada}
      data-trineo=""
      style={{
        position: 'absolute', left: 0, top: pasada % 2 ? '12%' : '52%', zIndex: 30, pointerEvents: 'none',
        width: '92cqw', height: `${92 / clip.aspecto}cqw`,
        animation: `pn-trineo ${VUELO_SEG}s linear both`,
        filter: 'drop-shadow(0 2cqw 2.5cqw rgba(0,0,0,.4))',
      }}
    >
      <style>{`@keyframes pn-trineo {
        0% { transform: translate(-95cqw, 8cqw) rotate(-7deg); }
        25% { transform: translate(-45cqw, -7cqw) rotate(2deg); }
        50% { transform: translate(4cqw, 7cqw) rotate(5deg); }
        75% { transform: translate(52cqw, -7cqw) rotate(-6deg); }
        100% { transform: translate(102cqw, -12cqw) rotate(-9deg); }
      }`}</style>
      {!safari && !sinVideo
        ? <video src={clip.webm} autoPlay muted playsInline loop onError={() => setSinVideo(true)} style={estilo} />
        // eslint-disable-next-line @next/next/no-img-element
        : <img src={clip.webp} alt="" style={estilo} />}
    </div>
  );
}
