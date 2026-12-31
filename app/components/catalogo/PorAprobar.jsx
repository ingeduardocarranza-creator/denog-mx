'use client';

import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { FotoGrande } from '@/app/components/pos/ProductoFoto';
import { api, subirArchivo } from '@/lib/catalogo/api';
import { costoDeUsd, impuestoDeCategoria, pesos, precioSugerido, redondo } from '@/lib/catalogo/costo';
import { BotonArchivo, Categoria, Foto, Impuestos, Moneda, Paso } from './Piezas';

const deTienda = (p) => !p.creador?.nombre && (p.costo_usd != null || /whatsapp-tienda/.test(p.imagen_url || ''));
const SIN_NOMBRE = /revisar foto/i;

// Lo que falta por poner a la venta: lo que Lalo manda por WhatsApp a nombre de
// TIENDA y lo que agregan los colaboradores. Todo se revisa y aprueba aquí.
export default function PorAprobar({ lista, categorias, tcActual, multiplicador, preguntar, avisar, onCambio, onEliminar }) {
  const [tc, setTc] = useState(String(tcActual));
  const [cambios, setCambios] = useState({});   // id → lo que se ha tocado
  const [marcas, setMarcas] = useState([]);
  const [ocupado, setOcupado] = useState({});   // id → qué está pasando
  const [errores, setErrores] = useState({});
  const [grande, setGrande] = useState(null);

  // Lo guardado + lo que se tocó + lo que se calcula solo.
  const datosDe = (p) => {
    const c = cambios[p.id] || {};
    const categoria = c.categoria ?? p.categoria ?? '';
    const moneda = c.moneda ?? (p.costo_usd == null && Number(p.costo) > 0 ? 'mxn' : 'usd');
    const usd = c.usd ?? (p.costo_usd != null ? String(p.costo_usd) : '');
    const mxn = c.mxn ?? (Number(p.costo) > 0 ? String(p.costo) : '');
    const pct = c.pct ?? p.costo_impuesto_pct ?? impuestoDeCategoria(categoria);
    const costo = moneda === 'mxn' ? Number(mxn) || 0 : costoDeUsd(usd, pct, p.costo_tipo_cambio && c.usd == null ? p.costo_tipo_cambio : tc);
    const puesto = c.precio ?? (Number(p.precio_venta) > 0 ? String(p.precio_venta) : null);
    const sugerido = precioSugerido(costo, multiplicador(categoria));
    return {
      nombre: c.nombre ?? p.nombre ?? '', descripcion: c.descripcion ?? p.descripcion ?? '', imagen: c.imagen ?? p.imagen_url ?? '', categoria, moneda, usd, mxn, pct, costo,
      precio: puesto ?? (sugerido ? String(sugerido) : ''), esSugerido: puesto == null && sugerido > 0, stock: c.stock ?? (Number(p.stock) || 0),
    };
  };
  const pon = (id, x) => { setCambios((s) => ({ ...s, [id]: { ...s[id], ...x } })); setErrores((e) => ({ ...e, [id]: '' })); };

  const falta = (d) => (!d.nombre.trim() || SIN_NOMBRE.test(d.nombre) ? 'Ponle nombre' : !(Number(d.precio) > 0) ? 'Falta el precio' : !d.categoria ? 'Elige la categoría' : !(d.stock > 0) ? 'Di cuántas piezas hay' : '');

  const aprobar = async (p) => {
    const d = datosDe(p);
    const f = falta(d);
    if (f) { setErrores((e) => ({ ...e, [p.id]: f })); return false; }
    setOcupado((o) => ({ ...o, [p.id]: 'Aprobando…' }));
    try {
      const enUsd = d.moneda === 'usd' && Number(d.usd) > 0;
      await api('PATCH', {
        id: p.id, nombre: d.nombre.trim(), categoria: d.categoria, descripcion: d.descripcion.trim() || null, imagen_url: d.imagen || null, precio_venta: Number(d.precio), stock: d.stock,
        costo: d.costo, costo_usd: enUsd ? Number(d.usd) : null, costo_impuesto_pct: enUsd ? Number(d.pct) || 0 : null,
        costo_tipo_cambio: enUsd ? Number(p.costo_tipo_cambio && cambios[p.id]?.usd == null ? p.costo_tipo_cambio : tc) : null,
        activo: true, mostrar_en_mercadito: true, pendiente_aprobacion: false,
      });
      return true;
    } catch (e) {
      setErrores((x) => ({ ...x, [p.id]: e.message }));
      return false;
    } finally {
      setOcupado((o) => ({ ...o, [p.id]: '' }));
    }
  };
  const aprobarVarios = async (cuales) => {
    let n = 0;
    for (const p of cuales) if (await aprobar(p)) n += 1;
    if (n) avisar(n === 1 ? 'Aprobado. Ya está a la venta.' : `${n} aprobados. Ya están a la venta.`);
    setMarcas((m) => m.filter((i) => !cuales.some((p) => p.id === i)));
    if (n) onCambio();
  };

  const leerFoto = async (p, url) => {
    setOcupado((o) => ({ ...o, [p.id]: 'Leyendo la foto…' }));
    try {
      const r = await api('POST', { imagen_url: url }, '/autollenar');
      if (r.encontrado) pon(p.id, { nombre: r.nombre, descripcion: r.descripcion, ...(r.categoria ? { categoria: r.categoria } : {}) });
      else setErrores((e) => ({ ...e, [p.id]: r.aviso || 'No se alcanzó a reconocer. Escríbelo a mano.' }));
    } catch (e) { setErrores((x) => ({ ...x, [p.id]: e.message })); }
    setOcupado((o) => ({ ...o, [p.id]: '' }));
  };
  const ponerFoto = async (p, [archivo]) => {
    setOcupado((o) => ({ ...o, [p.id]: 'Subiendo la foto…' }));
    try { pon(p.id, { imagen: await subirArchivo(archivo) }); } catch (e) { setErrores((x) => ({ ...x, [p.id]: e.message })); }
    setOcupado((o) => ({ ...o, [p.id]: '' }));
  };

  if (!lista.length) {
    return (
      <section className="pv-vidrio ct-nada">
        <p className="ct-h2">Nada por aprobar</p>
        <p style={{ marginTop: 6 }}>Aquí llega solo lo que mandas por WhatsApp a nombre de TIENDA (la foto y el precio en dólares)<br />y lo que agregan tus colaboradores.</p>
      </section>
    );
  }
  const elegidos = lista.filter((p) => marcas.includes(p.id));
  const listos = lista.filter((p) => !falta(datosDe(p)));
  return (
    <>
      <section className="pv-vidrio ct-barra">
        <div className="ct-fila1 ct-aprob">
          <label className="ct-elegir">Tipo de cambio<span className="ct-cel"><input type="number" inputMode="decimal" step="0.01" min="0" value={tc} onChange={(e) => setTc(e.target.value)} /></span></label>
          <p className="pv-suave">Con esto se calcula tu costo en pesos. El precio sugerido es lo que normalmente cobras en cada categoría.</p>
          <button type="button" className="pv-claro" onClick={() => setMarcas(marcas.length === lista.length ? [] : lista.map((p) => p.id))}>{marcas.length === lista.length ? 'Quitar marcas' : 'Marcar todos'}</button>
          {elegidos.length > 0
            ? <><button type="button" className="pv-claro ct-rojo" onClick={() => onEliminar(elegidos)}>Eliminar {elegidos.length}</button><button type="button" className="pv-btn" onClick={() => aprobarVarios(elegidos)}>Aprobar {elegidos.length}</button></>
            : listos.length > 1 && (
              <button type="button" className="pv-btn" onClick={async () => { if (await preguntar({ titulo: `¿Aprobar los ${listos.length} que ya están completos?`, texto: 'Quedan a la venta en la tienda y en el Mercadito con los precios que se ven.', si: 'Aprobarlos' })) aprobarVarios(listos); }}>Aprobar los {listos.length} listos</button>
            )}
        </div>
      </section>
      {lista.map((p) => {
        const d = datosDe(p), marcado = marcas.includes(p.id), haciendo = ocupado[p.id];
        const gana = Number(d.precio) - d.costo;
        return (
          <article key={p.id} className="pv-vidrio ct-pend">
            <div className="ct-pfoto">
              {d.imagen ? <button type="button" className="ct-ver" aria-label="Ver la foto en grande" onClick={() => setGrande({ url: d.imagen, descripcion: d.nombre })}><Foto url={d.imagen} /></button> : <Foto />}
              <BotonArchivo className="ct-cam" disabled={!!haciendo} onArchivos={(l) => ponerFoto(p, l)}>{d.imagen ? 'Cambiar foto' : 'Poner foto'}</BotonArchivo>
            </div>
            <div className="ct-pdatos">
              <div className="ct-linea">
                <span className={`ct-aviso ${deTienda(p) ? 'ct-v' : 'ct-g'}`}>{deTienda(p) ? 'Lo mandaste por WhatsApp a TIENDA' : p.creador?.nombre ? `Lo agregó ${p.creador.nombre}` : 'Capturado aquí'}</span>
                <button type="button" className="pv-casilla" aria-pressed={marcado} aria-label={`Marcar ${d.nombre}`} onClick={() => setMarcas(marcado ? marcas.filter((i) => i !== p.id) : [...marcas, p.id])}>{marcado && <Check size={18} aria-hidden />}</button>
              </div>
              <div className="ct-pdos">
                <label className="ct-ec">Nombre<textarea rows={2} value={d.nombre} onChange={(e) => pon(p.id, { nombre: e.target.value })} /></label>
                <Categoria valor={d.categoria} categorias={categorias} onCambiar={(v) => pon(p.id, { categoria: v })} />
              </div>
              {d.imagen && (SIN_NOMBRE.test(d.nombre) || !d.descripcion) && <button type="button" className="ct-liga ct-magia" disabled={!!haciendo} onClick={() => leerFoto(p, d.imagen)}><Sparkles size={17} aria-hidden />Llenar nombre y descripción con la foto</button>}
              <div className="ct-tres">
                <div className="ct-caja"><label><span className="ct-t">Lo que pagaste</span><span className="ct-num">$<input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" value={d.moneda === 'mxn' ? d.mxn : d.usd} onChange={(e) => pon(p.id, { [d.moneda === 'mxn' ? 'mxn' : 'usd']: e.target.value })} /><em>{d.moneda === 'mxn' ? 'MXN' : 'USD'}</em></span></label></div>
                <div className="ct-caja"><span className="ct-t">Piezas</span><Paso valor={d.stock} nombre={d.nombre} onCambiar={(n) => pon(p.id, { stock: n })} /></div>
                <label className={`ct-caja ${d.precio ? '' : 'ct-falta'}`}><span className="ct-t">{d.esSugerido ? 'Precio sugerido' : 'Precio'}</span><span className="ct-num">$<input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" value={d.precio} onChange={(e) => pon(p.id, { precio: e.target.value })} /></span></label>
              </div>
              <details className="ct-porcat">
                <summary>{d.costo > 0 ? <>Te cuesta {pesos(d.costo)}{gana > 0 && <> · ganas <b className="ct-verde">{redondo(gana)}</b></>}{gana < 0 && Number(d.precio) > 0 && <> · <b className="ct-rojo">pierdes {redondo(-gana)}</b></>}</> : 'Sin costo. Escríbelo para saber cuánto ganas'}</summary>
                <div className="ct-cot"><div style={{ gridColumn: '1/-1' }}><Moneda valor={d.moneda} onCambiar={(v) => pon(p.id, { moneda: v })} /></div>{d.moneda === 'usd' && <Impuestos pct={d.pct} onCambiar={(v) => pon(p.id, { pct: v })} />}
                  <label className="ct-ec" style={{ gridColumn: '1/-1' }}>Descripción para el Mercadito<textarea rows={2} value={d.descripcion} onChange={(e) => pon(p.id, { descripcion: e.target.value })} /></label>
                </div>
              </details>
              {errores[p.id] && <p className="ct-error" role="alert">{errores[p.id]}</p>}
              <div className="ct-pbot">
                <button type="button" className="pv-claro ct-rojo" disabled={!!haciendo} onClick={() => onEliminar([p])}>Eliminar</button>
                <button type="button" className="pv-btn" disabled={!!haciendo} onClick={() => aprobarVarios([p])}>{haciendo || 'Aprobar y poner a la venta'}</button>
              </div>
            </div>
          </article>
        );
      })}
      {grande && <FotoGrande foto={grande} onCerrar={() => setGrande(null)} />}
    </>
  );
}
