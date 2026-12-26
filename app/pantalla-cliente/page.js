'use client';

// Pantalla del cliente: tablet en el mostrador, mirando al cliente. Muestra en
// vivo lo que el cajero va cargando en el punto de venta (artículos con foto,
// precio, lo ya pagado y el total). Sin venta, queda en reposo con el logo.
//
// Cómo se vincula: esta página inventa un código (se guarda en la tablet) y lo
// enseña. El cajero lo escribe una vez en "📺 Pantalla del cliente" de su
// punto de venta. Todo viaja por Supabase Realtime (broadcast) con el código
// como nombre del canal: no pasa por nuestro servidor. Ver
// lib/pantallaCliente/estado.js.
//
//   /pantalla-cliente?nuevo=1  → inventa un código nuevo (hay que volver a vincular)

import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { CLAVE_CODIGO_TABLET, nombreCanal, nuevoCodigo } from '../../lib/pantallaCliente/estado';

// Colores de marca de Denog (los mismos de lib/ticket/paletas.js y /pantalla).
const C = { blanco: '#ffffff', crema: '#f9eae5', rosa: '#fcc3c3', rosaFuerte: '#ef8faf', vino: '#ad4d72', cielo: '#bdecff', azul: '#8aacdd', marino: '#466d9b', tinta: '#16283b' };

const SEGUNDOS_SIN_CAJERO = 40; // sin noticias del punto de venta → reposo
const SEGUNDOS_GRACIAS = 8;
const FRASES = ['Pedidos de USA cada 15 días', 'Compra en línea en denog.mx', 'Pregunta por los artículos de la tienda', '¡Gracias por tu preferencia!'];
const VINCULADA = 'pantallaClienteVinculada';

const precio = (n) => {
  const v = Number(n) || 0;
  return '$' + v.toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
};

function Foto({ url, tam }) {
  const [mal, setMal] = useState(false);
  const caja = { flex: 'none', width: tam, height: tam, borderRadius: 14, background: C.crema, border: `2px solid ${C.rosa}`, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: tam * 0.45 };
  if (!url || mal) return <div style={caja}>🛍️</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <div style={caja}><img src={url} alt="" onError={() => setMal(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>;
}

export default function PantallaCliente() {
  const [codigo, setCodigo] = useState(null);
  const [estado, setEstado] = useState(null);
  const [vinculada, setVinculada] = useState(false);
  const [graciasHasta, setGraciasHasta] = useState(0);
  const [ahora, setAhora] = useState(0);
  const [frase, setFrase] = useState(0);
  const ultimoRef = useRef(0);
  const graciasRef = useRef(false);
  const listaRef = useRef(null);

  // Código de esta tablet.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    let c = localStorage.getItem(CLAVE_CODIGO_TABLET);
    if (!c || q.get('nuevo') === '1') {
      c = nuevoCodigo();
      localStorage.setItem(CLAVE_CODIGO_TABLET, c);
      localStorage.removeItem(VINCULADA);
    }
    /* eslint-disable react-hooks/set-state-in-effect */
    setCodigo(c);
    setVinculada(localStorage.getItem(VINCULADA) === '1');
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Escuchar al punto de venta.
  useEffect(() => {
    if (!codigo) return;
    const canal = supabase.channel(nombreCanal(codigo), { config: { broadcast: { self: false } } });
    canal.on('broadcast', { event: 'estado' }, ({ payload }) => {
      ultimoRef.current = Date.now();
      const e = payload?.estado ?? null;
      if (!localStorage.getItem(VINCULADA)) { localStorage.setItem(VINCULADA, '1'); setVinculada(true); }
      if (e?.gracias) {
        if (!graciasRef.current) setGraciasHasta(Date.now() + SEGUNDOS_GRACIAS * 1000);
        graciasRef.current = true;
        setEstado(null);
        return;
      }
      graciasRef.current = false;
      if (e) setGraciasHasta(0);
      setEstado(e);
    });
    const pedir = () => { try { canal.send({ type: 'broadcast', event: 'pedir', payload: {} }); } catch {} };
    canal.subscribe((st) => { if (st === 'SUBSCRIBED') pedir(); });
    // Al volver de segundo plano (pantalla apagada), pedir de nuevo.
    const alVolver = () => { if (document.visibilityState === 'visible') pedir(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { document.removeEventListener('visibilitychange', alVolver); supabase.removeChannel(canal); };
  }, [codigo]);

  // Reloj: frases del reposo y caducidad si el cajero se fue.
  useEffect(() => {
    const t = setInterval(() => {
      setAhora(Date.now());
      if (ultimoRef.current && Date.now() - ultimoRef.current > SEGUNDOS_SIN_CAJERO * 1000) setEstado(null);
    }, 1000);
    const f = setInterval(() => setFrase((n) => (n + 1) % FRASES.length), 6000);
    return () => { clearInterval(t); clearInterval(f); };
  }, []);

  // Que la tablet no se apague (donde el navegador lo permite).
  useEffect(() => {
    let bloqueo = null;
    const pedirBloqueo = async () => {
      try { if ('wakeLock' in navigator && document.visibilityState === 'visible') bloqueo = await navigator.wakeLock.request('screen'); } catch {}
    };
    pedirBloqueo();
    document.addEventListener('visibilitychange', pedirBloqueo);
    return () => { document.removeEventListener('visibilitychange', pedirBloqueo); try { bloqueo?.release(); } catch {} };
  }, []);

  // El último artículo agregado siempre a la vista.
  const cuantasLineas = estado?.articulos?.length || 0;
  useEffect(() => {
    const el = listaRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [cuantasLineas]);

  const pantallaCompleta = () => {
    const el = document.documentElement;
    try { (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); } catch {}
  };

  const fondo = { position: 'fixed', inset: 0, background: `linear-gradient(160deg, ${C.blanco} 0%, ${C.crema} 100%)`, color: C.tinta, fontFamily: 'var(--font-baloo2), var(--font-poppins), system-ui, sans-serif', overflow: 'hidden', userSelect: 'none' };
  const mostrarGracias = !estado && graciasHasta > ahora;

  // ─── Venta en curso ───────────────────────────────────────────────────
  if (estado) {
    const { cliente, articulos = [], cuantos = 0, subtotal = 0, ajustes = [], total = 0, cobrando, recibido = 0, cambio = 0 } = estado;
    return (
      <main style={{ ...fondo, display: 'flex', flexDirection: 'column' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 26px', background: C.blanco, borderBottom: `3px solid ${C.rosa}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/wordmark-v2.png" alt="Denog" style={{ height: 54, width: 'auto' }} />
          <div style={{ fontSize: 'clamp(22px, 3.2vw, 34px)', fontWeight: 800, color: C.marino }}>
            {cliente ? `¡Hola, ${cliente}!` : '¡Hola!'}
          </div>
        </header>

        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexWrap: 'wrap', gap: 20, padding: 20 }}>
          <section ref={listaRef} style={{ flex: '1 1 420px', minHeight: 0, maxHeight: '100%', overflowY: 'auto', background: C.blanco, borderRadius: 22, border: `2px solid ${C.cielo}`, padding: '8px 18px' }}>
            {articulos.length === 0 && (
              <div style={{ padding: 30, textAlign: 'center', color: C.azul, fontSize: 22 }}>Preparando tu cuenta…</div>
            )}
            {articulos.map((a, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', borderBottom: i < articulos.length - 1 ? `1px dashed ${C.rosa}` : 'none' }}>
                <Foto url={a.foto} tam={68} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{a.nombre}</div>
                  {a.cantidad > 1 && <div style={{ fontSize: 15, color: C.marino }}>{a.cantidad} × {precio(a.importe / a.cantidad)}</div>}
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: C.tinta, fontVariantNumeric: 'tabular-nums' }}>{precio(a.importe)}</div>
              </div>
            ))}
          </section>

          <aside style={{ flex: '0 1 340px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: C.blanco, borderRadius: 22, border: `2px solid ${C.rosa}`, padding: '18px 22px', fontSize: 19 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <span>{cuantos === 1 ? '1 artículo' : `${cuantos} artículos`}</span>
                <b style={{ fontVariantNumeric: 'tabular-nums' }}>{precio(subtotal)}</b>
              </div>
              {ajustes.map((x, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0', color: x.monto < 0 ? C.vino : C.marino }}>
                  <span>{x.texto}</span>
                  <b style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{x.monto < 0 ? '−' : '+'}{precio(Math.abs(x.monto))}</b>
                </div>
              ))}
            </div>

            <div style={{ background: C.marino, color: C.blanco, borderRadius: 22, padding: '18px 22px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, opacity: 0.9 }}>{total > 0 ? 'Total a pagar' : 'Total'}</div>
              <div style={{ fontSize: 'clamp(44px, 7vw, 68px)', fontWeight: 800, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums' }}>{precio(total)}</div>
              {total === 0 && articulos.length > 0 && <div style={{ fontSize: 17, marginTop: 4, color: C.cielo }}>Ya está pagado ✓</div>}
            </div>

            {cobrando && recibido > 0 && (
              <div style={{ background: C.cielo, borderRadius: 22, padding: '14px 22px', fontSize: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Recibido</span><b>{precio(recibido)}</b></div>
                {cambio > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, color: C.tinta }}><span>Tu cambio</span><b>{precio(cambio)}</b></div>}
              </div>
            )}
          </aside>
        </div>
      </main>
    );
  }

  // ─── Gracias / reposo ─────────────────────────────────────────────────
  return (
    <main onClick={pantallaCompleta} style={{ ...fondo, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 24 }}>
      <div style={{ position: 'absolute', top: -120, right: -120, width: 360, height: 360, borderRadius: '50%', background: C.rosa, opacity: 0.35 }} />
      <div style={{ position: 'absolute', bottom: -140, left: -140, width: 400, height: 400, borderRadius: '50%', background: C.cielo, opacity: 0.45 }} />

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/logodenog.png" alt="Denog" style={{ width: 'min(46vh, 60vw)', height: 'auto', position: 'relative' }} />

      {mostrarGracias ? (
        <div style={{ position: 'relative', marginTop: 10 }}>
          <div style={{ fontSize: 'clamp(40px, 7vw, 72px)', fontWeight: 800, color: C.vino, lineHeight: 1.1 }}>¡Gracias por tu compra!</div>
          <div style={{ fontSize: 24, color: C.marino, marginTop: 8 }}>Te esperamos pronto 💗</div>
        </div>
      ) : vinculada ? (
        <div key={frase} style={{ position: 'relative', marginTop: 10, fontSize: 'clamp(26px, 4vw, 40px)', fontWeight: 700, color: C.marino, animation: 'pcAparecer 0.8s ease' }}>
          {FRASES[frase]}
        </div>
      ) : (
        <div style={{ position: 'relative', marginTop: 6, background: C.blanco, border: `3px solid ${C.rosa}`, borderRadius: 24, padding: '20px 34px', maxWidth: 560 }}>
          <div style={{ fontSize: 20, color: C.marino }}>Código de esta pantalla</div>
          <div style={{ fontSize: 'clamp(48px, 9vw, 80px)', fontWeight: 800, letterSpacing: 8, color: C.tinta, lineHeight: 1.1 }}>{codigo || '······'}</div>
          <div style={{ fontSize: 17, color: C.tinta, marginTop: 8 }}>En el punto de venta toca <b>📺 Pantalla del cliente</b> y escribe este código.</div>
        </div>
      )}

      {vinculada && codigo && (
        <div style={{ position: 'absolute', bottom: 10, right: 16, fontSize: 13, color: C.azul, letterSpacing: 2 }}>{codigo}</div>
      )}
      <style>{`@keyframes pcAparecer { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }`}</style>
    </main>
  );
}
