'use client';

import './vidrio.css';
import './pickup.css';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Package, PackageCheck, Store, Wallet } from 'lucide-react';

const SECCIONES = {
  modo1: { nombre: 'Encargos', Icono: Package, desc: 'Compras que llegaron de USA' },
  modo2: { nombre: 'Tienda', Icono: Store, desc: 'Venta en el mostrador' },
  modo3: { nombre: 'Por recoger', Icono: PackageCheck, desc: 'Clientes que avisaron que vienen' },
};

// Hora de la tienda. Se revisa cada segundo, pero solo repinta al cambiar el minuto.
const leerHora = () => new Date().toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Hermosillo' });
const cadaSegundo = (avisar) => {
  const t = setInterval(avisar, 1000);
  return () => clearInterval(t);
};
function Hora() {
  const hora = useSyncExternalStore(cadaSegundo, leerHora, () => '');
  return <div className="pv-hora tabular-nums" aria-label="Hora">{hora}</div>;
}

// Hora, quién está y su turno, en un solo bloque centrado con los botones.
export function QuienPos({ quien, detalle }) {
  return (
    <div className="pv-quien">
      <Hora />
      <div>
        <div>{quien}</div>
        {detalle && <div className="pv-abierto">{detalle}</div>}
      </div>
    </div>
  );
}

// El contenido de la sección entra desde el lado de la pestaña que se tocó.
export function SeccionPos({ modo, children }) {
  const [previo, setPrevio] = useState(modo);
  const [lado, setLado] = useState(0);
  if (modo !== previo) {
    setPrevio(modo);
    setLado(modo > previo ? 1 : -1);
  }
  return <div key={modo} className="pv-entra" style={{ '--lado': lado }}>{children}</div>;
}

// Encabezado del punto de venta, el mismo para admin y colaboradores. El
// "estás en" se queda porque sirve para saber en qué sección se está cobrando.
export default function EncabezadoPos({ modo, modos, onModo, porRecoger = 0, quien, detalle, onSalir }) {
  const { nombre, desc } = SECCIONES[modo];

  // La gota terracota que se desliza de una pestaña a otra. Se mide porque cada
  // pestaña tiene su ancho, y cambia con el tamaño de pantalla.
  const tabs = useRef(null);
  const gota = useRef(null);
  useLayoutEffect(() => {
    const colocar = () => {
      const activa = tabs.current.querySelector('[aria-pressed="true"]');
      gota.current.style.width = `${activa.offsetWidth}px`;
      gota.current.style.transform = `translateX(${activa.offsetLeft}px)`;
    };
    colocar();
    const obs = new ResizeObserver(colocar);
    tabs.current.querySelectorAll('button').forEach((b) => obs.observe(b));
    return () => obs.disconnect();
  }, [modo]);
  return (
    <header className="pv-vidrio pv-cab">
      <div className="pv-cab-titulo">
        <div key={modo} className="pv-titulo">
          <div className="pv-suave" style={{ fontSize: 13, fontWeight: 600 }}>Punto de venta · estás en</div>
          <h1>{nombre}</h1>
          <div className="pv-suave" style={{ fontSize: 13, marginTop: 2 }}>{desc}</div>
        </div>
      </div>

      <nav className="pv-vidrio pv-tabs" aria-label="Secciones" ref={tabs}>
        <span className="pv-gota" ref={gota} aria-hidden />
        {modos.map((m) => {
          const { nombre: n, Icono } = SECCIONES[m];
          return (
            <button key={m} type="button" className="pv-tab" aria-pressed={modo === m} onClick={() => onModo(m)}>
              <Icono size={19} aria-hidden /> {n}{m === 'modo3' && porRecoger > 0 && <i className="pk-n" aria-label={`${porRecoger} por preparar`}>{porRecoger}</i>}
            </button>
          );
        })}
      </nav>

      <div className="pv-cab-turno">
        <QuienPos quien={quien} detalle={detalle} />
        <div className="pv-cab-botones">
          <button type="button" className="pv-claro" onClick={() => { window.location.href = '/pos/caja' }}>
            <Wallet size={18} aria-hidden /> Caja
          </button>
          {onSalir && <button type="button" className="pv-claro" style={{ padding: '0 14px' }} onClick={onSalir}>Salir</button>}
        </div>
      </div>
    </header>
  );
}

// Resultado del último cobro y del envío del ticket.
export function AvisosPos({ mensaje, ticketListo, envio, onEnviar }) {
  const automatico = ticketListo?.transaccionId || ticketListo?.ticketDeEntrega;
  const error = mensaje.tipo === 'error';
  return (
    <>
      {mensaje.texto && (
        <div className="pv-vidrio" role="status" style={{ padding: '14px 20px', textAlign: 'center', fontSize: 15, fontWeight: 700, color: error ? 'var(--rojo-t)' : '#0b6e4f' }}>
          {mensaje.texto}
        </div>
      )}
      {ticketListo && (
        <div className="pv-vidrio" style={{ padding: '12px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>
            {envio === 'ok' ? 'Ticket enviado por WhatsApp automáticamente.'
              : envio === 'error' ? 'No se pudo enviar el ticket solo. Puedes intentar de nuevo.'
              : envio === 'enviando' ? 'Enviando el ticket por WhatsApp…'
              : automatico ? 'El cobro cerró de forma exitosa.'
              : 'El cobro cerró de forma exitosa. ¿Quieres enviarle el comprobante al cliente?'}
          </span>
          {envio !== 'ok' && (envio === 'error' || !automatico) && (
            <button type="button" onClick={onEnviar} disabled={envio === 'enviando'} className="pv-btn" style={{ background: 'var(--wa)' }}>
              {envio === 'enviando' ? 'Enviando…' : envio === 'error' ? 'Reintentar' : 'Enviar ticket por WhatsApp'}
            </button>
          )}
        </div>
      )}
    </>
  );
}
