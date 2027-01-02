'use client';

// Botón del encabezado del punto de venta para vincular la tablet del mostrador (pantalla del
// cliente). Una vez vinculado, manda en vivo lo que se está cobrando. Ver
// lib/pantallaCliente/estado.js y app/pantalla-cliente/page.js.

import '../catalogo/catalogo.css';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Tablet } from 'lucide-react';
import { Cerrar, Ventana } from '../catalogo/Piezas';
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

  const cerrar = () => setAbierto(false);
  const largo = limpiarCodigo(escrito).length;

  return (
    <>
      <button type="button" className="pv-claro pv-pantalla" data-estado={codigo ? (conectado ? 'lista' : 'espera') : 'sin'} onClick={() => setAbierto(true)}
        aria-label={`Pantalla del cliente, ${codigo ? (conectado ? 'conectada' : 'conectando') : 'sin conectar'}`}>
        <Tablet size={18} aria-hidden /><span>Pantalla</span><i aria-hidden />
      </button>
      {abierto && createPortal(
        <Ventana titulo="Pantalla del cliente" onCerrar={cerrar}>
          <form className="ct-ficha pv-tableta" onSubmit={(e) => { e.preventDefault(); vincular(); }}>
            <div className="pv-tableta-cima"><h2>Pantalla del cliente</h2><Cerrar onClick={cerrar} /></div>
            <div className="pv-tableta-dibujo" aria-hidden><div>
              {codigo ? <><span>{conectado ? 'Conectada con el código' : 'Buscando la tablet'}</span><b>{codigo}</b></> : <><span>Código de esta pantalla</span><b>K7P2QX</b></>}
            </div></div>
            {codigo ? (
              <>
                {conectado ? <div className="pv-tableta-bien"><Check size={21} aria-hidden /> Conectada. El cliente ve lo que le cobras.</div>
                  : <p>Conectando con la tablet {codigo}…</p>}
                <button type="button" className="pv-claro" onClick={desvincular}>Desconectar</button>
              </>
            ) : (
              <>
                <p>En la tablet abre <b>denog.mx/pantalla-cliente</b> y escribe aquí el código que sale.</p>
                <label className="pv-codigo">
                  <input autoFocus maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label="Código de la tablet" value={escrito} onChange={(e) => setEscrito(limpiarCodigo(e.target.value))} />
                  <span aria-hidden>{Array.from({ length: 6 }, (_, i) => <i key={i} className={i === escrito.length ? 'aqui' : ''}>{escrito[i] || ''}</i>)}</span>
                </label>
                <button className="pv-btn pv-cobrar" disabled={largo < 4}>Conectar</button>
              </>
            )}
          </form>
        </Ventana>, document.body)}
    </>
  );
}
