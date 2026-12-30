'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Volume2, VolumeX } from 'lucide-react';
import { guardarSonido, sonarCobro, sonidoEncendido } from '../../../lib/pos/sonidoCobro';

const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
const contar = (lista) => lista.reduce((n, x) => n + (Number(x.cantidad) || 1), 0);

// Lo que enseña la pantalla. Se arma ANTES de limpiar la venta.
export function armarCobroListo({ modo, cliente, total, pago, bloques, seleccionados, mercadito, mercaditoSeleccionado, carrito }) {
  const encargo = modo === 'modo1';
  // Lo que aún no llega a la tienda no cuenta: no se podía entregar hoy.
  const pedidos = encargo ? bloques.filter((b) => !b.bloqueada).flatMap((b) => b.pedidos) : [];
  const deMercadito = encargo ? mercadito : [];
  const piezasMercadito = (lista) => contar(lista.flatMap((pm) => pm.items || []));
  const llevan = contar(pedidos.filter((p) => seleccionados[p.id])) + piezasMercadito(deMercadito.filter((pm) => mercaditoSeleccionado[pm.id]));
  const habia = contar(pedidos) + piezasMercadito(deMercadito);
  return {
    encargo,
    nombre: cliente?.nombre || '',
    total,
    pagos: total > 0 ? [[pago.metodo1, pago.monto1], [pago.metodo2, pago.monto2]].filter(([m, v]) => m && v > 0) : [],
    recibido: pago.recibido || 0,
    cambio: pago.cambio || 0,
    piezas: llevan + contar(carrito),
    seQuedan: habia - llevan,
    desde: pago.desde || null,
  };
}

function Destacado({ venta }) {
  const { cambio, pagos, total, encargo } = venta;
  if (cambio > 0) {
    return <div className="pv-listo-cambio"><span>Cambio a entregar</span><b className="tabular-nums">{money(cambio)}</b></div>;
  }
  return (
    <div className="pv-listo-cambio corto">
      <span>{total === 0 ? 'Nada por cobrar' : pagos.map(([m]) => m).join(' y ')}</span>
      <b>{total > 0 ? 'Pago exacto' : encargo ? 'Cubierto con anticipos' : 'Sin costo'}</b>
    </div>
  );
}

const Dato = ({ nombre, children }) => <div className="pv-listo-dato"><span>{nombre}</span><strong className="tabular-nums">{children}</strong></div>;

// Pantalla al completar un cobro: el botón crece como gota de cristal hasta
// llenarla. No se cierra sola, para que el cambio siga a la vista.
export default function CobroListo({ venta, envio, puedeEnviar, onEnviar, onSiguiente }) {
  const [sonido, setSonido] = useState(sonidoEncendido);
  const boton = useRef(null);

  useEffect(() => {
    sonarCobro();
    // El foco llega al terminar la animación: un segundo Enter no debe cerrar
    // la pantalla antes de que se alcance a leer el cambio.
    const t = setTimeout(() => boton.current?.focus({ preventScroll: true }), 1200);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { clearTimeout(t); document.body.style.overflow = antes; };
  }, []);

  const cambiarSonido = () => { guardarSonido(!sonido); setSonido(!sonido); };
  const { encargo, nombre, total, pagos, recibido, piezas, seQuedan, desde } = venta;
  const titulo = !encargo ? 'Compra completa' : seQuedan > 0 ? 'Entrega parcial' : 'Entrega completa';
  const letreroTicket = !nombre ? 'Venta sin cliente: no se envía ticket'
    : envio === 'ok' ? 'Ticket enviado por WhatsApp'
    : envio === 'error' ? 'No se pudo enviar el ticket'
    : envio === 'enviando' ? 'Enviando el ticket por WhatsApp…' : '';

  return (
    <div className="pv-velo pv-listo" role="dialog" aria-modal="true" aria-label={titulo}
      style={desde ? { '--x': `${desde.x}px`, '--y': `${desde.y}px` } : undefined}>
      <button type="button" className="pv-claro pv-listo-sonido" aria-pressed={sonido} onClick={cambiarSonido}>
        {sonido ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />} {sonido ? 'Con sonido' : 'Sin sonido'}
      </button>
      <div className="pv-listo-marco">
        <div className="pv-listo-arte" aria-hidden="true">
          <i className="pv-listo-onda" /><i className="pv-listo-onda dos" />
          <div className="pv-listo-gota">
            <svg viewBox="0 0 60 60" fill="none" stroke="#8f3219" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"><path pathLength="100" d="M14 32l11 11 22-25" /></svg>
          </div>
          <div className="pv-listo-lema">Happy Shopping!</div>
        </div>

        <div className="pv-listo-tarjeta">
          <h2>{titulo}</h2>
          <p>{nombre || 'Venta de tienda'}</p>
          <Destacado venta={venta} />
          <Dato nombre="Cobrado">{money(total)}</Dato>
          {pagos.length > 1 && pagos.map(([m, v]) => <Dato key={m} nombre={`En ${m.toLowerCase()}`}>{money(v)}</Dato>)}
          {recibido > 0 && <Dato nombre="Recibido en efectivo">{money(recibido)}</Dato>}
          {piezas > 0 && <Dato nombre="Mercancía">{piezas} {piezas === 1 ? 'pieza' : 'piezas'}</Dato>}
          {seQuedan > 0 && <Dato nombre="Se queda en tienda">{seQuedan} {seQuedan === 1 ? 'pieza' : 'piezas'}</Dato>}
          <div className={`pv-listo-ticket${envio === 'error' && nombre ? ' falla' : ''}`} role="status">
            {letreroTicket}
            {nombre && puedeEnviar && envio !== 'ok' && envio !== 'enviando' && (
              <button type="button" className="pv-claro" onClick={onEnviar}>{envio === 'error' ? 'Reintentar' : 'Enviar ticket por WhatsApp'}</button>
            )}
          </div>
          <button ref={boton} type="button" className="pv-btn pv-cobrar" onClick={onSiguiente}><Check size={21} strokeWidth={2.6} aria-hidden /> Siguiente cliente</button>
        </div>
      </div>
    </div>
  );
}
