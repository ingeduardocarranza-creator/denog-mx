'use client';

import { useEffect, useRef, useState } from 'react';
import { clipPerrito, estiloPerrito } from '../../lib/pantalla/perrito';

// La mascota de Denog en la pantalla de la tienda. Cada tantos productos
// aparece, hace UNA gracia y se va. No habla: se expresa como mimo.
//
// Cada gracia es un clip animado en Gemini (Veo) con fondo verde. Al fondo
// verde se le quita con ffmpeg y queda un .webm transparente en
// public/assets/mascota/. El .webm con transparencia lo reproduce Chrome
// (la computadora de la tienda); Safari no lo muestra transparente.
//
// ¿Gracia nueva? Sube su .webm a public/assets/mascota/ y agrega un renglón:
//   id     → nombre corto (sirve para probarla: /pantalla?accion=saludar)
//   clip   → ruta del video
//   x      → dónde se para, de 0 (izquierda) a 1 (derecha) de la pantalla
//   ancho  → qué tan grande, como fracción del ancho de la pantalla
//   aspecto→ ancho ÷ alto del video (1 si es cuadrado)
//   peso   → qué tan seguido sale comparada con las demás (1 = normal)
//   aplica → (ctx) => true/false, cuándo puede salir (ctx: { pocas, hayGrupo })
export const ACCIONES = [
  { id: 'saludar', clip: '/assets/mascota/saludar.webm', x: 0.28, ancho: 0.52, aspecto: 1, peso: 1, aplica: () => true },
  // Se sorprende y señala hacia la derecha, donde está el precio.
  { id: 'senalar', clip: '/assets/mascota/senalar.webm', x: 0.33, ancho: 0.62, aspecto: 688 / 616, peso: 1.3, aplica: () => true },
];

// En temporada (lib/pantalla/temporadas.js) sale casi siempre con su traje.
const deTemporada = (t) => ({ id: `temporada-${t.id}`, clip: t.clip.webm, x: 0.3, ancho: t.clip.ancho / 100, aspecto: t.clip.aspecto });
const VECES_TEMPORADA = 0.7;

// Las patas del perrito quedan casi hasta abajo del clip recortado.
const PATAS = 0.98;

export function elegirAccion(ctx, anterior) {
  // Safari no muestra transparente el .webm: ahí el perrito no sale.
  if (typeof navigator !== 'undefined' && /Apple/.test(navigator.vendor || '')) return null;
  // Para probar una gracia: denog.mx/pantalla?accion=saludar (siempre hace esa).
  try {
    const forzada = new URLSearchParams(window.location.search).get('accion');
    const f = forzada && ACCIONES.find((x) => x.id === forzada);
    if (f) return conEstilo(f);
  } catch {}
  if (ctx.temporada && Math.random() < VECES_TEMPORADA) return deTemporada(ctx.temporada);
  let posibles = ACCIONES.filter((a) => a.aplica(ctx));
  if (posibles.length > 1) posibles = posibles.filter((a) => a.id !== anterior);
  if (!posibles.length) return null;
  const total = posibles.reduce((n, a) => n + (a.peso || 1), 0);
  let r = Math.random() * total;
  for (const a of posibles) { r -= a.peso || 1; if (r <= 0) return conEstilo(a); }
  return conEstilo(posibles[0]);
}

// Cambia el clip por la versión nítida (o 3D) si la hay. Mismo tamaño de
// cuadro que el original, así que el lugar donde se para no cambia.
function conEstilo(a) {
  const n = clipPerrito(a.id);
  return n ? { ...a, clip: n.webm, tresD: estiloPerrito() === '3d' } : a;
}

// escala: con la pantalla partida (video abajo) sale más chico, para no tapar
// toda la foto.
export default function Mascota({ accion, marcoRef, precioRef, onFin, escala = 1 }) {
  const [lugar, setLugar] = useState(null);
  const [saliendo, setSaliendo] = useState(false);
  const videoRef = useRef(null);
  const onFinRef = useRef(onFin);
  useEffect(() => { onFinRef.current = onFin; }, [onFin]);

  // Dónde se para: con las patas en la orilla de abajo de la foto, para no
  // tapar el nombre ni los QR.
  useEffect(() => {
    const marco = marcoRef.current;
    if (!marco || !accion) return;
    const m = marco.getBoundingClientRect();
    const p = precioRef?.current?.getBoundingClientRect();
    // La etiqueta del precio cuelga 6cqw por debajo de la foto.
    const piso = p ? p.bottom - m.top - m.width * 0.06 : m.height * 0.66;
    const ancho = m.width * accion.ancho * escala;
    const alto = ancho / (accion.aspecto || 1);
    setLugar({ left: m.width * accion.x - ancho / 2, top: piso - alto * PATAS, ancho, alto });
  }, [accion, marcoRef, precioRef, escala]);

  // Se va con un brinquito al terminar el clip (o a los 20 s, por si algo falla).
  const terminar = () => {
    if (saliendo) return;
    setSaliendo(true);
    setTimeout(() => onFinRef.current?.(), 450);
  };
  useEffect(() => {
    const t = setTimeout(terminar, 20000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!lugar) return null;
  return (
    <div
      style={{
        position: 'absolute', zIndex: 20, pointerEvents: 'none',
        left: lugar.left, top: lugar.top, width: lugar.ancho, height: lugar.alto,
        transformOrigin: '50% 98%',
        animation: saliendo ? 'pn-mascota-sale 0.45s ease-in both' : 'pn-mascota-entra 0.55s cubic-bezier(.2,.9,.3,1.35) both',
        // El 3D ya trae su sombra dibujada: aquí solo una muy suave.
        filter: accion.tresD ? 'drop-shadow(0 1cqw 1.5cqw rgba(22,40,59,.18))' : 'drop-shadow(0 1.5cqw 2.5cqw rgba(0,0,0,.45))',
      }}
    >
      {accion.tresD && <style>{'@keyframes pn-mece { 0%, 100% { transform: perspective(90cqw) rotateY(-9deg); } 50% { transform: perspective(90cqw) rotateY(9deg); } }'}</style>}
      <video
        ref={videoRef}
        src={accion.clip}
        autoPlay muted playsInline
        onEnded={terminar}
        onError={terminar}
        style={{ width: '100%', height: '100%', display: 'block', transformOrigin: '50% 98%', animation: accion.tresD ? 'pn-mece 4.5s ease-in-out infinite' : 'none' }}
      />
    </div>
  );
}

