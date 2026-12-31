'use client';

import { useState } from 'react';
import { ChevronRight, Plus, X } from 'lucide-react';
import { FotoGrande } from '@/app/components/pos/ProductoFoto';
import { nombreCompleto, tituloDe } from '@/lib/mercadito/variantes';
import { api, subirArchivo } from '@/lib/catalogo/api';
import { codigoNuevo, costoDeUsd, cotizacionDe, mismoCodigo, pesos, piezas, redondo } from '@/lib/catalogo/costo';
import { BotonArchivo, BotonMasFotos, Categoria, Cerrar, Foto, Impuestos, Interruptor, Moneda, Paso, Ventana } from './Piezas';

const ETIQUETAS = {
  stock: 'Piezas', costo: 'Costo', precio_venta: 'Precio', activo: 'A la venta', mostrar_en_mercadito: 'En el Mercadito', nombre: 'Nombre', categoria: 'Categoría',
  codigo_barras: 'Código', imagen_url: 'Foto', descripcion: 'Descripción', galeria: 'Fotos extra', pendiente_aprobacion: 'Por aprobar', costo_usd: 'Costo en dólares', grupo_id: 'Grupo', variante: 'Talla o color',
};
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const verValor = (campo, v) => {
  if (v === null || v === undefined || v === '') return 'nada';
  if (typeof v === 'boolean') return v ? 'sí' : 'no';
  if (['imagen_url', 'descripcion', 'galeria'].includes(campo)) return 'cambió';
  return ['costo', 'precio_venta', 'costo_usd'].includes(campo) ? pesos(v) : String(v);
};
// La bitácora ya guarda la hora de Hermosillo: se muestra tal cual.
const fecha = (s) => {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/);
  return m ? `${Number(m[3])} ${MESES[m[2] - 1]}, ${m[4]}` : '';
};

const borradorDe = (p, tcActual) => {
  const c = cotizacionDe(p, tcActual);
  return {
    titulo: tituloDe(p), variante: p.variante || '', codigo: p.codigo_barras || '', categoria: p.categoria || '', precio: String(p.precio_venta ?? ''), stock: Number(p.stock) || 0,
    activo: !!p.activo, mercadito: !!p.mostrar_en_mercadito, descripcion: p.descripcion || '', galeria: (p.galeria || []).filter(Boolean), imagen: p.imagen_url || '', video: p.video_url || '',
    comision: p.comision_pct != null ? String(p.comision_pct) : '', moneda: p.costo_usd == null && Number(p.costo) > 0 ? 'mxn' : 'usd', mxn: Number(p.costo) > 0 ? String(p.costo) : '', ...c,
  };
};
const COSTO = ['moneda', 'mxn', 'usd', 'pct', 'tc'];

export default function Ficha({ p, grupo, productos, categorias, tcActual, propuesta, preguntar, avisar, onVer, onCerrar, onGuardado, onVariante, onDuplicar, onEliminar, onSacar }) {
  const [inicial] = useState(() => borradorDe(p, tcActual));
  const [d, setD] = useState(() => (propuesta ? { ...inicial, precio: String(propuesta) } : inicial));
  const [todo, setTodo] = useState(false);
  const [abierto, setAbierto] = useState('');
  const [verCosto, setVerCosto] = useState(false);
  const [subiendo, setSubiendo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [hist, setHist] = useState(null);
  const [grande, setGrande] = useState(null);
  const pon = (k) => (v) => setD((x) => ({ ...x, [k]: v }));
  const campo = (k) => ({ value: d[k], onChange: (e) => pon(k)(e.target.value) });

  const hijo = p.grupo_id != null;
  const cabeza = grupo.find((x) => x.grupo_id == null) || p;
  const costoTocado = COSTO.some((k) => String(d[k]) !== String(inicial[k]));
  const costo = !costoTocado ? Number(p.costo) || 0 : d.moneda === 'mxn' ? Number(d.mxn) || 0 : costoDeUsd(d.usd, d.pct, d.tc);
  const precio = Number(d.precio) || 0;
  const deja = precio > 0 ? Math.round(((precio - costo) / precio) * 100) : 0;
  const sucio = JSON.stringify(d) !== JSON.stringify(inicial);

  const salir = async (seguir) => {
    if (sucio && !(await preguntar({ titulo: '¿Salir sin guardar?', texto: 'Cambiaste algo en este artículo y todavía no se guarda.', si: 'Salir sin guardar', no: 'Seguir aquí' }))) return;
    seguir();
  };

  const subir = (donde, carpeta, listo) => async (archivos) => {
    setSubiendo(donde);
    setError('');
    try { for (const a of archivos) listo(await subirArchivo(a, carpeta)); } catch (e) { setError(e.message); }
    setSubiendo('');
  };

  // Solo se mandan los campos que cambiaron: así no se pisa una venta que haya
  // bajado piezas mientras la ficha estaba abierta.
  const guardar = async () => {
    const titulo = d.titulo.trim();
    if (!titulo) return setError('Escribe el nombre del artículo.');
    if (!(precio > 0)) return setError('Escribe el precio de venta.');
    if (p.variante && !d.variante.trim()) return setError('Escribe la talla o el color.');
    const codigo = d.codigo.trim();
    const repetido = codigo && codigo !== inicial.codigo ? productos.find((x) => x.id !== p.id && mismoCodigo(x.codigo_barras, codigo)) : null;
    if (repetido && !(await preguntar({ titulo: 'Ese código ya está en otro artículo', texto: `El código ${codigo} ya lo tiene «${repetido.nombre}».`, si: 'Guardar de todos modos' }))) return;

    const c = {};
    const nombre = nombreCompleto(titulo, d.variante);
    if (nombre !== p.nombre) c.nombre = nombre;
    if (d.variante.trim() !== (p.variante || '')) c.variante = d.variante.trim() || null;
    if (d.codigo !== inicial.codigo) c.codigo_barras = codigo || codigoNuevo();
    if (d.categoria !== inicial.categoria) c.categoria = d.categoria;
    if (precio !== Number(p.precio_venta)) c.precio_venta = precio;
    if (d.stock !== inicial.stock) c.stock = d.stock;
    if (d.activo !== inicial.activo) c.activo = d.activo;
    if (d.mercadito !== inicial.mercadito) c.mostrar_en_mercadito = d.mercadito;
    if (d.descripcion !== inicial.descripcion) c.descripcion = d.descripcion.trim() || null;
    if (JSON.stringify(d.galeria) !== JSON.stringify(inicial.galeria)) c.galeria = d.galeria;
    if (d.imagen !== inicial.imagen) c.imagen_url = d.imagen || null;
    if (d.video !== inicial.video) c.video_url = d.video || null;
    if (d.comision !== inicial.comision) c.comision_pct = d.comision === '' ? null : Math.min(100, Math.max(0, Number(d.comision) || 0));
    if (costoTocado) {
      const enUsd = d.moneda === 'usd' && Number(d.usd) > 0;
      Object.assign(c, { costo, costo_usd: enUsd ? Number(d.usd) : null, costo_tipo_cambio: enUsd ? Number(d.tc) : null, costo_impuesto_pct: enUsd ? Number(d.pct) || 0 : null });
    }
    if (!Object.keys(c).length) return onCerrar();

    setGuardando(true);
    setError('');
    try {
      await api('PATCH', { id: p.id, ...c });
      // Al volver a tener piezas, la base lo publica sola en el Mercadito. Si
      // aquí quedó apagado, se respeta.
      if (!d.mercadito && d.activo && inicial.stock <= 0 && d.stock > 0) await api('PATCH', { id: p.id, mostrar_en_mercadito: false });
      // El nombre del grupo es el de su cabeza: las demás opciones lo siguen.
      if (!hijo && c.nombre) {
        for (const h of grupo) if (h.id !== p.id && h.nombre !== nombreCompleto(titulo, h.variante)) await api('PATCH', { id: h.id, nombre: nombreCompleto(titulo, h.variante) });
      }
      avisar('Guardado.');
      onGuardado();
    } catch (e) {
      setError(`No se guardó: ${e.message}`);
      setGuardando(false);
    }
  };

  const verHistorial = async () => {
    if (hist) return;
    setHist({ cargando: true, items: [] });
    try { setHist({ items: (await api('GET', null, `?historial=${p.id}`)).items }); } catch (e) { setHist({ items: [], error: e.message }); }
  };

  const cotizador = (
    <div className="ct-cot">
      <div style={{ gridColumn: '1/-1' }}><Moneda valor={d.moneda} onCambiar={pon('moneda')} /></div>
      {d.moneda === 'mxn'
        ? <label style={{ gridColumn: '1/-1' }}>Lo que pagaste en pesos<span className="ct-cel">$<input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" {...campo('mxn')} /></span></label>
        : (
          <>
            <label>Dólares<span className="ct-cel">$<input type="number" inputMode="decimal" step="0.01" min="0" placeholder="14.99" {...campo('usd')} /></span></label>
            <label>Tipo de cambio<span className="ct-cel"><input type="number" inputMode="decimal" step="0.01" min="0" {...campo('tc')} /></span></label>
            <Impuestos pct={d.pct} onCambiar={pon('pct')} />
          </>
        )}
    </div>
  );
  const resumenCosto = costo > 0
    ? <>Te costó {pesos(costo)}<small>{precio >= costo ? `Ganas ${redondo(precio - costo)} por pieza (${deja}%)` : `Pierdes ${redondo(costo - precio)} por pieza`}</small></>
    : <>Falta el costo<small>Escríbelo en dólares o en pesos</small></>;
  const venta = (
    <div className="ct-caja">
      <Interruptor titulo="A la venta" puesto={d.activo} onCambiar={pon('activo')} detalle={!d.activo ? 'Pausado' : d.stock > 0 ? 'Se puede cobrar en el punto de venta' : 'Activo, pero sin piezas'} />
      <Interruptor titulo="En el Mercadito" puesto={d.mercadito} onCambiar={pon('mercadito')} detalle={!d.mercadito ? 'Los clientes no lo ven' : d.stock > 0 && d.activo ? 'Los clientes lo ven en línea' : 'Oculto hasta que esté a la venta y haya piezas'} />
    </div>
  );

  const nf = (d.imagen ? 1 : 0) + (hijo ? 0 : d.galeria.length);
  const cuadros = [
    ['fotos', 'Fotos y video', `${nf ? `${nf} ${nf === 1 ? 'foto' : 'fotos'}` : 'Sin foto'}, ${d.video ? 'con video' : 'sin video'}`, () => (
      <>
        <div className="ct-efotos">
          {d.imagen && <div><img src={d.imagen} alt="Foto principal" onClick={() => setGrande({ url: d.imagen, descripcion: d.titulo })} /><span>Principal</span><button type="button" aria-label="Quitar foto principal" onClick={() => pon('imagen')('')}><X size={16} aria-hidden /></button></div>}
          {!d.imagen && <BotonArchivo className="ct-vacia" disabled={!!subiendo} onArchivos={subir('foto', undefined, pon('imagen'))}><Plus size={20} aria-hidden />Foto principal</BotonArchivo>}
          {!hijo && d.galeria.map((u, i) => <div key={u}><img src={u} alt={`Foto ${i + 2}`} onClick={() => setGrande({ url: u, descripcion: d.titulo })} /><button type="button" aria-label={`Quitar foto ${i + 2}`} onClick={() => pon('galeria')(d.galeria.filter((x) => x !== u))}><X size={16} aria-hidden /></button></div>)}
          {!hijo && d.galeria.length < 2 && <BotonArchivo varios className="ct-vacia" disabled={!!subiendo} onArchivos={subir('extra', 'mercadito', (u) => setD((x) => (x.galeria.length < 2 ? { ...x, galeria: [...x.galeria, u] } : x)))}><Plus size={20} aria-hidden />Agregar</BotonArchivo>}
        </div>
        {!hijo && <BotonMasFotos codigo={d.codigo} nombre={d.titulo} fotos={[d.imagen, ...d.galeria].filter(Boolean)} onFotos={(l) => setD((x) => { const f = [...new Set([x.imagen, ...x.galeria, ...l].filter(Boolean))].slice(0, 3); return { ...x, imagen: x.imagen || f[0] || '', galeria: f.filter((u) => u !== (x.imagen || f[0])) }; })} />}
        {d.video
          ? <div className="ct-video"><video src={d.video} controls muted playsInline /><button type="button" className="ct-liga" onClick={() => pon('video')('')}>Quitar el video</button></div>
          : <BotonArchivo tipo="video/mp4,video/webm" className="pv-claro ct-ancho" disabled={!!subiendo} onArchivos={subir('video', 'videos', pon('video'))}>{subiendo === 'video' ? 'Subiendo el video…' : 'Agregar video para la pantalla de la tienda'}</BotonArchivo>}
      </>
    )],
    ['datos', 'Nombre, categoría y código', d.categoria || 'Sin categoría', () => (
      <>
        <label className="ct-ec">Nombre<textarea rows={3} {...campo('titulo')} /></label>
        <Categoria valor={d.categoria} categorias={categorias} onCambiar={pon('categoria')} />
        <label className="ct-ec">Código de barras<input placeholder="Vacío: se genera uno" {...campo('codigo')} /></label>
      </>
    )],
    ['costo', 'Costo y ganancia', costo > 0 ? `Te costó ${pesos(costo)}, ganas ${deja}%` : 'Falta el costo', () => <><div style={{ fontWeight: 700 }} className="ct-linea"><div className="ct-d">{resumenCosto}</div></div>{cotizador}</>],
    ['venta', 'Dónde se vende', !d.activo ? 'Pausado' : d.mercadito ? 'Tienda y Mercadito' : 'Solo en la tienda', () => venta],
    ['texto', 'Descripción para el Mercadito', d.descripcion || (hijo ? cabeza.descripcion : '') || 'Sin descripción', () => (hijo
      ? <p className="pv-suave">La descripción y las fotos extra son las mismas para todas las opciones. <button type="button" className="ct-liga" onClick={() => salir(() => onVer(cabeza.id))}>Cambiarlas en {cabeza.variante || 'el principal'}</button></p>
      : <label className="ct-ec">Lo que lee el cliente<textarea rows={4} placeholder="Ej. Mantiene frío 24 horas, con popote integrado" {...campo('descripcion')} /></label>)],
    ['vars', 'Tallas y colores', grupo.length > 1 ? `${grupo.length} opciones` : 'Solo uno', () => (
      <>
        {p.variante && <label className="ct-ec">Talla o color de este<input {...campo('variante')} /></label>}
        {grupo.length > 1
          ? grupo.map((x) => <div key={x.id} className="ct-linea"><div className="ct-d">{x.variante || x.nombre}<small>{pesos(x.precio_venta)} · {piezas(x.stock || 0)}</small></div>{x.id !== p.id && <button type="button" className="ct-liga" onClick={() => salir(() => onVer(x.id))}>Abrir</button>}</div>)
          : <p className="pv-suave" style={{ fontSize: 14 }}>Cada talla o color lleva su precio, piezas y código. En el Mercadito salen juntos.</p>}
        <button type="button" className="pv-claro ct-ancho" onClick={() => salir(() => onVariante(cabeza, p))}>Agregar talla o color</button>
        {hijo && <button type="button" className="ct-liga" onClick={() => salir(() => onSacar(p))}>Sacar «{p.variante}» del grupo</button>}
      </>
    )],
    ['com', 'Comisión del colaborador', d.comision === '' ? 'La normal' : `${d.comision}% de la ganancia`, () => (
      <>
        <label className="ct-ec">Porcentaje de la ganancia<input type="number" inputMode="decimal" step="0.5" min="0" max="100" placeholder="Vacío: la normal" {...campo('comision')} /></label>
        <p className="pv-suave" style={{ fontSize: 14 }}>{d.comision !== '' && costo > 0 && precio > costo ? `Le tocan ${pesos(((precio - costo) * Number(d.comision)) / 100)} por pieza. ` : ''}Solo cuenta cuando el colaborador marca «Es mi cliente». Tú la apruebas en Chapo.</p>
      </>
    )],
    ['hist', 'Historial de cambios', 'Quién cambió qué', () => (
      <div className="ct-hist">
        {hist?.cargando && <p className="pv-suave">Cargando…</p>}
        {hist?.error && <p className="ct-rojo">{hist.error}</p>}
        {hist && !hist.cargando && !hist.error && !hist.items.length && <p className="pv-suave">Todavía no hay cambios registrados.</p>}
        {hist?.items.map((h) => (
          <div key={h.id}>
            <small>{fecha(h.ocurrio_en)} · {h.actor_nombre || 'Sistema'}</small>
            {(h.cambios || []).map((c) => <p key={c}>{ETIQUETAS[c] || c}: {verValor(c, h.antes?.[c])} → <b>{verValor(c, h.despues?.[c])}</b></p>)}
          </div>
        ))}
      </div>
    )],
  ];

  return (
    <Ventana titulo={p.nombre} onCerrar={() => salir(onCerrar)}>
      <div className="ct-ficha">
        <div className="ct-cima">
          <div>
            {d.imagen ? <button type="button" className="ct-ver" aria-label="Ver la foto en grande" onClick={() => setGrande({ url: d.imagen, descripcion: d.titulo })}><Foto url={d.imagen} /></button> : <Foto />}
            <BotonArchivo className="ct-cam" disabled={!!subiendo} onArchivos={subir('foto', undefined, pon('imagen'))}>{subiendo === 'foto' ? 'Subiendo…' : d.imagen ? 'Cambiar foto' : 'Poner foto'}</BotonArchivo>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <textarea className="ct-nom" rows={3} aria-label="Nombre" {...campo('titulo')} />
            <p className="pv-suave" style={{ fontSize: 13, padding: '4px 8px', overflowWrap: 'anywhere' }}>{d.categoria}<br />{d.codigo}</p>
          </div>
          <Cerrar onClick={() => salir(onCerrar)} />
        </div>
        {grupo.length > 1 && (
          <div>
            <p className="pv-suave ct-et" style={{ marginBottom: 7 }}>Elige cuál quieres cambiar</p>
            <div className="ct-vars">
              {grupo.map((x) => <button key={x.id} type="button" className="ct-cat" aria-pressed={x.id === p.id} onClick={() => x.id !== p.id && salir(() => onVer(x.id))}>{x.variante || 'Principal'} · {x.stock || 0}</button>)}
              <button type="button" className="ct-cat" onClick={() => salir(() => onVariante(cabeza, p))}>+ Otra</button>
            </div>
          </div>
        )}
        <div className="ct-grande">
          <label className="ct-caja"><span className="ct-t">Precio</span><span className="ct-num">$<input type="number" inputMode="decimal" step="0.01" min="0" aria-label="Precio" {...campo('precio')} /></span></label>
          <div className="ct-caja"><span className="ct-t">Piezas</span><Paso valor={d.stock} onCambiar={pon('stock')} /></div>
        </div>
        {propuesta && precio !== Number(p.precio_venta) && <p className="ct-lleno">Precio nuevo: antes {pesos(p.precio_venta)}. Se cambia hasta que guardes.</p>}
        {todo ? (
          <>
            <div className="ct-editor">
              {cuadros.map(([k, t, v, dentro]) => (
                <div key={k} className={`ct-er ${abierto === k ? 'ct-on' : ''}`}>
                  <button type="button" aria-expanded={abierto === k} onClick={() => { setAbierto(abierto === k ? '' : k); if (k === 'hist') verHistorial(); }}><span>{t}<small>{v}</small></span><ChevronRight size={20} aria-hidden /></button>
                  {abierto === k && <div className="ct-ex">{dentro()}</div>}
                </div>
              ))}
            </div>
            <div className="ct-mas">
              <button type="button" className="pv-claro" onClick={() => salir(() => onDuplicar(p))}>Duplicar</button>
              <button type="button" className="pv-claro ct-rojo" onClick={() => onEliminar([p])}>Eliminar</button>
            </div>
          </>
        ) : (
          <>
            <div className="ct-caja">
              <div className="ct-linea"><div className="ct-d">{resumenCosto}</div><button type="button" className="ct-liga" onClick={() => setVerCosto(!verCosto)}>{verCosto ? 'Cerrar' : costo > 0 ? 'Cambiar' : 'Poner'}</button></div>
              {verCosto && cotizador}
            </div>
            {venta}
          </>
        )}
        {error && <p className="ct-error" role="alert">{error}</p>}
        <div className="ct-guardar">
          <button type="button" className="pv-claro" aria-expanded={todo} onClick={() => setTodo(!todo)}>{todo ? 'Ver menos' : 'Editar todo'}</button>
          <button type="button" className="pv-btn" disabled={guardando || !!subiendo} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
      {grande && <FotoGrande foto={grande} onCerrar={() => setGrande(null)} />}
    </Ventana>
  );
}
