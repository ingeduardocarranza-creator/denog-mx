'use client';

// Ventanas de apoyo: agregar talla o color, juntar varios y editar categorías.
import { useState } from 'react';
import { nombreCompleto, tituloDe } from '@/lib/mercadito/variantes';
import { api } from '@/lib/catalogo/api';
import { codigoNuevo, mismoCodigo, pesos } from '@/lib/catalogo/costo';
import { Cerrar, Paso, Ventana } from './Piezas';

const Cabeza = ({ titulo, onCerrar }) => <div className="ct-linea"><h2 className="ct-h2">{titulo}</h2><Cerrar onClick={onCerrar} /></div>;

// Copia costo, precio y foto; solo se escribe cómo se llama y cuántas hay.
export function NuevaVariante({ cabeza, base, productos, preguntar, avisar, onCerrar, onListo }) {
  const [d, setD] = useState({ deCabeza: '', variante: '', stock: 1, precio: String(base.precio_venta || ''), codigo: '' });
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const campo = (k) => ({ value: d[k], onChange: (e) => setD({ ...d, [k]: e.target.value }) });
  const titulo = tituloDe(cabeza);
  const guardar = async () => {
    if (!cabeza.variante && !d.deCabeza.trim()) return setError('Escribe la talla o el color del que ya tienes.');
    if (!d.variante.trim()) return setError('Escribe la talla o el color nuevo.');
    if (!(Number(d.precio) > 0)) return setError('Escribe el precio.');
    const codigo = d.codigo.trim();
    const repetido = codigo && productos.find((x) => mismoCodigo(x.codigo_barras, codigo));
    if (repetido && !(await preguntar({ titulo: 'Ese código ya está en otro artículo', texto: `Lo tiene «${repetido.nombre}».`, si: 'Guardar de todos modos' }))) return;
    setOcupado(true);
    try {
      if (!cabeza.variante) await api('PATCH', { id: cabeza.id, variante: d.deCabeza.trim(), nombre: nombreCompleto(cabeza.nombre, d.deCabeza) });
      const r = await api('POST', {
        nombre: nombreCompleto(titulo, d.variante), variante: d.variante.trim(), grupo_id: cabeza.id, codigo_barras: codigo || codigoNuevo(), precio_venta: Number(d.precio), stock: d.stock,
        costo: Number(base.costo) || 0, costo_usd: base.costo_usd ?? null, costo_tipo_cambio: base.costo_tipo_cambio ?? null, costo_impuesto_pct: base.costo_impuesto_pct ?? null, comision_pct: base.comision_pct ?? null,
        categoria: cabeza.categoria, imagen_url: base.imagen_url || cabeza.imagen_url || null, video_url: base.video_url || cabeza.video_url || null,
        activo: true, mostrar_en_mercadito: !!cabeza.mostrar_en_mercadito, descripcion: null, galeria: [], pendiente_aprobacion: false,
      });
      avisar('Se agregó. Si la foto es distinta, cámbiala aquí.');
      onListo(r.id);
    } catch (e) { setError(e.message); setOcupado(false); }
  };
  return (
    <Ventana titulo="Agregar talla o color" onCerrar={onCerrar}>
      <div className="ct-ficha">
        <Cabeza titulo="Agregar talla o color" onCerrar={onCerrar} />
        <p className="pv-suave">{titulo}. Se copian el costo{Number(base.costo) > 0 ? ` (${pesos(base.costo)})` : ''}, la foto y la categoría.</p>
        {!cabeza.variante && <label className="ct-ec">El que ya tienes, ¿qué talla o color es?<input autoFocus placeholder="Ej. Azul" {...campo('deCabeza')} /></label>}
        <label className="ct-ec">El nuevo, ¿qué talla o color es?<input autoFocus={!!cabeza.variante} placeholder="Ej. Rosa, o Talla M" {...campo('variante')} /></label>
        <div className="ct-grande">
          <label className="ct-caja"><span className="ct-t">Precio</span><span className="ct-num">$<input type="number" inputMode="decimal" step="0.01" min="0" {...campo('precio')} /></span></label>
          <div className="ct-caja"><span className="ct-t">Piezas</span><Paso valor={d.stock} onCambiar={(n) => setD({ ...d, stock: n })} /></div>
        </div>
        <label className="ct-ec">Código de barras<input placeholder="Vacío: se genera uno" {...campo('codigo')} /></label>
        {error && <p className="ct-error" role="alert">{error}</p>}
        <div className="ct-guardar"><button type="button" className="pv-claro" onClick={onCerrar}>Cancelar</button><button type="button" className="pv-btn" disabled={ocupado} onClick={guardar}>{ocupado ? 'Guardando…' : 'Agregar'}</button></div>
      </div>
    </Ventana>
  );
}

export function Juntar({ articulos, avisar, onCerrar, onListo }) {
  const [titulo, setTitulo] = useState(articulos[0].nombre);
  const [nombres, setNombres] = useState({});
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const guardar = async () => {
    if (!titulo.trim()) return setError('Escribe el nombre del artículo.');
    if (articulos.some((p) => !nombres[p.id]?.trim())) return setError('Escribe la talla o el color de cada uno.');
    setOcupado(true);
    try {
      await api('PATCH', { accion: 'agrupar', titulo, miembros: articulos.map((p) => ({ id: p.id, variante: nombres[p.id] })) });
      avisar(`Listo: ${articulos.length} quedaron juntos en «${titulo.trim()}».`);
      onListo();
    } catch (e) { setError(e.message); setOcupado(false); }
  };
  return (
    <Ventana titulo="Juntar como tallas o colores" onCerrar={onCerrar}>
      <div className="ct-ficha">
        <Cabeza titulo="Juntar como tallas o colores" onCerrar={onCerrar} />
        <p className="pv-suave">En el Mercadito salen como una sola publicación. Cada uno conserva su precio, piezas y código.</p>
        <label className="ct-ec">Nombre para todos<input value={titulo} onChange={(e) => setTitulo(e.target.value)} /></label>
        {articulos.map((p) => <label key={p.id} className="ct-ec">{p.nombre}<input placeholder="Talla o color. Ej. Rosa" value={nombres[p.id] || ''} onChange={(e) => setNombres({ ...nombres, [p.id]: e.target.value })} /></label>)}
        {error && <p className="ct-error" role="alert">{error}</p>}
        <div className="ct-guardar"><button type="button" className="pv-claro" onClick={onCerrar}>Cancelar</button><button type="button" className="pv-btn" disabled={ocupado} onClick={guardar}>{ocupado ? 'Juntando…' : 'Juntar'}</button></div>
      </div>
    </Ventana>
  );
}

export function EditarCategorias({ categorias, productos, preguntar, avisar, onCerrar, onCambio, onOcultar }) {
  const [edita, setEdita] = useState(null); // { viejo, nuevo }
  const [error, setError] = useState('');
  const cuantos = (c) => productos.filter((p) => p.categoria === c).length;
  const guardar = async () => {
    const { viejo } = edita, nuevo = edita.nuevo.trim();
    if (!nuevo || nuevo === viejo) return setEdita(null);
    const ids = productos.filter((p) => p.categoria === viejo).map((p) => p.id);
    const existe = categorias.includes(nuevo);
    const ok = await preguntar(existe
      ? { titulo: `¿Juntar «${viejo}» con «${nuevo}»?`, texto: `Los ${ids.length} artículos de «${viejo}» pasan a «${nuevo}».`, si: 'Juntarlas' }
      : { titulo: `¿Cambiar el nombre a «${nuevo}»?`, texto: `Se cambia en ${ids.length} ${ids.length === 1 ? 'artículo' : 'artículos'} de «${viejo}».`, si: 'Cambiar nombre' });
    if (!ok) return;
    try {
      if (ids.length) await api('PATCH', { ids, categoria: nuevo });
      setEdita(null);
      setError('');
      avisar(existe ? `«${viejo}» se juntó con «${nuevo}».` : `Ahora se llama «${nuevo}».`);
      onCambio(viejo, nuevo);
    } catch (e) { setError(e.message); }
  };
  return (
    <Ventana titulo="Editar categorías" onCerrar={onCerrar}>
      <div className="ct-ficha">
        <Cabeza titulo="Editar categorías" onCerrar={onCerrar} />
        <p className="pv-suave">Para juntar dos, cambia el nombre de una por el de la otra. Una nueva se crea al ponérsela a un artículo.</p>
        {error && <p className="ct-error" role="alert">{error}</p>}
        <div>
          {categorias.map((c) => (
            <div key={c} className="ct-linea">
              {edita?.viejo === c
                ? <><label className="ct-ec" style={{ flex: 1 }}><input autoFocus aria-label={`Nombre nuevo de ${c}`} value={edita.nuevo} onChange={(e) => setEdita({ viejo: c, nuevo: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') guardar(); }} /></label><button type="button" className="pv-btn" onClick={guardar}>Guardar</button></>
                : <><div className="ct-d">{c}<small>{cuantos(c)} {cuantos(c) === 1 ? 'artículo' : 'artículos'}</small></div><button type="button" className="ct-liga" onClick={() => setEdita({ viejo: c, nuevo: c })}>Cambiar nombre</button>{cuantos(c) === 0 && <button type="button" className="ct-liga ct-rojo" onClick={() => onOcultar(c)}>Quitar</button>}</>}
            </div>
          ))}
        </div>
      </div>
    </Ventana>
  );
}
