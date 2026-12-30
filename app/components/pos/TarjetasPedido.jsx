'use client';

import { Check, TriangleAlert } from 'lucide-react';
import FotoPedido from '../FotoPedido';
import { CabezaCobro, Ventana } from './VentanaCobro';

// Las tres bolsas en que se empaca. El tamaño del dibujo es el dato: se
// reconoce sin leer.
export const BOLSAS = {
  chico: { label: 'Chico', sub: 'Bolsa blanca o cartón', color: '#3b5f8c', alto: 40 },
  mediano: { label: 'Mediano', sub: 'Bolsa blanca', color: '#0b6e4f', alto: 57 },
  grande: { label: 'Grande', sub: 'Bolsa TJ Maxx', color: '#a8402a', alto: 76 },
};

export function Bolsa({ tipo, activa = true, alto = BOLSAS[tipo].alto }) {
  const { color } = BOLSAS[tipo];
  const trazo = activa ? color : '#b9aa9b';
  return (
    <svg viewBox="0 0 60 72" height={alto} width={alto * 60 / 72} aria-hidden style={{ opacity: activa ? 1 : 0.55, filter: activa ? 'drop-shadow(0 7px 9px rgba(80,50,30,0.24))' : 'none' }}>
      <path d="M19 25V16a11 11 0 0 1 22 0v9" fill="none" stroke={trazo} strokeWidth="4" strokeLinecap="round" />
      <path d="M8 22h44l4 43a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill={activa ? color : 'rgba(255,255,255,0.6)'} stroke={trazo} strokeWidth="2.5" strokeLinejoin="round" />
      {activa && <path d="M12 27h14l-2 38H9z" fill="#fff" opacity="0.2" />}
    </svg>
  );
}

export function TarjetaBolsa({ tipos }) {
  const nombres = new Intl.ListFormat('es').format(tipos.map((t) => BOLSAS[t].label));
  return (
    <section className="pv-vidrio pv-tarjeta" style={{ '--c': BOLSAS[tipos[0]].color }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 78 }}>
        {Object.keys(BOLSAS).map((t) => <Bolsa key={t} tipo={t} activa={tipos.includes(t)} />)}
      </div>
      <div>
        <div className="pv-tarjeta-t">{nombres}</div>
        <div className="pv-suave" style={{ fontSize: 13.5 }}>{tipos.length > 1 ? 'Trae más de una bolsa' : BOLSAS[tipos[0]].sub}</div>
      </div>
    </section>
  );
}

export function TarjetaPiezas({ total, titulo }) {
  return (
    <section className="pv-vidrio pv-tarjeta" style={{ '--c': '#98391f' }}>
      <div className="tabular-nums" style={{ height: 78, display: 'flex', alignItems: 'flex-end', fontSize: 78, lineHeight: 0.92, fontWeight: 800, letterSpacing: -4, color: 'var(--c)' }}>{total}</div>
      <div>
        <div className="pv-tarjeta-t">{titulo}</div>
        <div className="pv-suave" style={{ fontSize: 13.5 }}>Cuéntalas antes de entregar</div>
      </div>
    </section>
  );
}

const ampliar = (a, abrir) => (a.url ? () => abrir({ url: a.url, descripcion: a.nombre }) : undefined);

export function TarjetaFragil({ articulos, total, onAmpliar }) {
  const fotos = articulos.slice(0, 3);
  return (
    <section className="pv-vidrio pv-tarjeta pv-fragil">
      <div style={{ display: 'flex', alignItems: 'flex-end', height: 78 }}>
        {fotos.map((a, i) => (
          <FotoPedido key={a.id} url={a.url} descripcion={a.nombre} tam={66} onAmpliar={ampliar(a, onAmpliar)}
            style={{ borderRadius: 16, border: '3px solid #fff', marginLeft: i ? -20 : 0, background: '#fff', boxShadow: '0 6px 14px rgba(90,55,5,0.22)' }} />
        ))}
        {articulos.length > 3 && <span style={{ marginLeft: 8, alignSelf: 'center', fontWeight: 800 }}>+{articulos.length - 3}</span>}
        <TriangleAlert size={34} strokeWidth={2} style={{ marginLeft: 'auto', alignSelf: 'flex-start' }} aria-hidden />
      </div>
      <div>
        <div className="pv-tarjeta-t">{total} {total === 1 ? 'pieza frágil' : 'piezas frágiles'}</div>
        <div style={{ fontSize: 13.5 }}>{total === 1 ? 'Está' : 'Están'} en apartados</div>
      </div>
    </section>
  );
}

// Se atraviesa entre "Cobrar" y el cobro: lo frágil se guarda aparte de la
// bolsa y es lo que se olvida.
export function VentanaFragil({ articulos, total, cliente, siguiente, onAmpliar, onAceptar, onCerrar }) {
  return (
    <Ventana etiqueta="Revisar lo frágil" ancho={500} onCerrar={onCerrar}>
      <CabezaCobro sobre={cliente} nombre="¿Ya pusiste lo frágil?" detalle={`Trae ${total === 1 ? 'la pieza' : `las ${total} piezas`} de apartados antes de seguir. Toca una foto para verla en grande.`} onCerrar={onCerrar} />
      <div className="scrollpane" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '48vh', overflowY: 'auto', padding: 2 }}>
        {articulos.map((a) => (
          <div key={a.id} className="pv-item" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <FotoPedido url={a.url} descripcion={a.nombre} tam={92} onAmpliar={ampliar(a, onAmpliar)} style={{ borderRadius: 18, background: '#fff', border: '1px solid var(--w10)' }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16.5, fontWeight: 700, lineHeight: 1.3 }}>{a.nombre}</div>
              {/* Una pieza en ámbar; varias en terracota, que es donde se cuenta mal. */}
              <span className={`pv-piezas tabular-nums${a.cantidad > 1 ? ' varias' : ''}`}>{a.cantidad} {a.cantidad === 1 ? 'pieza' : 'piezas'}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="pv-pie" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="button" className="pv-btn pv-cobrar" onClick={onAceptar}><Check size={21} strokeWidth={2.6} aria-hidden /> Sí, ya está todo: {siguiente}</button>
        <button type="button" className="pv-claro" onClick={onCerrar}>Todavía no</button>
      </div>
    </Ventana>
  );
}
