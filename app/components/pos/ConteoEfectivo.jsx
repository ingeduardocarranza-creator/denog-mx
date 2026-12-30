'use client';

import { Banknote, Coins, Minus, Plus } from 'lucide-react';

const money = (n) => `$${(n || 0).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(n || 0) ? 0 : 2, maximumFractionDigits: 2 })}`;

const BILLETES = [
  { value: 1000, campo: 'b1000', colors: ['#7c3aed', '#a855f7'] },
  { value: 500, campo: 'b500', colors: ['#2563eb', '#3b82f6'] },
  { value: 200, campo: 'b200', colors: ['#15803d', '#22c55e'] },
  { value: 100, campo: 'b100', colors: ['#dc2626', '#f87171'] },
  { value: 50, campo: 'b50', colors: ['#db2777', '#f472b6'] },
  { value: 20, campo: 'b20', colors: ['#0d9488', '#2dd4bf'] },
];

const MONEDAS = [
  { value: 20, campo: 'm20', label: '20' },
  { value: 10, campo: 'm10', label: '10' },
  { value: 5, campo: 'm5', label: '5' },
  { value: 2, campo: 'm2', label: '2' },
  { value: 1, campo: 'm1', label: '1' },
  { value: 0.5, campo: 'm50c', label: '0.50' },
];

// Enter baja al siguiente renglón, como en una calculadora de corte.
const alSiguiente = (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const campos = [...e.currentTarget.closest('.pv-hoja').querySelectorAll('input')];
  campos[campos.indexOf(e.currentTarget) + 1]?.focus();
};

function Renglon({ nombre, valor, cuenta, onChange, children }) {
  return (
    <div className="pv-cuenta" data-tiene={cuenta > 0}>
      <div style={{ display: 'flex', justifyContent: 'center' }}>{children}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <button type="button" className="pv-claro pv-cant" tabIndex={-1} aria-label={`Quitar ${nombre}`} disabled={cuenta === 0} onClick={() => onChange(Math.max(0, cuenta - 1))}><Minus size={18} aria-hidden /></button>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          aria-label={`Cuántos: ${nombre}`}
          value={cuenta}
          // Al tocarlo se selecciona, para escribir encima del cero.
          onFocus={(e) => e.target.select()}
          onKeyDown={alSiguiente}
          onChange={(e) => onChange(Math.max(0, parseInt(e.target.value, 10) || 0))}
          className="tabular-nums"
        />
        <button type="button" className="pv-claro pv-cant" tabIndex={-1} aria-label={`Agregar ${nombre}`} onClick={() => onChange(cuenta + 1)}><Plus size={18} aria-hidden /></button>
      </div>
      <div className="pv-cuenta-t tabular-nums">{money(valor * cuenta)}</div>
    </div>
  );
}

export default function ConteoEfectivo({ denominaciones, onChange }) {
  const columna = (titulo, Icono, lista, singular, ficha) => (
    <div className="pv-hoja-col" data-tipo={singular}>
      <h3>
        <i><Icono size={24} aria-hidden /></i>
        {titulo}
        <span className="tabular-nums">{money(lista.reduce((t, d) => t + d.value * (denominaciones[d.campo] || 0), 0))}</span>
      </h3>
      <div style={{ padding: 8 }}>
      {lista.map((d) => (
        <Renglon key={d.campo} nombre={`${singular} de $${d.label || d.value}`} valor={d.value} cuenta={denominaciones[d.campo] || 0} onChange={(n) => onChange(d.campo, n)}>
          {ficha(d)}
        </Renglon>
      ))}
      </div>
    </div>
  );
  return (
    <div className="pv-hoja">
      {columna('Billetes', Banknote, BILLETES, 'billetes', (b) => (
        <span className="pv-billete tabular-nums" style={{ background: `linear-gradient(135deg, ${b.colors[0]}, ${b.colors[0]}cc)` }}>${b.value.toLocaleString('es-MX')}</span>
      ))}
      {columna('Monedas', Coins, MONEDAS, 'monedas', (m) => (
        <span className="pv-moneda tabular-nums" style={m.value < 1 ? { fontSize: 11 } : undefined}>${m.label}</span>
      ))}
    </div>
  );
}
