'use client';

// Ficha del colaborador: nombre, categoría, código, descripción, fotos y video.
// Nada de precios, costos ni piezas: el servidor tampoco se los manda. Sirve
// para agregar (p = null) y para editar.
import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Plus, ScanBarcode, X } from 'lucide-react';
import CamaraLector from '@/app/components/CamaraLector';
import { FotoGrande } from '@/app/components/pos/ProductoFoto';
import { nombreCompleto, tituloDe } from '@/lib/mercadito/variantes';
import { api, masFotos, subirArchivo } from '@/lib/catalogo/api';
import { codigoNuevo, mismoCodigo } from '@/lib/catalogo/costo';
import { BotonArchivo, BotonMasFotos, Categoria, Cerrar, Ventana } from './Piezas';

const borrador = (p, codigo = '') => ({
  titulo: p ? tituloDe(p) : '', categoria: p?.categoria || '', codigo: p?.codigo_barras || codigo,
  descripcion: p?.descripcion || '', imagen: p?.imagen_url || '', galeria: (p?.galeria || []).filter(Boolean), video: p?.video_url || '',
});
const esCodigo = (t) => /^\d{7,14}$/.test(t);

export default function FichaColaborador({ p, textoInicial = '', productos, categorias, preguntar, avisar, onVer, onCerrar, onGuardado }) {
  const nuevo = !p;
  const [inicial] = useState(() => {
    const t = textoInicial.trim();
    return nuevo && t && !esCodigo(t) ? { ...borrador(null), titulo: t } : borrador(p, t);
  });
  const [d, setD] = useState(inicial);
  const [subiendo, setSubiendo] = useState('');
  const [buscando, setBuscando] = useState('');
  const [nota, setNota] = useState(null);
  const [conFotos, setConFotos] = useState(false);  // buscando las fotos que faltan
  const [ya, setYa] = useState(null);
  const [camara, setCamara] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [grande, setGrande] = useState(null);
  const actual = useRef(d);
  useEffect(() => { actual.current = d; });
  const ultimo = useRef('');                       // último código buscado
  const pon = (k) => (v) => setD((x) => ({ ...x, [k]: v }));
  const campo = (k) => ({ value: d[k], onChange: (e) => pon(k)(e.target.value) });
  const sucio = JSON.stringify(d) !== JSON.stringify(inicial);
  const nombreDe = (x) => nombreCompleto(x.titulo.trim(), p?.variante || '');

  const salir = async (seguir) => {
    if (sucio && !(await preguntar({ titulo: '¿Salir sin guardar?', texto: 'Lo que escribiste en este artículo se pierde.', si: 'Salir sin guardar', no: 'Seguir aquí' }))) return;
    seguir();
  };

  const sumarFotos = (l) => setD((x) => {
    const f = [...new Set([x.imagen, ...x.galeria, ...l].filter(Boolean))].slice(0, 3);
    return { ...x, imagen: x.imagen || f[0] || '', galeria: f.filter((u) => u !== (x.imagen || f[0])) };
  });
  const completarFotos = async (codigo, r) => {
    setConFotos(true);
    try {
      const l = await masFotos({ codigo, nombre: r.nombre, tiene: r.foto ? [r.foto] : [] });
      if (mismoCodigo(actual.current.codigo, codigo)) sumarFotos(l);
    } catch { /* Si fallan, se ponen a mano. */ }
    setConFotos(false);
  };

  // Llena solo lo que siga vacío: nunca pisa lo que ya se escribió.
  const llenar = async (cuerpo, de) => {
    setBuscando(de);
    setNota(null);
    try {
      const r = await api('POST', cuerpo, '/autollenar');
      if (cuerpo.codigo && !mismoCodigo(actual.current.codigo, cuerpo.codigo)) return;
      if (r.encontrado) {
        setD((x) => ({ ...x, titulo: x.titulo.trim() ? x.titulo : r.nombre, categoria: x.categoria || r.categoria, descripcion: x.descripcion.trim() ? x.descripcion : r.descripcion, imagen: x.imagen || r.foto || '' }));
        setNota({ bien: true, texto: `Se llenó con ${de}. Revísalo.` });
        if (cuerpo.codigo) completarFotos(cuerpo.codigo, r);
      } else setNota({ texto: r.aviso || (de === 'el código' ? 'Ese código no se encontró. Ponle una foto y se llena con ella, o escríbelo.' : 'No se alcanzó a reconocer en la foto. Escríbelo a mano.') });
    } catch (e) { setNota({ texto: e.message }); } finally { setBuscando(''); }
  };
  const conCodigo = (texto) => {
    const t = String(texto || '').trim();
    if (!nuevo || !t || t === ultimo.current) return;
    ultimo.current = t;
    const x = productos.find((y) => mismoCodigo(y.codigo_barras, t));
    setYa(x || null);
    if (!x && esCodigo(t) && !actual.current.titulo.trim()) llenar({ codigo: t }, 'el código');
  };
  const primera = useRef(conCodigo);
  useEffect(() => {
    const t = setTimeout(() => primera.current(inicial.codigo), 0);
    return () => clearTimeout(t);
  }, [inicial.codigo]);

  const subir = (donde, carpeta, listo) => async (archivos) => {
    setSubiendo(donde);
    setError('');
    try { for (const a of archivos) await listo(await subirArchivo(a, carpeta)); } catch (e) { setError(e.message); }
    setSubiendo('');
  };
  const fotoPrincipal = (url) => {
    pon('imagen')(url);
    if (nuevo && !d.titulo.trim()) llenar({ imagen_url: url }, 'la foto');
  };

  const guardar = async () => {
    if (!d.titulo.trim()) return setError('Escribe el nombre.');
    if (!d.categoria) return setError('Elige la categoría.');
    const codigo = d.codigo.trim();
    const repetido = codigo && codigo !== inicial.codigo || nuevo && codigo ? productos.find((x) => x.id !== p?.id && mismoCodigo(x.codigo_barras, codigo)) : null;
    if (repetido && !(await preguntar({ titulo: 'Ese código ya está en otro artículo', texto: `El código ${codigo} ya lo tiene «${repetido.nombre}».`, si: 'Guardar de todos modos' }))) return;
    const todo = { nombre: nombreDe(d), categoria: d.categoria, codigo_barras: codigo || codigoNuevo(), descripcion: d.descripcion.trim() || null, imagen_url: d.imagen || null, galeria: d.galeria, video_url: d.video || null };
    const de = { nombre: 'titulo', categoria: 'categoria', codigo_barras: 'codigo', descripcion: 'descripcion', imagen_url: 'imagen', galeria: 'galeria', video_url: 'video' };
    // Al editar solo se manda lo que cambió.
    const cambios = nuevo ? todo : Object.fromEntries(Object.entries(todo).filter(([k]) => JSON.stringify(d[de[k]]) !== JSON.stringify(inicial[de[k]])));
    if (!Object.keys(cambios).length) return onCerrar();
    setGuardando(true);
    setError('');
    try {
      // Si el admin entra a esta pantalla, lo que agregue también queda en revisión.
      await api(nuevo ? 'POST' : 'PATCH', nuevo ? { ...cambios, costo: 0, precio_venta: 0, stock: 0, activo: false, mostrar_en_mercadito: false, pendiente_aprobacion: true } : { id: p.id, ...cambios });
      // El nombre del grupo es el de su cabeza: las demás opciones lo siguen.
      if (!nuevo && p.grupo_id == null && cambios.nombre) {
        for (const h of productos) if (h.grupo_id === p.id) await api('PATCH', { id: h.id, nombre: nombreCompleto(d.titulo.trim(), h.variante) });
      }
      avisar(nuevo ? 'Enviado. El admin le pone precio y piezas.' : 'Guardado.');
      onGuardado(nuevo);
    } catch (e) {
      setError(`No se guardó: ${e.message}`);
      setGuardando(false);
    }
  };

  return (
    <Ventana titulo={nuevo ? 'Agregar artículo' : p.nombre} onCerrar={() => salir(onCerrar)}>
      <div className="ct-ficha">
        <div className="ct-linea"><h2 className="ct-h2">{nuevo ? 'Agregar artículo' : 'Editar artículo'}</h2><Cerrar onClick={() => salir(onCerrar)} /></div>
        {!nuevo && p.variante && <p className="pv-suave ct-et">Talla o color: {p.variante}</p>}
        {nuevo && (
          <>
            <label className="pv-campo ct-escan"><ScanBarcode size={26} aria-hidden />
              <input autoFocus={!textoInicial} placeholder="Escanea el código" aria-label="Código de barras" autoComplete="off" {...campo('codigo')}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); conCodigo(e.currentTarget.value); } }} onBlur={(e) => conCodigo(e.target.value)} />
            </label>
            <div className="ct-solocel ct-bloque"><button type="button" className="pv-claro ct-ancho" onClick={() => setCamara(!camara)}><ScanBarcode size={20} aria-hidden />Escanear con esta cámara</button></div>
            <CamaraLector abiertaExterna={camara} alCambiar={setCamara} cerrarAlLeer claseCerrar="pv-claro" onLeer={(t) => { pon('codigo')(t[0]); actual.current = { ...actual.current, codigo: t[0] }; conCodigo(t[0]); return true; }} />
          </>
        )}
        {ya && mismoCodigo(ya.codigo_barras, d.codigo) && <div className="ct-lleno ct-espera" role="status"><span style={{ flex: 1 }}>Ya está en el catálogo: {ya.nombre}</span><button type="button" className="ct-liga" onClick={() => salir(() => onVer(ya.id))}>Abrirlo</button></div>}
        {buscando ? <p className="ct-lleno ct-espera" role="status"><Loader2 size={18} className="ct-gira" aria-hidden />Buscando con {buscando}…</p>
          : nota && <p className={`ct-lleno ${nota.bien ? '' : 'ct-espera'}`} role="status">{nota.bien && <Check size={18} aria-hidden />}{nota.texto}</p>}
        <div>
          <p className="pv-suave ct-et" style={{ marginBottom: 7 }}>Fotos, hasta 3</p>
          <div className="ct-efotos">
            {d.imagen
              ? <div><img src={d.imagen} alt="Foto principal" onClick={() => setGrande({ url: d.imagen, descripcion: d.titulo })} /><span>Principal</span><button type="button" aria-label="Quitar foto principal" onClick={() => pon('imagen')('')}><X size={16} aria-hidden /></button></div>
              : <BotonArchivo className="ct-vacia" disabled={!!subiendo} onArchivos={(l) => subir('foto', 'mercadito', fotoPrincipal)(l)}><Plus size={20} aria-hidden />{subiendo === 'foto' ? 'Subiendo…' : 'Foto principal'}</BotonArchivo>}
            {d.galeria.map((u, i) => <div key={u}><img src={u} alt={`Foto ${i + 2}`} onClick={() => setGrande({ url: u, descripcion: d.titulo })} /><button type="button" aria-label={`Quitar foto ${i + 2}`} onClick={() => pon('galeria')(d.galeria.filter((x) => x !== u))}><X size={16} aria-hidden /></button></div>)}
            {d.galeria.length < 2 && <BotonArchivo varios className="ct-vacia" disabled={!!subiendo} onArchivos={subir('extra', 'mercadito', (u) => setD((x) => (x.galeria.length < 2 ? { ...x, galeria: [...x.galeria, u] } : x)))}><Plus size={20} aria-hidden />{subiendo === 'extra' ? 'Subiendo…' : 'Agregar'}</BotonArchivo>}
          </div>
          {conFotos ? <p className="ct-masfotos" role="status"><Loader2 size={16} className="ct-gira" aria-hidden />Buscando más fotos, tarda hasta un minuto…</p>
            : <BotonMasFotos codigo={d.codigo} nombre={d.titulo} fotos={[d.imagen, ...d.galeria].filter(Boolean)} onFotos={sumarFotos} />}
        </div>
        <label className="ct-ec">Nombre<textarea rows={2} placeholder="Ej. Termo Stanley 40 oz rosa" {...campo('titulo')} /></label>
        <Categoria valor={d.categoria} categorias={categorias} onCambiar={pon('categoria')} />
        {!nuevo && <label className="ct-ec">Código de barras<input placeholder="Vacío: se genera uno" {...campo('codigo')} /></label>}
        <label className="ct-ec">Descripción para el Mercadito<textarea rows={3} placeholder="Lo que lee el cliente" {...campo('descripcion')} /></label>
        {d.video
          ? <div className="ct-video"><video src={d.video} controls muted playsInline /><button type="button" className="ct-liga" onClick={() => pon('video')('')}>Quitar el video</button></div>
          : <BotonArchivo tipo="video/mp4,video/webm" className="pv-claro ct-ancho" disabled={!!subiendo} onArchivos={subir('video', 'videos', pon('video'))}>{subiendo === 'video' ? 'Subiendo el video…' : 'Agregar video corto (opcional)'}</BotonArchivo>}
        {error && <p className="ct-error" role="alert">{error}</p>}
        <div className="ct-guardar">
          <button type="button" className="pv-claro" onClick={() => salir(onCerrar)}>Cancelar</button>
          <button type="button" className="pv-btn" disabled={guardando || !!subiendo} onClick={guardar}>{guardando ? 'Guardando…' : nuevo ? 'Enviar a revisión' : 'Guardar'}</button>
        </div>
      </div>
      {grande && <FotoGrande foto={grande} onCerrar={() => setGrande(null)} />}
    </Ventana>
  );
}
