'use client';

// Lo que abre el celular al escanear el QR del registro rápido: un botón para
// tomar fotos que caen solas en la computadora.
import '@/app/components/pos/vidrio.css';
import '@/app/components/catalogo/catalogo.css';
import { useState } from 'react';
import { Camera, Check } from 'lucide-react';
import { api, subirArchivo } from '@/lib/catalogo/api';
import { BotonArchivo } from '@/app/components/catalogo/Piezas';

export default function CamaraDelCelular() {
  const [enviadas, setEnviadas] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const mandar = async (archivos) => {
    setOcupado(true);
    setError('');
    const t = new URLSearchParams(location.search).get('t');
    try {
      for (const a of archivos) {
        const url = await subirArchivo(a);
        await api('POST', { t, url }, '/fotos-celular');
        setEnviadas((l) => [url, ...l]);
      }
    } catch (e) { setError(e.message); }
    setOcupado(false);
  };
  return (
    <div className="pv ct">
      <div className="pv-marco" style={{ maxWidth: 520 }}>
        <section className="pv-vidrio ct-celu">
          <h1 className="ct-h2">Fotos para el catálogo</h1>
          <p className="pv-suave">Toma la foto y aparece sola en tu computadora, en el artículo que estás registrando.</p>
          <BotonArchivo varios className="pv-btn pv-cobrar" disabled={ocupado} onArchivos={mandar}><Camera size={26} aria-hidden />{ocupado ? 'Mandando…' : 'Tomar foto'}</BotonArchivo>
          {error && <p className="ct-error" role="alert">{error}</p>}
          {enviadas.length > 0 && <p className="ct-lleno" role="status"><Check size={18} aria-hidden />{enviadas.length === 1 ? 'Ya está en tu computadora.' : `${enviadas.length} fotos en tu computadora.`}</p>}
          <div className="ct-minis">{enviadas.map((u) => <span key={u}><img src={u} alt="" /></span>)}</div>
        </section>
      </div>
    </div>
  );
}
