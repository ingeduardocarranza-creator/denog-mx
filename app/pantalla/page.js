'use client';

// Pantalla vertical de la tienda física (TV en vertical, sin sonido) — v2.
// Muestra, uno por uno, los productos que están en el Mercadito: su foto
// principal con acercamiento lento, o su video corto si tiene. Cada tantos productos sale una lámina para unirse al
// grupo de WhatsApp. Se actualiza sola cada pocos minutos — no hay que tocar
// nada cuando se agrega un producto al catálogo.
//
// Es una página pública (igual que /mercadito): solo lee productos_tienda con
// la llave anónima, con los mismos filtros que el catálogo del Mercadito.
//
// Entre los productos salen los anuncios programados en Admin → Pantalla.
//
// Para aparatos lentos o sin Chrome completo:
//   /pantalla?ligera=1   → sin mascota, sin transiciones y sin fondo difuminado
//   /pantalla?girar=der  → gira la imagen 90° (o girar=izq), para una TV en
//                          vertical que no sabe girar sola; incluye ligera

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { embedYoutube } from '../../lib/pantalla/youtube';
import { create as crearMatrizQR } from 'qrcode/lib/core/qrcode.js';
import { agruparPublicaciones } from '../../lib/mercadito/variantes';
import { COLUMNAS_PUBLICAS } from '../../lib/mercadito/columnas';
import { emojiPara } from '../../lib/mercadito/categorias';
import Mascota, { elegirAccion } from './Mascota';
import { TRANSICIONES } from './transiciones';
import Anuncio, { Chapo } from './Anuncio';
import Trineo from './Trineo';
import { anotarSalida, anuncioQueToca } from '../../lib/pantalla/programacion';
import { anuncioDeTemporada, temporadaAlAire } from '../../lib/pantalla/temporadas';

// ─── Ajustes fáciles de cambiar ───────────────────────────────────────────
const LINK_GRUPO_WHATSAPP = 'https://chat.whatsapp.com/IV2gJFYKrnX0eWYMk4xoB9'; // pega aquí el link de invitación (https://chat.whatsapp.com/...)
const LINK_SITIO = 'https://denog.mx';
const FRASES_CINTA = [
  'Pedidos de USA cada 15 días',
  'Pregunta en caja',
  'Compra en línea en denog.mx',
  'Únete a nuestro grupo de WhatsApp',
];
const SEGUNDOS_POR_PRODUCTO = 6; // cada producto sale con su foto principal
const SEGUNDOS_LAMINA = 10; // lámina del grupo de WhatsApp
const LAMINA_CADA = 6; // cada cuántos productos sale la lámina
const MAX_SEGUNDOS_VIDEO = 40; // tope por si un video no termina de cargar
const MINUTOS_REFRESCO = 5; // cada cuánto se vuelve a leer el catálogo
const MINUTOS_REFRESCO_ANUNCIOS = 2; // cada cuánto se revisan los anuncios del panel
const MAX_SEGUNDOS_VIDEO_ANUNCIO = 90; // tope de un video de anuncio
const MASCOTA_CADA = [2, 3]; // la mascota sale cada 2 o 3 productos (al azar)
const TRANSICION_CADA = 4; // cada cuántos cambios de producto: vidrio estrellado o página rasgada
// ──────────────────────────────────────────────────────────────────────────

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

// Colores de marca de Denog: los mismos de lib/ticket/paletas.js (los nueve de la
// marca). Base blanca y beige; rosa y azul de acento. `tinta` es el azul marino
// oscurecido que ya usa el ticket para el texto.
const C = { blanco: '#ffffff', crema: '#f9eae5', rosa: '#fcc3c3', rosaFuerte: '#ef8faf', vino: '#ad4d72', cielo: '#bdecff', azul: '#8aacdd', marino: '#466d9b', tinta: '#16283b' };

// Pantalla con video ("Vidrio de noche"): fondo azul noche con brillos de la marca.
const NOCHE = [
  'radial-gradient(60% 40% at 8% 12%, rgba(70,109,155,0.75), transparent 70%)',
  'radial-gradient(45% 35% at 95% 4%, rgba(138,172,221,0.35), transparent 70%)',
  'radial-gradient(55% 40% at 98% 52%, rgba(173,77,114,0.55), transparent 70%)',
  'radial-gradient(55% 40% at 8% 92%, rgba(173,77,114,0.55), transparent 70%)',
  'linear-gradient(180deg, #16283b 0%, #223953 100%)',
].join(', ');
const VINO_HONDO = '#78405f'; // el vino hacia el azul noche, solo para el degradado del precio
const vidrio = (ligera) => ({
  background: 'linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0.06))',
  border: '0.15cqw solid rgba(255,255,255,0.24)',
  boxShadow: 'inset 0 0.15cqw 0 rgba(255,255,255,0.22), 0 1.5cqw 4cqw rgba(0,0,0,0.18)',
  ...(ligera ? null : { backdropFilter: 'blur(2.6cqw)', WebkitBackdropFilter: 'blur(2.6cqw)' }),
});
const tarjetaVidrio = (ligera) => ({ flex: 1, display: 'flex', alignItems: 'center', gap: '2.2cqw', borderRadius: '3.6cqw', padding: '1.8cqw', ...vidrio(ligera) });
const cuadroQR = { width: '12.4cqw', height: '12.4cqw', flex: 'none', padding: '0.7cqw', background: '#fff', borderRadius: '2cqw', boxSizing: 'border-box' };

const precioTexto = (n) => {
  const v = Number(n) || 0;
  return '$' + v.toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
};

const videoDe = (p) => p.video_url || (p.variantes || []).find((v) => v.video_url)?.video_url || null;

const fotosDe = (p) => {
  const todas = [p.imagen_url, ...(Array.isArray(p.galeria) ? p.galeria : [])].filter(Boolean);
  // Solo la principal, para que pasen más productos en cada vuelta.
  return todas.slice(0, 1);
};

// QR en SVG: nítido a cualquier tamaño (en la TV se ve perfecto).
function QR({ texto, color = C.tinta }) {
  const ruta = useMemo(() => {
    try {
      const { size, data } = crearMatrizQR(texto, { errorCorrectionLevel: 'M' }).modules;
      let d = '';
      for (let f = 0; f < size; f++) for (let c = 0; c < size; c++) if (data[f * size + c]) d += `M${c} ${f}h1v1h-1z`;
      return { d, size };
    } catch { return null; }
  }, [texto]);
  if (!ruta) return null;
  return (
    <svg viewBox={`-2 -2 ${ruta.size + 4} ${ruta.size + 4}`} style={{ width: '100%', height: '100%', display: 'block', background: '#fff', borderRadius: '6%' }} shapeRendering="crispEdges">
      <path d={ruta.d} fill={color} />
    </svg>
  );
}

// Logo en letras solas (sin la mascota: ella anda suelta por la pantalla).
function Logo({ ancho }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/assets/wordmark-v2.png" alt="Denog" style={{ width: ancho, height: 'auto', display: 'block' }} />;
}

// conVideo: la versión partida de /pantalla/video (publicidad arriba, YouTube
// abajo). /pantalla sola sigue a pantalla completa aunque haya video en el panel.
export default function PantallaTienda({ conVideo = false }) {
  const [productos, setProductos] = useState([]);
  const [cargado, setCargado] = useState(false);
  const [idxActual, setIdxActual] = useState(0);
  const idActualRef = useRef(null);
  const [vuelta, setVuelta] = useState(0); // reinicia el reloj cuando se repite la misma diapositiva

  // Modo ligero y giro (se leen al montar: el servidor no conoce la dirección).
  const [modo, setModo] = useState({ ligera: false, girar: null });
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const girar = ['der', 'izq'].includes(q.get('girar')) ? q.get('girar') : null;
    const ligera = !!girar || q.get('ligera') === '1' || /roku/i.test(navigator.userAgent);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ligera) setModo({ ligera, girar });
  }, []);

  // Anuncios programados en el panel. Si falla la conexión se quedan los últimos.
  const anunciosRef = useRef([]);
  const [hayAnuncios, setHayAnuncios] = useState(false);
  const [anuncio, setAnuncio] = useState(null); // el que está en pantalla ahora
  const turnoRef = useRef({ cuenta: 0, ultimas: new Map() });
  useEffect(() => {
    let vivo = true;
    const cargar = async () => {
      try {
        const res = await fetch('/api/pantalla/anuncios', { cache: 'no-store' });
        const d = await res.json();
        if (!vivo || !d.ok) return;
        // Un anuncio nuevo empieza a contar desde ahora, no desde que se prendió la TV.
        const t = turnoRef.current;
        for (const a of d.anuncios) if (!t.ultimas.has(a.id)) t.ultimas.set(a.id, t.cuenta);
        anunciosRef.current = d.anuncios;
        setHayAnuncios(d.anuncios.length > 0);
      } catch {}
    };
    cargar();
    const t = setInterval(cargar, MINUTOS_REFRESCO_ANUNCIOS * 60 * 1000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  // Video de YouTube abajo (Admin → Pantalla). null = la publicidad ocupa todo.
  const [yt, setYt] = useState(null); // { datos, sonido, clave }
  useEffect(() => {
    if (!conVideo) return;
    let vivo = true;
    const cargar = async () => {
      try {
        const res = await fetch('/api/pantalla/config', { cache: 'no-store' });
        const d = await res.json();
        if (!vivo || !d.ok) return;
        const clave = d.youtube ? JSON.stringify([d.youtube, !!d.sonido]) : null;
        setYt((antes) => ((antes?.clave || null) === clave ? antes : clave && { datos: d.youtube, sonido: !!d.sonido, clave }));
      } catch {}
    };
    cargar();
    const t = setInterval(cargar, MINUTOS_REFRESCO_ANUNCIOS * 60 * 1000);
    return () => { vivo = false; clearInterval(t); };
  }, [conVideo]);

  // Sonido: el navegador no deja que un video arranque sonando solo. Si Chrome
  // ya lo permite para denog.mx, suena de una vez; si no, sale el botón
  // "Activar sonido" y basta un clic (o cualquier tecla) en cualquier parte.
  // Desde ahí sigue sonando entre canción y canción.
  const [sonidoActivo, setSonidoActivo] = useState(false);
  const quiereSonido = !!yt?.sonido;
  useEffect(() => {
    if (!quiereSonido || sonidoActivo) return;
    let vivo = true;
    const activar = () => { if (vivo) setSonidoActivo(true); };
    // Prueba con un audio en silencio: si suena sin que nadie toque, ya se puede.
    try {
      const n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true);
      v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      const url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
      const prueba = new Audio(url);
      prueba.play().then(activar, () => {}).finally(() => URL.revokeObjectURL(url));
    } catch {}
    window.addEventListener('pointerdown', activar);
    window.addEventListener('keydown', activar);
    return () => { vivo = false; window.removeEventListener('pointerdown', activar); window.removeEventListener('keydown', activar); };
  }, [quiereSonido, sonidoActivo]);
  const youtube = useMemo(() => (yt ? embedYoutube(yt.datos, typeof window !== 'undefined' ? window.location.origin : '') : null), [yt]);

  // Hora de Hermosillo para la cápsula de vidrio de la pantalla con video.
  const [hora, setHora] = useState(null);
  useEffect(() => {
    if (!youtube) return;
    const fmt = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Hermosillo', hour: 'numeric', minute: '2-digit', hour12: true });
    const poner = () => {
      const partes = fmt.formatToParts(new Date());
      const de = (t) => partes.find((x) => x.type === t)?.value || '';
      setHora({ hm: `${de('hour')}:${de('minute')}`, ampm: de('dayPeriod') });
    };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    poner();
    const t = setInterval(poner, 20000);
    return () => clearInterval(t);
  }, [youtube]);
  // Prende el sonido en el mismo reproductor (sin recargar el video). Se manda
  // varias veces porque el reproductor tarda en estar listo.
  const ytRef = useRef(null);
  const subirVolumen = useCallback(() => {
    const w = ytRef.current?.contentWindow;
    if (!w) return;
    for (const [func, args] of [['unMute', []], ['setVolume', [100]], ['playVideo', []]]) {
      w.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
    }
  }, []);
  useEffect(() => {
    if (!quiereSonido || !sonidoActivo) return;
    const ts = [0, 800, 2500, 6000].map((ms) => setTimeout(subirVolumen, ms));
    return () => ts.forEach(clearTimeout);
  }, [quiereSonido, sonidoActivo, youtube, subirVolumen]);

  // Lee el catálogo ahora y cada pocos minutos.
  useEffect(() => {
    let vivo = true;
    const cargar = async () => {
      try {
        const { data } = await supabase
          .from('productos_tienda')
          .select(COLUMNAS_PUBLICAS)
          .eq('activo', true)
          .eq('mostrar_en_mercadito', true)
          .gt('stock', 0)
          .order('id', { ascending: false });
        if (vivo && Array.isArray(data)) setProductos(data);
      } catch {}
      if (vivo) setCargado(true);
    };
    cargar();
    const t = setInterval(cargar, MINUTOS_REFRESCO * 60 * 1000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  // Una diapositiva por publicación (las variantes de un artículo son una
  // sola) y, cada tantos productos, la lámina del grupo de WhatsApp.
  const slides = useMemo(() => {
    const prods = agruparPublicaciones(productos)
      .map((p) => ({ ...p, tipo: 'producto', fotos: fotosDe(p), video: videoDe(p) }))
      .filter((p) => p.fotos.length || p.video);
    if (!LINK_GRUPO_WHATSAPP || prods.length === 0) return prods;
    const out = [];
    prods.forEach((p, i) => {
      out.push(p);
      if ((i + 1) % LAMINA_CADA === 0) out.push({ tipo: 'lamina', id: `lamina-${i}` });
    });
    if (prods.length < LAMINA_CADA) out.push({ tipo: 'lamina', id: 'lamina-fin' });
    return out;
  }, [productos]);

  // Si el catálogo se refresca, seguimos en el mismo producto si todavía existe.
  useEffect(() => {
    if (slides.length === 0) return;
    const i = slides.findIndex((s) => s.id === idActualRef.current);
    if (i >= 0) setIdxActual(i);
    else setIdxActual((x) => (x >= slides.length ? 0 : x));
  }, [slides]);

  const slide = anuncio || slides[idxActual] || null;
  const esAnuncio = slide?.tipo === 'anuncio';
  const esProducto = slide?.tipo === 'producto';
  const video = esProducto ? slide.video : null;
  const fotos = esProducto ? slide.fotos : [];

  const [mascota, setMascota] = useState(null);

  // Pone el anuncio que toque, si a alguno ya le toca.
  const ponerAnuncio = () => {
    const t = turnoRef.current;
    const a = anuncioQueToca([...anunciosRef.current, ...anuncioDeTemporada()], t.cuenta, t.ultimas, undefined, slides.length === 0);
    if (!a) return false;
    anotarSalida(a, t.cuenta, t.ultimas);
    setMascota(null);
    setAnuncio({ tipo: 'anuncio', id: `anuncio-${a.id}-${t.cuenta}`, datos: a });
    return true;
  };

  const siguiente = () => {
    // Al terminar un anuncio sigue el producto que ya estaba esperando.
    // (si no hay productos, sigue de una vez otro anuncio)
    if (anuncio) {
      turnoRef.current.cuenta += slides.length ? 0 : 1;
      if (slides.length || !ponerAnuncio()) setAnuncio(null);
      return;
    }
    if (esProducto) turnoRef.current.cuenta += 1;
    ponerAnuncio();
    // La mascota no se queda encima de la lámina.
    if (slides[(idxActual + 1) % slides.length]?.tipo !== 'producto') setMascota(null);
    setIdxActual((i) => (slides.length ? (i + 1) % slides.length : 0));
  };

  // Cada tantos cambios, el producto se va rompiendo el vidrio o rasgando la
  // página (se alternan). Para probar una: /pantalla?transicion=vidrio (o rasga).
  const efectosRef = useRef(null);
  const transRef = useRef({ cuenta: 0, toca: 'vidrio', corriendo: false });
  // Sin Chapos encimados y sin tapar QR ni textos: las animaciones sueltas
  // (mascota, transición y trineo) salen solo en los productos y de una en una.
  // La lámina y los anuncios ya traen su propio Chapo en su lugar.
  const escenaRef = useRef({ tipo: null, mascota: false, trineo: false, trineoEspera: false });
  const libreParaTrineo = useCallback(() => escenaRef.current.tipo === 'producto' && !escenaRef.current.mascota && !transRef.current.corriendo, []);
  useEffect(() => { escenaRef.current.tipo = slide?.tipo ?? null; }, [slide?.tipo]);
  const ocupada = () => escenaRef.current.trineo || escenaRef.current.trineoEspera || escenaRef.current.mascota;
  const avanzar = async () => {
    // El producto espera a que el trineo termine de cruzar.
    if (escenaRef.current.trineo) { setTimeout(avanzar, 800); return; }
    if (modo.ligera || esAnuncio) return siguiente();
    const t = transRef.current;
    if (t.corriendo) { setTimeout(avanzar, 800); return; } // espera a que termine la transición
    let forzada = null;
    try { forzada = new URLSearchParams(window.location.search).get('transicion'); } catch {}
    t.cuenta += 1;
    const tipo = TRANSICIONES[forzada] ? forzada : (t.cuenta % TRANSICION_CADA === 0 ? t.toca : null);
    // Solo de producto a producto: en la lámina o un anuncio taparía el QR o el texto.
    const soloProductos = esProducto && slides[(idxActual + 1) % slides.length]?.tipo === 'producto'
      && !anuncioQueToca([...anunciosRef.current, ...anuncioDeTemporada()], turnoRef.current.cuenta + 1, turnoRef.current.ultimas);
    if (!tipo || !marcoRef.current || !efectosRef.current || !soloProductos || ocupada()) return siguiente();
    if (!forzada) t.toca = t.toca === 'vidrio' ? 'rasga' : 'vidrio';
    t.corriendo = true;
    try { await TRANSICIONES[tipo](marcoRef.current, efectosRef.current, siguiente); }
    catch { siguiente(); }
    finally { t.corriendo = false; }
  };

  useEffect(() => { idActualRef.current = slides[idxActual]?.id ?? null; }, [slides, idxActual]);

  // Mascota: cada 2 o 3 productos sale, hace una gracia y se va.
  const marcoRef = useRef(null);
  const precioRef = useRef(null);
  const qrRef = useRef(null);
  useEffect(() => { escenaRef.current.mascota = !!mascota; }, [mascota]);
  const mascotaRef = useRef({ cuenta: 0, toca: MASCOTA_CADA[0], anterior: null });
  useEffect(() => {
    if (!esProducto || mascota || modo.ligera) return;
    const m = mascotaRef.current;
    m.cuenta += 1;
    if (m.cuenta < m.toca) return;
    m.cuenta = 0;
    m.toca = MASCOTA_CADA[0] + Math.floor(Math.random() * (MASCOTA_CADA[1] - MASCOTA_CADA[0] + 1));
    const ctx = { pocas: (Number(slide.stock) || 0) <= 3, hayGrupo: !!LINK_GRUPO_WHATSAPP, hayPrecio: true, temporada: temporadaAlAire() };
    const accion = elegirAccion(ctx, m.anterior);
    if (!accion) return;
    m.anterior = accion.id;
    // Espera a que el precio termine de entrar para medir dónde quedó.
    // (si hay una transición con el perrito en curso, esta vez no sale)
    const t = setTimeout(() => {
      if (transRef.current.corriendo || ocupada()) return;
      escenaRef.current.mascota = true;
      setMascota({ ...accion, clave: Date.now() });
    }, 1400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide?.id]);

  // Avance: fotos una por una y luego el siguiente producto; video al
  // terminar (o al tope); la lámina por tiempo.
  useEffect(() => {
    if (!slide) {
      // Sin productos: los anuncios salen solos, uno tras otro.
      if (!cargado || !hayAnuncios) return;
      const t = setTimeout(() => { turnoRef.current.cuenta += 1; if (!ponerAnuncio()) setVuelta((v) => v + 1); }, 1500);
      return () => clearTimeout(t);
    }
    let ms;
    let accion = avanzar;
    if (esAnuncio) {
      ms = (slide.datos.tipo === 'video' ? MAX_SEGUNDOS_VIDEO_ANUNCIO : slide.datos.duracion_seg) * 1000;
      const reloj = setTimeout(avanzar, ms);
      return () => clearTimeout(reloj);
    }
    if (slide.tipo === 'lamina') ms = SEGUNDOS_LAMINA * 1000;
    else if (video) ms = MAX_SEGUNDOS_VIDEO * 1000;
    else {
      ms = SEGUNDOS_POR_PRODUCTO * 1000;
    }
    if (slides.length <= 1) {
      // un solo producto: se repite, y entre vuelta y vuelta los anuncios
      accion = () => { turnoRef.current.cuenta += 1; if (!ponerAnuncio()) setVuelta((v) => v + 1); };
    }
    const t = setTimeout(accion, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide?.id, video, slides.length, vuelta, cargado, hayAnuncios]);

  // Que la pantalla no se apague ni se active el protector.
  useEffect(() => {
    let lock = null;
    const pedir = async () => {
      try { if ('wakeLock' in navigator) lock = await navigator.wakeLock.request('screen'); } catch {}
    };
    pedir();
    const vuelve = () => { if (document.visibilityState === 'visible') pedir(); };
    document.addEventListener('visibilitychange', vuelve);
    return () => { document.removeEventListener('visibilitychange', vuelve); try { lock?.release(); } catch {} };
  }, []);

  const sig = slides.length > 1 ? slides[(idxActual + 1) % slides.length] : null;
  const pocas = esProducto && (Number(slide.stock) || 0) <= 3;
  const fondo = esProducto ? (fotos[0] || null) : null;
  const palabras = esProducto ? String(slide.nombre || '').split(/\s+/).filter(Boolean) : [];
  // Girada, lo ancho de la TV es lo alto de la pantalla.
  const alto = modo.girar ? '100vw' : '100vh';
  const ancho = modo.girar ? 'min(100vh, calc(100vw * 9 / 16))' : 'min(100vw, calc(100vh * 9 / 16))';
  const giro = modo.girar
    ? { position: 'absolute', top: '50%', left: '50%', transform: `translate(-50%, -50%) rotate(${modo.girar === 'der' ? 90 : -90}deg)` }
    : { position: 'relative' };
  const cinta = FRASES_CINTA.join('   ✦   ') + '   ✦   ';

  return (
    <div style={{ background: '#000', minHeight: '100vh', display: 'flex', justifyContent: 'center', cursor: 'none', ...(modo.girar ? { position: 'fixed', inset: 0, overflow: 'hidden' } : null) }}>
      <style>{`
        @keyframes pn-entra { from { opacity: 0; transform: translateY(3cqw) scale(0.98); } to { opacity: 1; transform: none; } }
        @keyframes pn-palabra { from { opacity: 0; transform: translateY(4cqw); } to { opacity: 1; transform: none; } }
        @keyframes pn-zoom { from { transform: scale(1.0); } to { transform: scale(1.09); } }
        @keyframes pn-sello { 0% { opacity: 0; transform: rotate(-4deg) scale(0.4); } 60% { opacity: 1; transform: rotate(-4deg) scale(1.08); } 100% { opacity: 1; transform: rotate(-4deg) scale(1); } }
        @keyframes pn-brillo { 0%, 55% { transform: translateX(-130%) skewX(-20deg); } 85%, 100% { transform: translateX(260%) skewX(-20deg); } }
        @keyframes pn-pulso { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
        @keyframes pn-cinta { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes pn-flota { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1.2cqw); } }
        @keyframes pn-mascota-entra { 0% { opacity: 0; transform: translateY(12%) scale(0.5, 0.3); } 60% { opacity: 1; transform: translateY(-4%) scale(0.95, 1.12); } 100% { opacity: 1; transform: none; } }
        @keyframes pn-mascota-sale { 0% { transform: none; } 35% { transform: scale(1.1, 0.85); } 100% { opacity: 0; transform: translateY(10%) scale(0.4, 0.2); } }
        @keyframes pn-gira { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
        @keyframes pn-vivo { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
        .pn-marco { container-type: inline-size; }
        .pn-copia, .pn-copia * { animation-delay: -60s !important; animation-play-state: paused !important; transition: none !important; }
      `}</style>

      {/* Con video de YouTube la pantalla se parte: publicidad arriba, video abajo */}
      <div style={youtube ? { ...giro, flex: 'none', height: alto, width: ancho, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: C.tinta } : { display: 'contents' }}>
      <div
        className="pn-marco"
        ref={marcoRef}
        style={{
          ...(youtube ? { position: 'relative', flex: 1, minHeight: 0, width: '100%' } : { ...giro, flex: 'none', height: alto, width: ancho }),
          overflow: 'hidden',
          background: youtube ? NOCHE : `linear-gradient(180deg, ${C.blanco} 0%, ${C.crema} 100%)`,
          fontFamily: 'var(--font-baloo2), var(--font-poppins), sans-serif',
          color: youtube ? C.blanco : C.tinta, display: 'flex', flexDirection: 'column',
        }}
      >
        {/* Fondo: la misma foto del producto, difuminada — cada producto pinta la pantalla de su color */}
        {fondo && !modo.ligera && !youtube && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={fondo} data-fondo="" src={fondo} alt="" style={{ position: 'absolute', inset: '-10%', width: '120%', height: '120%', objectFit: 'cover', filter: 'blur(9cqw) saturate(1.2)', opacity: 0.3, transition: 'opacity 1s', animation: 'pn-entra 1.2s ease-out both' }} />
        )}
        {!youtube && <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.55) 55%, rgba(249,234,229,0.92) 100%)` }} />}

        {youtube ? (
          /* Encabezado con video: cápsula de vidrio con el logo flotando, la hora y "en tienda" */
          <div style={{ position: 'relative', margin: '3.4cqw 3.7cqw 0', padding: '1.4cqw 4.6cqw 1.4cqw 4cqw', borderRadius: '99cqw', display: 'flex', alignItems: 'center', justifyContent: 'space-between', ...vidrio(modo.ligera) }}>
            <div style={{ animation: 'pn-flota 6s ease-in-out infinite' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/wordmark-v2.png" alt="Denog" style={{ height: '11cqw', width: 'auto', display: 'block', filter: 'brightness(0) invert(1) drop-shadow(0 0.6cqw 1.6cqw rgba(0,0,0,0.25))' }} />
            </div>
            <div style={{ textAlign: 'right', fontFamily: 'var(--font-poppins), sans-serif', lineHeight: 1 }}>
              <div style={{ fontSize: '4.6cqw', fontWeight: 600, letterSpacing: '-0.05cqw' }}>
                {hora?.hm || ''}<span style={{ fontSize: '2cqw', fontWeight: 500, marginLeft: '0.8cqw', opacity: 0.75 }}>{hora?.ampm || ''}</span>
              </div>
              <div style={{ marginTop: '1.3cqw', fontSize: '1.75cqw', fontWeight: 600, letterSpacing: '0.26cqw', opacity: 0.75, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '1.4cqw' }}>
                <span style={{ width: '1.4cqw', height: '1.4cqw', borderRadius: '50%', background: C.rosa, boxShadow: `0 0 1.6cqw ${C.rosaFuerte}`, animation: 'pn-vivo 2.4s ease-in-out infinite' }} />
                EN TIENDA · HERMOSILLO
              </div>
            </div>
          </div>
        ) : (
        /* Encabezado: logo grande sobre blanco */
        <div style={{ position: 'relative', background: C.blanco, borderRadius: '0 0 6cqw 6cqw', padding: '2cqw 0 1.6cqw', display: 'flex', justifyContent: 'center', boxShadow: '0 1.5cqw 5cqw rgba(70,109,155,0.18)', borderBottom: `0.6cqw solid ${C.rosa}` }}>
          <div style={{ animation: 'pn-flota 6s ease-in-out infinite' }}><Logo ancho="21cqw" /></div>
        </div>
        )}

        {esAnuncio ? (
          <div style={{ position: 'absolute', inset: 0, zIndex: 15 }}>
            <Anuncio key={slide.id} anuncio={slide.datos} ligera={modo.ligera} compacta={!!youtube} onFin={avanzar} onError={() => setTimeout(siguiente, 800)} />
          </div>
        ) : !slide ? (
          <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4cqw', textAlign: 'center' }}>
            <div style={{ fontSize: '7cqw', fontWeight: 700 }}>{cargado ? 'Pronto, nuevos productos' : 'Cargando…'}</div>
            <div style={{ fontSize: '4.5cqw', color: youtube ? C.cielo : C.marino }}>denog.mx</div>
          </div>
        ) : slide.tipo === 'lamina' ? (
          /* Lámina: únete al grupo de WhatsApp */
          <div key={slide.id} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3cqw', padding: '3cqw 6cqw 0', textAlign: 'center', animation: 'pn-entra 0.9s ease-out both' }}>
            <div style={{ fontSize: '8.6cqw', fontWeight: 800, lineHeight: 1.05 }}>Únete a nuestro<br />grupo de <span style={{ color: youtube ? C.rosaFuerte : C.vino }}>WhatsApp</span></div>
            <div style={{ fontSize: '4.6cqw', color: youtube ? C.cielo : C.marino }}>Novedades y ofertas antes que nadie</div>
            <div style={{ width: youtube ? '40cqw' : '56cqw', height: youtube ? '40cqw' : '56cqw', padding: '3cqw', background: '#fff', borderRadius: '6cqw', boxShadow: `0 0 0 1.5cqw ${C.rosaFuerte}`, animation: 'pn-pulso 2.4s ease-in-out infinite' }}>
              <QR texto={LINK_GRUPO_WHATSAPP} />
            </div>
            <div style={{ fontSize: '5.2cqw', fontWeight: 700 }}>📱 Abre tu cámara y escanéame</div>
            <Chapo animacion="saludar" clip={temporadaAlAire()?.clip} ligera={modo.ligera} alto={youtube ? 24 : 40} />
          </div>
        ) : (
          <div key={slide.id} style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {/* Foto(s) o video */}
            <div style={{ flex: 1, margin: youtube ? '3.2cqw 3.7cqw 0' : '4cqw 4cqw 0', position: 'relative', minHeight: 0, animation: 'pn-entra 0.9s ease-out both' }}>
              {youtube && (
                <div style={{ position: 'absolute', inset: 0, borderRadius: '5.5cqw', overflow: 'hidden', background: `linear-gradient(135deg, ${C.cielo}, ${C.azul}, ${C.rosaFuerte}, ${C.rosa})`, boxShadow: '0 0 4cqw rgba(239,143,175,0.30), 0 0 7cqw rgba(138,172,221,0.22)' }}>
                  <div data-sin-copia="" style={{ position: 'absolute', left: '50%', top: '50%', width: '170%', aspectRatio: '1 / 1', transform: 'translate(-50%, -50%)', background: `conic-gradient(from 0deg, ${C.cielo}, ${C.azul}, ${C.rosaFuerte}, ${C.rosa}, ${C.cielo})`, animation: modo.ligera ? 'none' : 'pn-gira 14s linear infinite' }} />
                </div>
              )}
              <div style={{ position: 'absolute', inset: youtube ? '0.35cqw' : 0, borderRadius: youtube ? '5.2cqw' : '6cqw', overflow: 'hidden', background: C.blanco, boxShadow: youtube ? 'none' : '0 2cqw 7cqw rgba(70,109,155,0.22)' }}>
                {video ? (
                  <video
                    key={video}
                    src={video}
                    poster={fotos[0] || undefined}
                    autoPlay muted playsInline
                    onEnded={avanzar}
                    onError={() => setTimeout(siguiente, 800)}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', background: '#000' }}
                  />
                ) : (
                  fotos.map((f) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={f}
                      src={f}
                      alt={slide.nombre}
                      style={{
                        position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', padding: '3cqw', boxSizing: 'border-box',
                        animation: `pn-zoom ${SEGUNDOS_POR_PRODUCTO + 1}s ease-out both`,
                      }}
                    />
                  ))
                )}
              </div>

              {/* Categoría y últimas piezas */}
              {!youtube && slide.categoria && (
                <div style={{ position: 'absolute', top: '3.5cqw', left: '3.5cqw', background: C.marino, color: C.blanco, borderRadius: '10cqw', padding: '1.3cqw 3.6cqw', fontSize: '3.8cqw', fontWeight: 600 }}>
                  {emojiPara(slide.categoria)} {slide.categoria}
                </div>
              )}
              {!youtube && pocas && (
                <div style={{ position: 'absolute', top: '3.5cqw', right: '3.5cqw', background: C.vino, color: C.blanco, borderRadius: '10cqw', padding: '1.3cqw 3.6cqw', fontSize: '3.8cqw', fontWeight: 700, animation: 'pn-pulso 1.6s ease-in-out infinite' }}>
                  ¡Últimas piezas!
                </div>
              )}

              {/* Precio tipo etiqueta, montado sobre la esquina de la foto. Con video
                  va en la esquina de abajo de la foto (sin nombre) y la marca dice dónde se para el perrito. */}
              {youtube ? (
                <>
                  <div ref={precioRef} style={{ position: 'absolute', right: 0, bottom: '-6cqw', width: 0, height: 0 }} />
                  <div style={{ position: 'absolute', right: '3.4cqw', bottom: '3.4cqw', overflow: 'hidden', background: `linear-gradient(135deg, ${C.vino}, ${VINO_HONDO})`, color: C.blanco, borderRadius: '3.7cqw', padding: '1.4cqw 4.5cqw 0.6cqw', boxShadow: '0 1.5cqw 4cqw rgba(22,40,59,0.35)', border: `0.6cqw solid ${C.blanco}`, textAlign: 'center', animation: 'pn-sello 0.8s 0.35s cubic-bezier(.2,.9,.3,1.3) both' }}>
                    {slide.precioVaria && <div style={{ fontSize: '3.2cqw', fontWeight: 600, lineHeight: 1, color: C.rosa }}>desde</div>}
                    <div style={{ fontSize: '11cqw', fontWeight: 800, lineHeight: 1 }}>{precioTexto(slide.precio_venta)}</div>
                    <span style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '35%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)', animation: 'pn-brillo 3.2s ease-in-out infinite' }} />
                  </div>
                </>
              ) : (
              <div ref={precioRef} style={{ position: 'absolute', right: '-1cqw', bottom: '-6cqw', animation: 'pn-sello 0.8s 0.35s cubic-bezier(.2,.9,.3,1.3) both' }}>
                <div style={{ position: 'relative', overflow: 'hidden', background: C.vino, color: C.blanco, borderRadius: '4cqw', padding: '1.6cqw 5cqw 0.8cqw', boxShadow: '0 2cqw 5cqw rgba(173,77,114,0.35)', border: `0.8cqw solid ${C.blanco}` }}>
                  {slide.precioVaria && <div style={{ fontSize: '3.8cqw', fontWeight: 600, lineHeight: 1, color: C.rosa }}>desde</div>}
                  <div style={{ fontSize: youtube ? '12cqw' : '15cqw', fontWeight: 800, lineHeight: 1 }}>{precioTexto(slide.precio_venta)}</div>
                  <span style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '35%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)', animation: 'pn-brillo 3.2s ease-in-out infinite' }} />
                </div>
              </div>
              )}
            </div>

            {/* Nombre, palabra por palabra (con video no sale: la foto ocupa ese espacio) */}
            {!youtube && (
            <div style={{ padding: '8cqw 6cqw 0', minHeight: '17cqw' }}>
              <div style={{ fontSize: '6.6cqw', fontWeight: 700, lineHeight: 1.15, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {palabras.map((w, i) => (
                  <span key={i} style={{ display: 'inline-block', marginRight: '1.6cqw', animation: `pn-palabra 0.6s ${0.5 + i * 0.08}s ease-out both` }}>{w}</span>
                ))}
              </div>
            </div>
            )}
          </div>
        )}

        {/* QRs fijos: grupo de WhatsApp y sitio web (en la lámina ya está el grande) */}
        {slide?.tipo !== 'lamina' && !esAnuncio && <div ref={qrRef} style={{ position: 'relative', display: 'flex', gap: youtube ? '1.9cqw' : '4cqw', padding: youtube ? '2.8cqw 3.7cqw 2.6cqw' : '4cqw 6cqw 3.5cqw' }}>
          {LINK_GRUPO_WHATSAPP && (
            <div style={youtube ? tarjetaVidrio(modo.ligera) : { flex: 1, display: 'flex', alignItems: 'center', gap: '3cqw', background: C.blanco, border: `0.5cqw solid ${C.cielo}`, borderRadius: '4cqw', padding: '2.5cqw' }}>
              <div style={youtube ? cuadroQR : { width: '16cqw', height: '16cqw', flex: 'none' }}><QR texto={LINK_GRUPO_WHATSAPP} /></div>
              {youtube
                ? <div style={{ lineHeight: 1.25 }}><div style={{ fontSize: '3.4cqw', fontWeight: 700 }}>Únete al grupo</div><div style={{ fontSize: '2.4cqw', opacity: 0.72, fontFamily: 'var(--font-poppins), sans-serif' }}>de WhatsApp</div></div>
                : <div style={{ fontSize: '3.5cqw', lineHeight: 1.2 }}><b style={{ color: C.vino }}>Únete al grupo</b><br />de WhatsApp</div>}
            </div>
          )}
          <div style={youtube ? tarjetaVidrio(modo.ligera) : { flex: 1, display: 'flex', alignItems: 'center', gap: '3cqw', background: C.blanco, border: `0.5cqw solid ${C.cielo}`, borderRadius: '4cqw', padding: '2.5cqw' }}>
            <div style={youtube ? cuadroQR : { width: '16cqw', height: '16cqw', flex: 'none' }}><QR texto={LINK_SITIO} /></div>
            {youtube
              ? <div style={{ lineHeight: 1.25 }}><div style={{ fontSize: '3.4cqw', fontWeight: 700 }}>Compra en línea</div><div style={{ fontSize: '2.4cqw', opacity: 0.72, fontFamily: 'var(--font-poppins), sans-serif' }}>denog.mx</div></div>
              : <div style={{ fontSize: '3.5cqw', lineHeight: 1.2 }}><b style={{ color: C.marino }}>Compra en línea</b><br />denog.mx</div>}
          </div>
        </div>}

        {/* Cinta corriendo */}
        <div style={{ position: 'relative', background: youtube ? 'rgba(0,0,0,0.28)' : C.marino, borderTop: youtube ? '0.15cqw solid rgba(255,255,255,0.14)' : 'none', padding: '1.8cqw 0', overflow: 'hidden', whiteSpace: 'nowrap' }}>
          <div style={{ display: 'inline-block', animation: 'pn-cinta 28s linear infinite', fontSize: youtube ? '3.1cqw' : '4cqw', fontWeight: youtube ? 600 : 700, color: C.blanco }}>
            {youtube
              ? [0, 1].map((k) => <span key={k}>{FRASES_CINTA.map((f, i) => <span key={i}>{f}<span style={{ color: C.rosaFuerte, margin: '0 2.6cqw' }}>•</span></span>)}</span>)
              : <><span>{cinta}</span><span>{cinta}</span></>}
          </div>
        </div>

        {/* Aquí se pintan el vidrio que se estrella y la página que se rasga */}
        <div ref={efectosRef} data-efectos="" style={{ position: 'absolute', inset: 0, zIndex: 25, pointerEvents: 'none' }} />

        {/* El trineo de la temporada, cruzando de lado a lado */}
        {temporadaAlAire()?.trineo && <Trineo clip={temporadaAlAire().trineo} escena={escenaRef} puede={libreParaTrineo} />}

        {/* La mascota, suelta por toda la pantalla */}
        {mascota && (
          <Mascota key={mascota.clave} accion={mascota} marcoRef={marcoRef} precioRef={precioRef} qrRef={qrRef} escala={youtube ? 0.75 : 1} onFin={() => setMascota(null)} />
        )}

        {/* Precarga de las fotos del siguiente producto */}
        {sig?.tipo === 'producto' && sig.fotos.map((f) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={f} src={f} alt="" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
        ))}
      </div>
      {youtube && (
        <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', flex: 'none', background: '#000' }}>
          <iframe
            ref={ytRef}
            key={youtube}
            src={youtube}
            onLoad={() => { if (quiereSonido && sonidoActivo) [500, 2000].forEach((ms) => setTimeout(subirVolumen, ms)); }}
            title="Video"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
          />
          {quiereSonido && !sonidoActivo && (
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: '8%', display: 'flex', justifyContent: 'center' }}>
            <button type="button" onClick={() => setSonidoActivo(true)}
              style={{ background: C.vino, color: C.blanco, border: `0.4vh solid ${C.blanco}`, borderRadius: '99px', padding: '1.4vh 3.2vh', fontSize: '2.4vh', fontWeight: 800, fontFamily: 'var(--font-baloo2), var(--font-poppins), sans-serif', cursor: 'pointer', boxShadow: '0 1vh 3vh rgba(0,0,0,0.35)', animation: 'pn-pulso 1.6s ease-in-out infinite' }}>
              🔊 Activar sonido
            </button>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
