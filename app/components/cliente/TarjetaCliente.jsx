'use client';

import { useState, useEffect } from 'react';

// En celular: la tarjeta ocupa toda la pantalla, como cualquier página web
// móvil normal. En computadora: se ve como una tarjeta de vidrio centrada
// sobre el fondo crema de la portada, para que no parezca una página móvil
// rota estirada a lo ancho.
export default function TarjetaCliente({ children, maxWidth = 480, plano = false }) {
  const [esEscritorio, setEsEscritorio] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)');
    setEsEscritorio(mq.matches);
    const handler = (e) => setEsEscritorio(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return (
    <div style={{
      minHeight: '100vh',
      background: 'radial-gradient(60% 50% at 8% 4%, rgba(63,95,154,0.14), transparent 70%), radial-gradient(55% 45% at 96% 100%, rgba(193,85,58,0.16), transparent 70%), linear-gradient(175deg,#fdfaf5 0,#fbf8f3 40%,#f5ecdf 100%)',
      backgroundAttachment: 'fixed',
      display: 'flex', justifyContent: 'center',
      padding: plano ? (esEscritorio ? '22px 76px 40px 22px' : '12px 12px 24px') : (esEscritorio ? '40px 16px' : 0),
      fontFamily: 'var(--font-poppins)',
    }}>
      <div style={plano ? { width: '100%', maxWidth, minHeight: '100vh' } : {
        width: '100%', maxWidth,
        background: esEscritorio ? 'rgba(255,255,255,0.62)' : 'transparent',
        backdropFilter: esEscritorio ? 'blur(16px)' : 'none',
        WebkitBackdropFilter: esEscritorio ? 'blur(16px)' : 'none',
        borderRadius: esEscritorio ? 32 : 0,
        border: esEscritorio ? '1px solid rgba(255,255,255,0.95)' : 'none',
        boxShadow: esEscritorio ? '0 30px 70px rgba(120,80,50,0.18), inset 0 1px 0 #fff' : 'none',
        overflow: 'hidden',
        minHeight: esEscritorio ? 800 : '100vh',
      }}>
        {children}
      </div>
    </div>
  );
}
