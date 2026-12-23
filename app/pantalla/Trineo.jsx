'use client';

import { useEffect, useState } from 'react';

// El trineo de temporada: cada tanto cruza en zigzag por la zona de la foto del
// producto (nunca sobre el nombre, el precio o los QR). Para verlo de inmediato: /pantalla?trineo=1
const PRIMERA_SEG = 12; // cuánto tarda en salir la primera vez
const CADA_SEG = 45; // cada cuánto vuelve a pasar
const VUELO_SEG = 9; // cuánto tarda en cruzar

// `escena` es compartida con la pantalla: el trineo no despega mientras haya
// otro Chapo suelto (mascota o transición), para que nunca se vean más de 2.
export default function Trineo({ clip, escena, puede }) {
  const [pasada, setPasada] = useState(0); // 0 = no está
  const [sinVideo, setSinVideo] = useState(false);

  useEffect(() => {
    const e = escena.current;
    let n = 0;
    let t;
    const volar = () => {
      // Pide turno: mientras espera, no sale ninguna otra animación nueva.
      e.trineoEspera = true;
      if (!puede()) { t = setTimeout(volar, 500); return; }
      e.trineoEspera = false;
      e.trineo = true;
      n += 1;
      setPasada(n);
      t = setTimeout(() => {
        e.trineo = false;
        setPasada(0);
        t = setTimeout(volar, (CADA_SEG - VUELO_SEG) * 1000);
      }, VUELO_SEG * 1000);
    };
    const ya = new URLSearchParams(window.location.search).get('trineo') === '1';
    t = setTimeout(volar, ya ? 0 : PRIMERA_SEG * 1000);
    return () => { clearTimeout(t); e.trineo = false; e.trineoEspera = false; };
  }, [escena, puede]);

  if (!pasada) return null;
  const safari = /Apple/.test(navigator.vendor || '');
  const estilo = { width: '100%', height: '100%', display: 'block' };
  return (
    <div
      key={pasada}
      data-trineo=""
      style={{
        position: 'absolute', left: 0, top: pasada % 2 ? '23%' : '32%', zIndex: 30, pointerEvents: 'none',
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
