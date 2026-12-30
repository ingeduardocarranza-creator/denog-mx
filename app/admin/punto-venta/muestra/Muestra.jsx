'use client';

import { useState } from 'react';
import '../../../components/pos/vidrio.css';
import CobroListo from '../../../components/pos/CobroListo';
import { prepararSonido } from '../../../../lib/pos/sonidoCobro';

const base = { encargo: true, nombre: 'Cliente de ejemplo', total: 1365, pagos: [['Efectivo', 1365]], recibido: 1500, cambio: 135, piezas: 5, seQuedan: 0 };
const CASOS = {
  'Entrega con cambio': base,
  'Entrega ya pagada': { ...base, total: 0, pagos: [], recibido: 0, cambio: 0 },
  'Compra en tienda': { ...base, encargo: false, total: 850, pagos: [['Transferencia', 850]], recibido: 0, cambio: 0, piezas: 1 },
};

export default function Muestra() {
  const [venta, setVenta] = useState(null);
  const ver = (caso) => (e) => {
    prepararSonido();
    const r = e.currentTarget.getBoundingClientRect();
    setVenta({ ...CASOS[caso], desde: { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  };
  return (
    <div className="pv pv-centro">
      <div className="pv-vidrio pv-caja" style={{ width: '100%', maxWidth: 440 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>Ver la animación del cobro</h1>
        <p className="pv-suave" style={{ fontSize: 15 }}>Datos de ejemplo. Aquí no se cobra ni se guarda nada.</p>
        {Object.keys(CASOS).map((c) => <button key={c} type="button" className="pv-btn pv-cobrar" onClick={ver(c)}>{c}</button>)}
      </div>
      {venta && <CobroListo venta={venta} envio="ok" onSiguiente={() => setVenta(null)} />}
    </div>
  );
}
