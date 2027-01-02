'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { miniatura } from '@/lib/fotos/miniatura';

const PALETA_CATEGORIAS = ['#38bdf8', '#818cf8', '#34d399', '#f472b6', '#facc15', '#fb7185', '#a78bfa', '#f59e0b'];

export const colorParaCategoria = (categoria) => {
  const str = categoria || '';
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return PALETA_CATEGORIAS[hash % PALETA_CATEGORIAS.length];
};

// Con `onAmpliar`, tocar la foto la abre en grande.
export default function ProductoFoto({ imagenUrl, categoria, nombre = '', size = 46, onAmpliar }) {
  const [fallo, setFallo] = useState(false);
  const [original, setOriginal] = useState(false);
  const chica = miniatura(imagenUrl);
  const color = colorParaCategoria(categoria);
  if (imagenUrl && !fallo) {
    const foto = (
      <img
        src={original ? imagenUrl : chica}
        alt=""
        // El catálogo es largo: solo se bajan las fotos que se alcanzan a ver.
        loading="lazy"
        decoding="async"
        onError={() => (original || chica === imagenUrl ? setFallo(true) : setOriginal(true))}
        style={{ flex: 'none', width: size, height: size, borderRadius: Math.round(size * 0.24), objectFit: 'cover', background: '#fff', border: `1px solid ${color}55` }}
      />
    );
    if (!onAmpliar) return foto;
    return <button type="button" aria-label={`Ver foto de ${nombre}`} onClick={() => onAmpliar({ url: imagenUrl, descripcion: nombre })} style={{ flex: 'none', cursor: 'zoom-in' }}>{foto}</button>;
  }
  return (
    <div style={{ flex: 'none', width: size, height: size, borderRadius: Math.round(size * 0.24), background: color + '22', border: `1px solid ${color}55`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.45 }}>
      📦
    </div>
  );
}

// La foto en grande, encima de todo. `foto` = { url, descripcion }.
export function FotoGrande({ foto, onCerrar }) {
  return (
    <div className="pv-velo" role="dialog" aria-modal="true" aria-label={foto.descripcion} onClick={onCerrar}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, cursor: 'zoom-out' }}>
      <div className="pv-ventana" onClick={(e) => e.stopPropagation()} style={{ padding: 14, width: 'min(600px, 100%)', cursor: 'default' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: '0 4px 12px 6px' }}>
          <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>{foto.descripcion}</div>
          <button type="button" className="pv-claro pv-cant" aria-label="Cerrar" autoFocus onClick={onCerrar}><X size={19} aria-hidden /></button>
        </div>
        <img src={foto.url} alt={foto.descripcion} style={{ display: 'block', width: '100%', maxHeight: '74vh', objectFit: 'contain', borderRadius: 18 }} />
      </div>
    </div>
  );
}
