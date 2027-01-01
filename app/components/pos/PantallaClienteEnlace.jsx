'use client';

// Botón del punto de venta para vincular la tablet del mostrador (pantalla del
// cliente). Una vez vinculado, manda en vivo lo que se está cobrando. Ver
// lib/pantallaCliente/estado.js y app/pantalla-cliente/page.js.

import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import { CLAVE_CODIGO_CAJERO, limpiarCodigo, nombreCanal } from '../../../lib/pantallaCliente/estado';

const SEGUNDOS_LATIDO = 15; // la tablet se va a reposo si deja de oír al cajero

export default function PantallaClienteEnlace({ estado }) {
  const [codigo, setCodigo] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [escrito, setEscrito] = useState('');
  const [conectado, setConectado] = useState(false);
  const canalRef = useRef(null);
  const estadoRef = useRef(estado);
  const jsonRef = useRef('');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCodigo(localStorage.getItem(CLAVE_CODIGO_CAJERO) || null);
  }, []);

  const mandar = () => {
    const canal = canalRef.current;
    if (!canal) return;
    try { canal.send({ type: 'broadcast', event: 'estado', payload: { estado: estadoRef.current ?? null, t: Date.now() } }); } catch {}
  };

  // Canal con la tablet.
  useEffect(() => {
    if (!codigo) return;
    const canal = supabase.channel(nombreCanal(codigo), { config: { broadcast: { self: false } } });
    canal.on('broadcast', { event: 'pedir' }, () => mandar());
    canal.subscribe((st) => {
      const ok = st === 'SUBSCRIBED';
      setConectado(ok);
      if (ok) mandar();
    });
    canalRef.current = canal;
    const latido = setInterval(mandar, SEGUNDOS_LATIDO * 1000);
    return () => {
      clearInterval(latido);
      // Al salir del punto de venta, la tablet vuelve a reposo.
      try { canal.send({ type: 'broadcast', event: 'estado', payload: { estado: null, t: Date.now() } }); } catch {}
      canalRef.current = null;
      setConectado(false);
      supabase.removeChannel(canal);
    };
  }, [codigo]);

  // Cada cambio de lo que se cobra (con una pausa corta para no mandar de más).
  useEffect(() => {
    estadoRef.current = estado;
    const json = JSON.stringify(estado ?? null);
    if (json === jsonRef.current) return;
    jsonRef.current = json;
    const t = setTimeout(mandar, 250);
    return () => clearTimeout(t);
  }, [estado]);

  const vincular = () => {
    const c = limpiarCodigo(escrito);
    if (c.length < 4) return;
    localStorage.setItem(CLAVE_CODIGO_CAJERO, c);
    setCodigo(c);
    setEscrito('');
    setAbierto(false);
  };

  const desvincular = () => {
    localStorage.removeItem(CLAVE_CODIGO_CAJERO);
    setCodigo(null);
    setAbierto(false);
  };

  const punto = codigo ? (conectado ? '#22c55e' : '#f59e0b') : '#9ca3af';

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title="Pantalla del cliente"
        style={{ position: 'fixed', left: 'calc(14px + var(--menu-izq, 0px))', bottom: 'calc(14px + var(--barra-inf, 0px))', zIndex: 60, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--w05, #fff)', border: '1px solid var(--w10, #ddd)', borderRadius: 999, padding: '8px 14px', fontSize: 12.5, fontWeight: 600, color: 'var(--tinta, #16283b)', cursor: 'pointer', boxShadow: '0 4px 14px rgba(0,0,0,0.12)' }}
      >
        <span style={{ width: 9, height: 9, borderRadius: '50%', background: punto, display: 'inline-block' }} />
        📺 Pantalla del cliente
      </button>

      {abierto && (
        <div onClick={() => setAbierto(false)} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 380, background: '#fff', color: '#16283b', borderRadius: 18, padding: 22, boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }}>
            <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 6 }}>📺 Pantalla del cliente</div>
            {codigo ? (
              <>
                <div style={{ fontSize: 13.5, color: '#466d9b', marginBottom: 14 }}>
                  {conectado ? 'Vinculada. Lo que cobres aparece en la tablet.' : 'Conectando con la tablet…'}
                </div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Código de la tablet</div>
                <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: 4, marginBottom: 18 }}>{codigo}</div>
                <button onClick={desvincular} style={{ width: '100%', padding: '11px 0', borderRadius: 12, border: '1px solid #fcc3c3', background: '#f9eae5', color: '#ad4d72', fontWeight: 700, cursor: 'pointer' }}>
                  Desvincular
                </button>
              </>
            ) : (
              <>
                <div style={{ fontSize: 13.5, color: '#466d9b', marginBottom: 14 }}>
                  En la tablet abre <b>denog.mx/pantalla-cliente</b> y escribe aquí el código que aparece.
                </div>
                <input
                  autoFocus
                  value={escrito}
                  onChange={(e) => setEscrito(limpiarCodigo(e.target.value))}
                  onKeyDown={(e) => { if (e.key === 'Enter') vincular(); }}
                  placeholder="Ej. K7P2QX"
                  style={{ width: '100%', boxSizing: 'border-box', fontSize: 24, fontWeight: 800, letterSpacing: 4, textAlign: 'center', padding: '10px 12px', borderRadius: 12, border: '2px solid #8aacdd', color: '#16283b', marginBottom: 12, textTransform: 'uppercase' }}
                />
                <button onClick={vincular} disabled={limpiarCodigo(escrito).length < 4} style={{ width: '100%', padding: '12px 0', borderRadius: 12, border: 'none', background: limpiarCodigo(escrito).length < 4 ? '#bdecff' : '#466d9b', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
                  Vincular
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
