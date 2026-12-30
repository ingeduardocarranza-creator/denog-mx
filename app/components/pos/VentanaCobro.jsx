'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, Banknote, Check, CreditCard, Landmark, X } from 'lucide-react';

// Cada método con su color, para distinguirlo de un vistazo.
const METODOS = {
  Efectivo: { Icono: Banknote, color: '#0b6e4f' },
  Transferencia: { Icono: Landmark, color: '#3b5f8c' },
  Terminal: { Icono: CreditCard, color: '#7a4a8c' },
};
const NOMBRES = Object.keys(METODOS);
// Con centavos solo si los hay: redondear haría entregar mal el cambio.
export const money = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });
};
const chipsDe = (base) => { const c = Math.ceil(base / 500) * 500; return [...new Set([base, c, c + 500, c + 1000])].slice(0, 4); };

export function Ventana({ etiqueta, ancho = 460, onCerrar, children }) {
  return (
    <div
      className="pv-velo"
      onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}
    >
      <div role="dialog" aria-modal="true" aria-label={etiqueta} className="pv-ventana pv-cobro" style={{ maxWidth: ancho }}>{children}</div>
    </div>
  );
}

export function CabezaCobro({ sobre, nombre, detalle, total, onCerrar }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
      <div style={{ minWidth: 0 }}>
        <div className="pv-suave" style={{ fontSize: 13.5, fontWeight: 600 }}>{sobre}</div>
        <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.3, lineHeight: 1.25 }}>{nombre}</h2>
        {detalle && <div className="pv-suave" style={{ fontSize: 13.5 }}>{detalle}</div>}
        {total != null && <div className="pv-total" style={{ marginTop: 6 }}>{total}</div>}
      </div>
      <button type="button" className="pv-claro pv-cant" aria-label="Cerrar" onClick={onCerrar}><X size={19} aria-hidden /></button>
    </div>
  );
}

function Metodos({ opciones = NOMBRES, valor, onElegir }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
      {opciones.map((m) => {
        const { Icono, color } = METODOS[m];
        return (
          <button key={m} type="button" className="pv-metodo" style={{ '--c': color }} aria-pressed={valor === m} onClick={() => onElegir(m)}>
            <Icono size={26} strokeWidth={1.9} aria-hidden />{m}
          </button>
        );
      })}
    </div>
  );
}

// Números con un solo punto y hasta dos decimales: "849.50" no debe leerse 84950.
const soloMonto = (texto) => {
  const [enteros, ...resto] = texto.replace(/[^0-9.]/g, '').split('.');
  return resto.length ? `${enteros}.${resto.join('').slice(0, 2)}` : enteros;
};

function CampoDinero({ etiqueta, valor, onCambio, placeholder = '0' }) {
  return (
    <label className="pv-campo" style={{ minHeight: 58 }}>
      <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--tinta)' }}>$</span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={etiqueta}
        value={valor}
        placeholder={placeholder}
        // Que el campo no quede tapado por el pie fijo de la ventana.
        onFocus={(e) => e.target.closest('label').scrollIntoView({ block: 'center' })}
        onChange={(e) => onCambio(soloMonto(e.target.value))}
        className="tabular-nums"
        style={{ fontSize: 22, fontWeight: 800 }}
      />
    </label>
  );
}

function Cambio({ recibido, debe }) {
  const cambio = recibido - debe;
  const falta = recibido > 0 && cambio < 0;
  return (
    <div className={`pv-cambio${falta ? ' falta' : recibido > 0 ? ' listo' : ''}`}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>{falta ? 'Falta dinero' : 'Cambio a entregar'}</span>
      <span className="tabular-nums" style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1, lineHeight: 1.1 }}>{recibido > 0 ? money(Math.abs(cambio)) : '—'}</span>
    </div>
  );
}

function PagaCon({ debe, valor, onCambio }) {
  return (
    <>
      <h3>¿Con cuánto paga?</h3>
      <CampoDinero etiqueta="Con cuánto paga" valor={valor} onCambio={onCambio} />
      <div style={{ display: 'flex', gap: 8 }}>
        {chipsDe(debe).map((v, i) => (
          <button key={v} type="button" className="pv-claro pv-chip tabular-nums" aria-pressed={valor !== '' && Number(valor) === v} onClick={() => onCambio(String(v))}>
            {i === 0 ? 'Exacto' : money(v)}
          </button>
        ))}
      </div>
    </>
  );
}

// Ventana de cobro de Encargos y Tienda, la misma para admin y colaboradores.
// Se monta al abrirse, así que cada cobro empieza limpio. `onRecibido` avisa a
// la pantalla del cliente con cuánto está pagando.
export default function VentanaCobro({ sobre, nombre, total, descuento, autoriza, setAutoriza, loading, onRecibido, onConfirmar, onCerrar }) {
  const [dividido, setDividido] = useState(false);
  const [metodo1, setMetodo1] = useState('Efectivo');
  const [metodo2, setMetodo2] = useState('Transferencia');
  const [montoEscrito, setMontoEscrito] = useState('');
  const [recibidoTxt, setRecibidoTxt] = useState('');

  const recibido = Number(recibidoTxt) || 0;
  const monto1 = Math.min(Number(montoEscrito) || 0, total);
  const resto = Math.round((total - monto1) * 100) / 100;
  // Cuánto del cobro va en efectivo; null si nada.
  const enEfectivo = !dividido
    ? (metodo1 === 'Efectivo' ? total : null)
    : metodo1 === 'Efectivo' ? monto1 : metodo2 === 'Efectivo' ? resto : null;

  const visible = !dividido && metodo1 === 'Efectivo' ? recibido : 0;
  useEffect(() => { onRecibido(visible); }, [visible, onRecibido]);

  let motivo = '';
  if (dividido && monto1 <= 0) motivo = 'Escribe el monto del primer método.';
  else if (dividido && monto1 >= total) motivo = 'El primer monto debe ser menor al total.';
  else if (enEfectivo !== null && recibido < enEfectivo) motivo = `Escribe con cuánto paga (mínimo ${money(enEfectivo)}).`;
  // Descuento grande: no se puede confirmar sin decir quién lo autoriza.
  else if (descuento.esGrande && !autoriza.trim()) motivo = 'Este descuento es grande: escribe quién lo autoriza.';

  const elegirPrimero = (m) => {
    setMetodo1(m);
    if (metodo2 === m) setMetodo2(NOMBRES.find((x) => x !== m));
  };

  return (
    <Ventana etiqueta="Cobro" onCerrar={onCerrar}>
      <CabezaCobro sobre={sobre} nombre={nombre} total={money(total)} onCerrar={onCerrar} />

      <div className="pv-dosop">
        <button type="button" aria-pressed={!dividido} onClick={() => setDividido(false)}>Un solo pago</button>
        <button type="button" aria-pressed={dividido} onClick={() => setDividido(true)}><ArrowLeftRight size={17} aria-hidden /> Pago dividido</button>
      </div>

      <h3>{dividido ? 'Primer pago' : '¿Con qué paga?'}</h3>
      <Metodos valor={metodo1} onElegir={elegirPrimero} />

      {dividido && (
        <>
          <CampoDinero etiqueta="Monto del primer pago" placeholder={`Cuánto en ${metodo1}`} valor={montoEscrito} onCambio={setMontoEscrito} />
          <h3>El resto, {money(resto)}, en</h3>
          <Metodos opciones={NOMBRES.filter((m) => m !== metodo1)} valor={metodo2} onElegir={setMetodo2} />
        </>
      )}

      {enEfectivo > 0 && (
        <>
          {dividido && <div className="pv-suave" style={{ fontSize: 14 }}>En efectivo le tocan <strong>{money(enEfectivo)}</strong>.</div>}
          <PagaCon debe={enEfectivo} valor={recibidoTxt} onCambio={setRecibidoTxt} />
        </>
      )}

      {/* Descuento grande: pide quién autoriza, no bloquea el resto del cobro. */}
      {descuento.esGrande && (
        <div className="pv-alerta" style={{ borderRadius: 18, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ display: 'flex', gap: 8, fontSize: 14, fontWeight: 700 }}>
            <AlertTriangle size={18} style={{ flex: 'none' }} aria-hidden />
            Descuento grande ({Math.round(descuento.descuentoPct * 100)}%, {money(descuento.descuentoTotal)}). ¿Quién lo autoriza?
          </span>
          <label className="pv-campo"><input type="text" aria-label="Quién autoriza" value={autoriza} onChange={(e) => setAutoriza(e.target.value)} placeholder="Nombre de quien autoriza" /></label>
        </div>
      )}

      {/* El cambio va junto al botón: en pantallas bajas no debe quedar tapado. */}
      <div className="pv-pie">
        {enEfectivo > 0 && <Cambio recibido={recibido} debe={enEfectivo} />}
        <button type="button" className="pv-btn pv-cobrar" disabled={!!motivo || loading}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onConfirmar({
              metodo1, monto1: dividido ? monto1 : total, metodo2: dividido ? metodo2 : null, monto2: dividido ? resto : 0,
              // Para la pantalla de cobro listo; al servidor no viajan.
              recibido: enEfectivo > 0 ? recibido : 0,
              cambio: enEfectivo > 0 ? Math.round((recibido - enEfectivo) * 100) / 100 : 0,
              desde: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
            });
          }}>
          {loading ? 'Procesando…' : <><Check size={21} strokeWidth={2.6} aria-hidden /> Confirmar cobro de {money(total)}</>}
        </button>
        {motivo && <div className="pv-suave" role="status" style={{ textAlign: 'center', fontSize: 13.5, fontWeight: 600, marginTop: 8 }}>{motivo}</div>}
      </div>
    </Ventana>
  );
}
