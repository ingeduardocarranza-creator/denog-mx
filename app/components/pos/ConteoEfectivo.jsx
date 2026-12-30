'use client';

import { Minus, Plus } from 'lucide-react';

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

function Denominacion({ nombre, valor, cuenta, onChange, children }) {
  return (
    <div className="pv-item pv-den" data-tiene={cuenta > 0}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        {children}
        <span className="tabular-nums" style={{ fontSize: 16, fontWeight: 800, color: cuenta > 0 ? 'var(--tinta)' : 'var(--w45)' }}>{money(valor * cuenta)}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" className="pv-claro pv-cant" aria-label={`Quitar ${nombre}`} disabled={cuenta === 0} onClick={() => onChange(Math.max(0, cuenta - 1))}><Minus size={18} aria-hidden /></button>
        <label className="pv-campo" style={{ flex: 1, minWidth: 0, minHeight: 44, padding: '0 6px' }}>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            aria-label={`Cuántos: ${nombre}`}
            value={cuenta}
            // Al tocarlo se selecciona, para escribir encima del cero.
            onFocus={(e) => e.target.select()}
            onChange={(e) => onChange(Math.max(0, parseInt(e.target.value, 10) || 0))}
            className="tabular-nums"
            style={{ textAlign: 'center', fontSize: 19, fontWeight: 800 }}
          />
        </label>
        <button type="button" className="pv-claro pv-cant" aria-label={`Agregar ${nombre}`} onClick={() => onChange(cuenta + 1)}><Plus size={18} aria-hidden /></button>
      </div>
    </div>
  );
}

export default function ConteoEfectivo({ denominaciones, onChange }) {
  const sumar = (lista) => lista.reduce((t, d) => t + d.value * (denominaciones[d.campo] || 0), 0);
  const titulo = (texto, lista) => (
    <h3 style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 800, margin: '4px 2px 10px' }}>
      {texto}<span className="tabular-nums">{money(sumar(lista))}</span>
    </h3>
  );
  return (
    <div>
      {titulo('Billetes', BILLETES)}
      <div className="pv-dens" style={{ marginBottom: 22 }}>
        {BILLETES.map((b) => (
          <Denominacion key={b.campo} nombre={`billetes de $${b.value}`} valor={b.value} cuenta={denominaciones[b.campo] || 0} onChange={(n) => onChange(b.campo, n)}>
            <span className="tabular-nums" style={{ width: 88, height: 46, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 800, color: '#fff', background: `linear-gradient(135deg, ${b.colors[0]}, ${b.colors[0]}cc)`, boxShadow: `inset 0 0 0 3px rgba(255,255,255,0.28), 0 4px 10px ${b.colors[0]}44` }}>
              ${b.value.toLocaleString('es-MX')}
            </span>
          </Denominacion>
        ))}
      </div>
      {titulo('Monedas', MONEDAS)}
      <div className="pv-dens">
        {MONEDAS.map((m) => (
          <Denominacion key={m.campo} nombre={`monedas de $${m.label}`} valor={m.value} cuenta={denominaciones[m.campo] || 0} onChange={(n) => onChange(m.campo, n)}>
            <span className="tabular-nums" style={{ width: 46, height: 46, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: m.value < 1 ? 13 : 16, fontWeight: 800, color: '#5a3b08', background: 'radial-gradient(circle at 35% 28%, #fdf0c4, #e3b858 72%)', boxShadow: 'inset 0 0 0 3px rgba(150,100,20,0.28), 0 4px 10px rgba(150,100,20,0.24)' }}>
              ${m.label}
            </span>
          </Denominacion>
        ))}
      </div>
    </div>
  );
}
