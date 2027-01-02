'use client';

// Piezas chicas que comparten la vitrina, la ficha, el registro y el análisis.
import { useEffect, useRef, useState } from 'react';
import { Camera, Images, X } from 'lucide-react';
import { esCodigoReal, masFotos } from '@/lib/catalogo/api';
import { IMPUESTOS } from '@/lib/catalogo/costo';
import { miniatura } from '@/lib/fotos/miniatura';

export function Foto({ url, children = 'Sin foto' }) {
  // Lo último que no cargó: primero se intenta la versión chica y luego la original.
  const [fallo, setFallo] = useState(null);
  const chica = miniatura(url, 640);
  const src = fallo === chica ? url : chica;
  if (url && fallo !== url) return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFallo(src)} />;
  return <span className="ct-vacia"><Camera size={22} aria-hidden />{children}</span>;
}

// − 3 + : el número también se puede escribir.
export function Paso({ valor, onCambiar, minimo = 0, nombre = '' }) {
  const [txt, setTxt] = useState(null);
  const n = Number(valor) || 0;
  const pon = (x) => onCambiar(Math.max(minimo, Math.round(x)));
  const cerrar = () => {
    if (txt !== null && txt.trim() !== '' && !Number.isNaN(Number(txt)) && Number(txt) !== n) pon(Number(txt));
    setTxt(null);
  };
  return (
    <span className={`ct-paso ${n > 0 ? '' : 'ct-cero'}`}>
      <button type="button" aria-label={`Quitar una pieza${nombre && ` de ${nombre}`}`} onClick={() => pon(n - 1)}>−</button>
      <input type="number" inputMode="numeric" min={minimo} value={txt ?? n} aria-label={`Piezas${nombre && ` de ${nombre}`}`}
        onFocus={(e) => e.target.select()} onChange={(e) => setTxt(e.target.value)} onBlur={cerrar}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
      <button type="button" aria-label={`Agregar una pieza${nombre && ` a ${nombre}`}`} onClick={() => pon(n + 1)}>+</button>
    </span>
  );
}

export function Interruptor({ puesto, onCambiar, titulo, detalle }) {
  return (
    <div className="ct-linea">
      <div className="ct-d">{titulo}<small>{detalle}</small></div>
      <button type="button" className="ct-sw" role="switch" aria-label={titulo} aria-checked={!!puesto} onClick={() => onCambiar(!puesto)} />
    </div>
  );
}

export function Impuestos({ pct, onCambiar }) {
  const conocido = IMPUESTOS.some((i) => i.pct === Number(pct));
  const [otro, setOtro] = useState(!conocido);
  return (
    <div className="ct-imp">
      {IMPUESTOS.map((i) => (
        <button key={i.pct} type="button" className="ct-cat" aria-pressed={!otro && Number(pct) === i.pct} onClick={() => { setOtro(false); onCambiar(i.pct); }}>{i.nombre}</button>
      ))}
      <button type="button" className="ct-cat" aria-pressed={otro} onClick={() => setOtro(true)}>Otro</button>
      {otro && <span className="ct-cel ct-pct"><input type="number" inputMode="decimal" step="0.01" min="0" autoFocus={conocido} value={pct} aria-label="Impuesto en porcentaje" onChange={(e) => onCambiar(e.target.value)} />%</span>}
    </div>
  );
}

export function Moneda({ valor, onCambiar }) {
  return (
    <div className="ct-seg2" role="group" aria-label="Moneda">
      <button type="button" aria-pressed={valor === 'usd'} onClick={() => onCambiar('usd')}>Dólares</button>
      <button type="button" aria-pressed={valor === 'mxn'} onClick={() => onCambiar('mxn')}>Pesos</button>
    </div>
  );
}

export function Categoria({ valor, categorias, onCambiar, etiqueta = 'Categoría' }) {
  const [nueva, setNueva] = useState(false);
  const lista = valor && !categorias.includes(valor) ? [valor, ...categorias] : categorias;
  if (nueva) {
    return (
      <label className="ct-ec">Nombre de la categoría nueva
        <input autoFocus placeholder="Ej. Mascotas" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
          onBlur={(e) => { const t = e.target.value.trim(); if (t) onCambiar(t); setNueva(false); }} />
      </label>
    );
  }
  return (
    <label className="ct-ec">{etiqueta}
      <select value={valor || ''} onChange={(e) => (e.target.value === '+' ? setNueva(true) : onCambiar(e.target.value))}>
        {!valor && <option value="">Elige una</option>}
        {lista.map((c) => <option key={c}>{c}</option>)}
        <option value="+">+ Categoría nueva…</option>
      </select>
    </label>
  );
}

// Botón que abre la cámara o las fotos.
export function BotonArchivo({ onArchivos, varios = false, tipo = 'image/*', className, children, disabled, ...resto }) {
  const ref = useRef(null);
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => ref.current.click()} {...resto}>{children}</button>
      <input ref={ref} type="file" accept={tipo} multiple={varios} hidden
        onChange={(e) => { const l = [...e.target.files]; e.target.value = ''; if (l.length) onArchivos(l); }} />
    </>
  );
}

// Busca con el código las fotos que faltan para completar 3. La portada que ya
// tiene se respeta. Lo que llega se revisa antes de guardar.
export function BotonMasFotos({ codigo, nombre, fotos, onFotos }) {
  const [estado, setEstado] = useState('');
  if (!esCodigoReal(codigo) || (fotos.length >= 3 && !estado)) return null;
  const buscar = async () => {
    setEstado('buscando');
    try {
      const l = await masFotos({ codigo, nombre, tiene: fotos });
      if (l.length) onFotos(l);
      setEstado(l.length ? `${l.length === 1 ? 'Llegó 1 foto' : `Llegaron ${l.length} fotos`}. Revísalas y guarda.` : 'No encontré otras fotos distintas de este artículo.');
    } catch (e) { setEstado(e.message); }
  };
  return (
    <div className="ct-masfotos">
      {fotos.length < 3 && <button type="button" className="ct-liga ct-magia" disabled={estado === 'buscando'} onClick={buscar}><Images size={17} aria-hidden />{estado === 'buscando' ? 'Buscando fotos, tarda hasta un minuto…' : fotos.length ? 'Buscar más fotos con el código' : 'Buscar fotos con el código'}</button>}
      {estado && estado !== 'buscando' && <p role="status">{estado}</p>}
    </div>
  );
}

// Ventana encima de todo. Se cierra con Escape, con la X o tocando afuera.
export function Ventana({ onCerrar, titulo, ancha, encima, children }) {
  const caja = useRef(null);
  const cerrar = useRef(onCerrar);
  useEffect(() => { cerrar.current = onCerrar; });
  useEffect(() => {
    const antes = document.activeElement;
    const yo = caja.current;
    if (!yo.contains(document.activeElement)) yo.focus({ preventScroll: true });
    const tecla = (e) => {
      const ventanas = document.querySelectorAll('.ct-velo .pv-ventana');
      if (ventanas[ventanas.length - 1] !== yo) return; // solo la de hasta arriba
      if (e.key === 'Escape') { e.preventDefault(); cerrar.current(); }
      if (e.key !== 'Tab') return;
      const f = [...yo.querySelectorAll('button:not(:disabled), input:not([hidden]), select, textarea, a[href], summary')].filter((x) => x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === yo)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    const fondo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = fondo;
      antes?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className="ct-velo pv-velo" style={encima ? { zIndex: 9200 } : undefined} onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div ref={caja} tabIndex={-1} className={`pv-ventana ${ancha ? 'ct-ancha' : ''}`} role="dialog" aria-modal="true" aria-label={titulo}>{children}</div>
    </div>
  );
}

export function Cerrar({ onClick }) {
  return <button type="button" className="ct-cerrar" aria-label="Cerrar" onClick={onClick}><X size={20} aria-hidden /></button>;
}

// Pregunta antes de algo que no se puede deshacer. `pregunta` = { titulo, texto, si, peligro, contestar }
export function Pregunta({ pregunta }) {
  if (!pregunta) return null;
  return (
    <Ventana encima titulo={pregunta.titulo} onCerrar={() => pregunta.contestar(false)}>
      <div className="ct-ficha">
        <h2 className="ct-h2">{pregunta.titulo}</h2>
        {pregunta.texto && <p>{pregunta.texto}</p>}
        <div className="ct-guardar">
          <button type="button" className="pv-claro" onClick={() => pregunta.contestar(false)}>{pregunta.no || 'Cancelar'}</button>
          <button type="button" className={`pv-btn ${pregunta.peligro ? 'ct-peligro' : ''}`} onClick={() => pregunta.contestar(true)}>{pregunta.si}</button>
        </div>
      </div>
    </Ventana>
  );
}
