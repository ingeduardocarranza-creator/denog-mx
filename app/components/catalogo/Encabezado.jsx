'use client';

import { useLayoutEffect, useRef } from 'react';
import { Plus } from 'lucide-react';

export const PESTANAS = [
  ['venta', 'A la venta'],
  ['completar', 'Por completar'],
  ['fuera', 'Fuera de venta'],
  ['aprobar', 'Pendientes de aprobar'],
  ['analisis', 'Análisis'],
];

// Pedidos y Caja usan este mismo encabezado, con su nombre y sin el botón de
// agregar. `children` va al final: en Caja, la fecha y sus botones.
export default function Encabezado({ seccion = 'Catálogo', titulo, pestanas = PESTANAS, tab, cuenta, onTab, onAgregar, children }) {
  // La gota terracota se desliza a la pestaña elegida. En el celular las
  // pestañas van en dos renglones, por eso se mide también el alto.
  const tabs = useRef(null);
  const gota = useRef(null);
  useLayoutEffect(() => {
    const colocar = () => {
      const a = tabs.current?.querySelector('[aria-pressed="true"]');
      if (!a) return;
      Object.assign(gota.current.style, { width: `${a.offsetWidth}px`, height: `${a.offsetHeight}px`, transform: `translate(${a.offsetLeft}px, ${a.offsetTop}px)` });
    };
    colocar();
    const obs = new ResizeObserver(colocar);
    tabs.current.querySelectorAll('button').forEach((b) => obs.observe(b));
    return () => obs.disconnect();
  }, [tab]);
  return (
    <header className="pv-vidrio pv-cab">
      <div className="pv-cab-titulo">
        <div key={tab} className="pv-titulo">
          <p className="pv-suave" style={{ fontSize: 14, fontWeight: 600 }}>{seccion} · estás en</p>
          <h1>{titulo || (tab === 'aprobar' ? 'Pendientes' : pestanas.find((t) => t[0] === tab)[1])}</h1>
        </div>
      </div>
      <nav className="pv-vidrio pv-tabs" aria-label={`Secciones de ${seccion}`} ref={tabs}>
        <span className="pv-gota ct-gota" ref={gota} aria-hidden />
        {pestanas.map(([k, n]) => (
          <button key={k} type="button" className="pv-tab" data-tab={k} aria-pressed={tab === k} onClick={() => onTab(k)}>
            {n}{k in cuenta && <i>{cuenta[k]}</i>}
          </button>
        ))}
      </nav>
      {children}
      {onAgregar && <button type="button" className="pv-btn" onClick={onAgregar}><Plus size={20} aria-hidden /> Agregar</button>}
    </header>
  );
}
