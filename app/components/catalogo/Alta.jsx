'use client';

// Registro rápido: se escanea, lo demás se llena solo y se escribe el costo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, Loader2, ScanBarcode, Smartphone, X } from 'lucide-react';
import CamaraLector from '@/app/components/CamaraLector';
import { api, masFotos, subirArchivo } from '@/lib/catalogo/api';
import { codigoNuevo, costoDeUsd, impuestoDeCategoria, mismoCodigo, pesos, piezas, precioSugerido, redondo } from '@/lib/catalogo/costo';
import { BotonArchivo, Categoria, Cerrar, Foto, Impuestos, Moneda, Paso, Ventana } from './Piezas';

const COMPRA = 'catalogo_compra';
const leerCompra = (tc) => {
  try { const c = JSON.parse(localStorage.getItem(COMPRA)); if (c?.moneda) return { moneda: c.moneda === 'mxn' ? 'mxn' : 'usd', tc: String(c.tc || tc) }; } catch {}
  return { moneda: 'usd', tc: String(tc) };
};
const vacio = (codigo = '') => ({ codigo, nombre: '', categoria: '', descripcion: '', fotos: [], monto: '', pct: null, piezas: 1, precio: '' });
const token = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export default function Alta({ productos, categorias, tcActual, multiplicador, codigoInicial, preguntar, onCerrar, onCambio, onAbrir }) {
  const [compra, setCompra] = useState(() => leerCompra(tcActual));
  const [paso, setPaso] = useState('espera');       // espera | tengo | datos
  const [a, setA] = useState(vacio);
  const [ya, setYa] = useState(null);                // el artículo que ya existe
  const [codigo, setCodigo] = useState('');
  const [buscando, setBuscando] = useState('');      // qué se está buscando
  const [nota, setNota] = useState(null);            // { bien, texto }
  const [subiendo, setSubiendo] = useState(0);
  const [conFotosDe, setConFotosDe] = useState(0);   // turno al que se le están buscando fotos
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [tanda, setTanda] = useState([]);
  const [camara, setCamara] = useState(false);
  const [celular, setCelular] = useState(null);      // { t, qr }
  const turno = useRef(0);                           // para ignorar respuestas de un artículo anterior
  const guardados = useRef({});                      // turno → { id, fotos } de lo que se guardó antes de que llegaran sus fotos
  const escaner = useRef(null);
  const montoRef = useRef(null);
  const tocados = useRef(new Set());                 // lo que Lalo ya escribió no se pisa

  const ponCompra = (x) => { const n = { ...compra, ...x }; setCompra(n); try { localStorage.setItem(COMPRA, JSON.stringify(n)); } catch {} };
  const pon = (k, v) => { tocados.current.add(k); setA((x) => ({ ...x, [k]: v })); };
  const pct = a.pct ?? impuestoDeCategoria(a.categoria);
  const costo = compra.moneda === 'mxn' ? Number(a.monto) || 0 : costoDeUsd(a.monto, pct, compra.tc);
  const sugerido = precioSugerido(costo, multiplicador(a.categoria));
  const precio = a.precio !== '' ? Number(a.precio) || 0 : sugerido;
  const hayDatos = paso === 'datos' && (a.nombre.trim() || a.fotos.length || a.monto);

  const empezar = (texto = '') => {
    turno.current += 1;
    tocados.current = new Set();
    setA(vacio(texto)); setYa(null); setNota(null); setError(''); setBuscando(''); setSubiendo(0);
    return turno.current;
  };
  const otro = () => { empezar(); setPaso('espera'); setCodigo(''); setTimeout(() => escaner.current?.focus(), 30); };

  // Completa 3 fotos sin detener el registro. Si el artículo se guarda antes de
  // que lleguen, se le agregan ya guardado y se avisa en la tanda.
  const completarFotos = useCallback(async (codigo, nombre, tiene, mio) => {
    setConFotosDe(mio);
    try {
      const nuevas = await masFotos({ codigo, nombre, tiene });
      const g = guardados.current[mio];
      if (g && nuevas.length) {
        const fotos = [...new Set([...g.fotos, ...nuevas])].slice(0, 3);
        if (fotos.length > g.fotos.length) {
          await api('PATCH', { id: g.id, imagen_url: fotos[0], galeria: fotos.slice(1) });
          setTanda((t) => t.map((x) => (x.id === g.id ? { ...x, foto: fotos[0], texto: `${x.texto} · llegaron ${fotos.length - g.fotos.length} fotos, revísalas` } : x)));
          onCambio();
        }
      } else if (!g && turno.current === mio) setA((x) => ({ ...x, fotos: [...new Set([...x.fotos, ...nuevas])].slice(0, 3) }));
    } catch { /* Las fotos extra son un plus: si fallan, se ponen a mano. */ }
    setConFotosDe((x) => (x === mio ? 0 : x));
  }, [onCambio]);

  const llenar = useCallback(async (cuerpo, de, mio) => {
    setBuscando(de);
    try {
      const r = await api('POST', cuerpo, '/autollenar');
      if (turno.current !== mio) return;
      if (r.encontrado) {
        setA((x) => ({
          ...x,
          nombre: tocados.current.has('nombre') ? x.nombre : r.nombre,
          categoria: tocados.current.has('categoria') || !r.categoria ? x.categoria : r.categoria,
          descripcion: tocados.current.has('descripcion') ? x.descripcion : r.descripcion,
          fotos: r.foto && !x.fotos.length ? [r.foto] : x.fotos,
        }));
        setNota({ bien: true, texto: `Se llenó con ${de}. Revísalo.` });
        if (cuerpo.codigo) completarFotos(cuerpo.codigo, r.nombre, r.foto ? [r.foto] : [], mio);
      } else setNota({ bien: false, texto: r.aviso || (de === 'el código' ? 'Ese código no se encontró. Tómale una foto y se llena con ella, o escríbelo.' : 'No se alcanzó a reconocer en la foto. Escríbelo a mano.') });
    } catch (e) {
      if (turno.current === mio) setNota({ bien: false, texto: e.message });
    }
    if (turno.current === mio) setBuscando('');
  }, [completarFotos]);

  const buscar = (texto) => {
    const t = String(texto || '').trim();
    if (!t) return;
    const mio = empezar(t);
    const p = productos.find((x) => mismoCodigo(x.codigo_barras, t));
    setCodigo('');
    if (p) { setYa(p); setPaso('tengo'); return; }
    setPaso('datos');
    if (/^\d{7,14}$/.test(t)) llenar({ codigo: t }, 'el código', mio);
    else if (/[a-záéíóúñ]{3,}/i.test(t) && /\s/.test(t)) { setA({ ...vacio(), nombre: t }); tocados.current.add('nombre'); }
    setTimeout(() => montoRef.current?.focus(), 60);
  };

  // Lo que se buscó en la vitrina y no existía llega aquí ya escrito.
  const primera = useRef(codigoInicial);
  useEffect(() => {
    const t = primera.current;
    primera.current = null;
    if (!t) { escaner.current?.focus(); return undefined; }
    const r = setTimeout(() => buscar(t), 0);
    return () => { clearTimeout(r); primera.current = t; };
    // Solo al abrir la ventana.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recibirFoto = useCallback((url) => {
    const mio = turno.current;
    setPaso((p) => (p === 'espera' ? 'datos' : p));
    setA((x) => {
      if (x.fotos.includes(url) || x.fotos.length >= 3) return x;
      return { ...x, fotos: [...x.fotos, url] };
    });
    return mio;
  }, []);
  const conFotos = async (archivos) => {
    const mio = turno.current;
    setPaso('datos');
    setSubiendo((n) => n + archivos.length);
    let primeraUrl = null;
    for (const f of archivos.slice(0, 3)) {
      try {
        const u = await subirArchivo(f, primeraUrl || a.fotos.length ? 'mercadito' : undefined);
        if (turno.current !== mio) return;
        primeraUrl ||= u;
        recibirFoto(u);
      } catch (e) { setError(e.message); }
    }
    setSubiendo(0);
    // Si todavía no tiene nombre, la foto lo llena.
    if (primeraUrl && !a.nombre.trim()) llenar({ imagen_url: primeraUrl }, 'la foto', mio);
  };

  // Cámara del celular: la computadora pregunta cada 2 segundos si ya cayó algo.
  const abrirCelular = async () => {
    setError('');
    const t = token();
    try {
      await api('POST', { t }, '/fotos-celular');
      const QR = await import('qrcode');
      setCelular({ t, qr: await QR.toDataURL(`${location.origin}/admin/catalogo/celular?t=${t}`, { width: 360, margin: 1 }) });
    } catch (e) { setError(e.message); }
  };
  const vistas = useRef(0);
  const nombreVacio = useRef(true);
  useEffect(() => { nombreVacio.current = !a.nombre.trim(); });
  useEffect(() => {
    if (!celular) return undefined;
    vistas.current = 0;
    const cada = setInterval(async () => {
      const r = await api('GET', null, `/fotos-celular?t=${celular.t}`).catch(() => null);
      const nuevas = r?.fotos.slice(vistas.current) || [];
      if (!nuevas.length) return;
      vistas.current = r.fotos.length;
      const mio = recibirFoto(nuevas[0]);
      nuevas.slice(1).forEach(recibirFoto);
      if (nombreVacio.current) llenar({ imagen_url: nuevas[0] }, 'la foto', mio);
    }, 2000);
    return () => { clearInterval(cada); api('DELETE', null, `/fotos-celular?t=${celular.t}`).catch(() => {}); };
  }, [celular, recibirFoto, llenar]);

  const cerrar = async () => {
    if (hayDatos && !(await preguntar({ titulo: '¿Salir sin guardar este artículo?', texto: 'Lo que llevas escrito se pierde.', si: 'Salir sin guardar', no: 'Seguir aquí' }))) return;
    onCerrar();
  };
  const cancelar = async () => {
    if (hayDatos && !(await preguntar({ titulo: '¿Cancelar este artículo?', texto: 'Lo que llevas escrito se pierde.', si: 'Cancelarlo', no: 'Seguir aquí' }))) return;
    otro();
  };

  const guardar = async (despues) => {
    if (!a.nombre.trim()) return setError('Escribe el nombre.');
    if (!despues && !a.categoria) return setError('Elige la categoría.');
    if (!despues && !(costo > 0)) return setError('Escribe cuánto te costó.');
    if (!despues && !(precio > 0)) return setError('Escribe el precio.');
    setGuardando(true);
    setError('');
    const enUsd = compra.moneda === 'usd' && Number(a.monto) > 0;
    try {
      const r = await api('POST', {
        nombre: a.nombre.trim(), codigo_barras: a.codigo.trim() || codigoNuevo(), categoria: a.categoria || null, descripcion: a.descripcion.trim() || null, imagen_url: a.fotos[0] || null, galeria: a.fotos.slice(1, 3),
        costo, costo_usd: enUsd ? Number(a.monto) : null, costo_tipo_cambio: enUsd ? Number(compra.tc) : null, costo_impuesto_pct: enUsd ? Number(pct) || 0 : null,
        precio_venta: precio, stock: a.piezas, activo: true, mostrar_en_mercadito: !despues, pendiente_aprobacion: !!despues,
      });
      guardados.current[turno.current] = { id: r.id, fotos: a.fotos };
      setTanda((t) => [{ id: r.id, foto: a.fotos[0], nombre: a.nombre.trim(), texto: despues ? 'En Pendientes de aprobar' : `${pesos(precio)} · ${piezas(a.piezas)}` }, ...t]);
      onCambio();
      otro();
    } catch (e) { setError(`No se guardó: ${e.message}`); }
    setGuardando(false);
  };
  const sumar = async () => {
    setGuardando(true);
    setError('');
    try {
      const enUsd = compra.moneda === 'usd';
      const nuevoCosto = Number(a.monto) > 0 ? { costo, costo_usd: enUsd ? Number(a.monto) : null, costo_tipo_cambio: enUsd ? Number(compra.tc) : null, costo_impuesto_pct: enUsd ? Number(pct) || 0 : null } : {};
      const r = await api('PATCH', { accion: 'sumar', id: ya.id, piezas: a.piezas, activo: true, ...nuevoCosto });
      setTanda((t) => [{ id: ya.id, foto: ya.imagen_url, nombre: ya.nombre, texto: `Se sumaron ${a.piezas}, ya hay ${r.stock}` }, ...t]);
      onCambio();
      otro();
    } catch (e) { setError(`No se guardó: ${e.message}`); }
    setGuardando(false);
  };

  const monto = (
    <label className={`ct-caja ${paso === 'datos' && !(costo > 0) ? 'ct-falta' : ''}`}>
      <span className="ct-t">{paso === 'tengo' ? 'Costo nuevo, si cambió' : '¿Cuánto te costó?'}</span>
      <span className="ct-num">$<input ref={montoRef} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" value={a.monto} onChange={(e) => pon('monto', e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !guardando) (paso === 'tengo' ? sumar : guardar)(); }} /><em>{compra.moneda === 'usd' ? 'USD' : 'MXN'}</em></span>
    </label>
  );

  return (
    <Ventana ancha titulo="Agregar artículos" onCerrar={cerrar}>
      <div className="ct-alta">
        <div className="ct-linea"><h2>Agregar artículos</h2><Cerrar onClick={cerrar} /></div>
        <div className="ct-compra">
          <span>Esta compra la pagué en</span>
          <Moneda valor={compra.moneda} onCambiar={(m) => ponCompra({ moneda: m })} />
          {compra.moneda === 'usd' && <label>Tipo de cambio <span className="ct-cel"><input type="number" inputMode="decimal" step="0.01" min="0" value={compra.tc} onChange={(e) => ponCompra({ tc: e.target.value })} /></span></label>}
        </div>
        <div className="ct-alta-c">
          <div className="ct-ficha">
            {paso === 'espera' && (
              <>
                <label className="pv-campo ct-escan"><ScanBarcode size={28} aria-hidden />
                  <input ref={escaner} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Escanea el código" aria-label="Código de barras" autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(codigo); } }} />
                  {codigo.trim() && <button type="button" className="pv-btn" onClick={() => buscar(codigo)}>Seguir</button>}
                </label>
                <div className="ct-solocel ct-bloque"><button type="button" className="pv-claro ct-ancho" onClick={() => setCamara(!camara)}><ScanBarcode size={20} aria-hidden />Escanear con esta cámara</button></div>
                <CamaraLector abiertaExterna={camara} alCambiar={setCamara} cerrarAlLeer claseCerrar="pv-claro" onLeer={(t) => { buscar(t[0]); return true; }} />
                <div className="ct-dosb">
                  <BotonArchivo varios className="pv-claro" onArchivos={conFotos}><Camera size={20} aria-hidden />No trae código: ponerle foto</BotonArchivo>
                  <button type="button" className="pv-claro ct-solopc" onClick={abrirCelular}><Smartphone size={20} aria-hidden />{celular ? 'Ver otra vez el QR' : 'Usar la cámara de mi celular'}</button>
                </div>
              </>
            )}
            {celular && (
              <div className="ct-qr">
                <img src={celular.qr} alt="Código QR para abrir la cámara en el celular" />
                <div><b>Escanéalo con tu celular</b><p>Las fotos que tomes ahí caen aquí solas. Te sirve para toda la tanda: déjalo abierto.</p>
                  {typeof location !== 'undefined' && /^(localhost|127\.)/.test(location.hostname) && <p className="ct-ejem">En localhost el celular no puede abrirlo. Esto se prueba ya publicado.</p>}
                  <button type="button" className="ct-liga" onClick={() => setCelular(null)}>Cerrar</button></div>
              </div>
            )}
            {paso === 'tengo' && (
              <>
                <p className="ct-lleno"><Check size={18} aria-hidden />{ya.pendiente_aprobacion ? 'Ya está en Pendientes de aprobar.' : 'Ya lo tienes. Solo di cuántas llegaron.'}</p>
                <div className="ct-enc2"><Foto url={ya.imagen_url} /><div><h3>{ya.nombre}</h3><p className="pv-suave" style={{ fontWeight: 600 }}>{pesos(ya.precio_venta)} · hay {ya.stock || 0} en tienda{Number(ya.costo) > 0 ? ` · te costó ${pesos(ya.costo)}` : ''}</p><button type="button" className="ct-liga" onClick={() => onAbrir(ya)}>Abrir el artículo</button></div></div>
                <div className="ct-grande"><div className="ct-caja"><span className="ct-t">¿Cuántas llegaron?</span><Paso valor={a.piezas} minimo={1} onCambiar={(n) => pon('piezas', n)} /></div>{monto}</div>
                {Number(a.monto) > 0 && compra.moneda === 'usd' && <Impuestos pct={pct} onCambiar={(v) => pon('pct', v)} />}
                {costo > 0 && <p className="ct-cuenta">Ahora te cuesta <b>{pesos(costo)}</b>. Con tu precio de {pesos(ya.precio_venta)} {ya.precio_venta >= costo ? `ganas ${redondo(ya.precio_venta - costo)}` : `pierdes ${redondo(costo - ya.precio_venta)}`}.</p>}
                {error && <p className="ct-error" role="alert">{error}</p>}
                <div className="ct-guardar"><button type="button" className="pv-claro" onClick={otro}>Cancelar</button><button type="button" className="pv-btn" disabled={guardando} onClick={sumar}>{guardando ? 'Guardando…' : 'Sumar y escanear otro'}</button></div>
              </>
            )}
            {paso === 'datos' && (
              <>
                {buscando ? <p className="ct-lleno ct-espera"><Loader2 size={18} className="ct-gira" aria-hidden />Buscando con {buscando}. Mientras, escribe el costo.</p>
                  : nota && <p className={`ct-lleno ${nota.bien ? '' : 'ct-espera'}`} role="status">{nota.bien && <Check size={18} aria-hidden />}{nota.texto}</p>}
                <div className="ct-cima">
                  <div><Foto url={a.fotos[0]}>{subiendo ? 'Subiendo…' : 'Sin foto'}</Foto><BotonArchivo varios className="ct-cam" disabled={subiendo > 0 || a.fotos.length >= 3} onArchivos={conFotos}>{subiendo ? 'Subiendo…' : a.fotos.length ? 'Agregar otra' : 'Poner foto'}</BotonArchivo></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <textarea className="ct-nom" rows={2} aria-label="Nombre" placeholder="Nombre del artículo" value={a.nombre} onChange={(e) => pon('nombre', e.target.value)} />
                    <Categoria valor={a.categoria} categorias={categorias} onCambiar={(v) => pon('categoria', v)} />
                  </div>
                </div>
                {conFotosDe > 0 && a.fotos.length < 3 && <p className="ct-masfotos" role="status"><Loader2 size={16} className="ct-gira" aria-hidden />Buscando más fotos. Puedes guardar sin esperar.</p>}
                {a.fotos.length > 0 && <div className="ct-minis">{a.fotos.map((u) => <span key={u}><img src={u} alt="" /><button type="button" aria-label="Quitar esta foto" onClick={() => setA((x) => ({ ...x, fotos: x.fotos.filter((y) => y !== u) }))}><X size={14} aria-hidden /></button></span>)}</div>}
                <div className="ct-tres">
                  {monto}
                  <div className="ct-caja"><span className="ct-t">Piezas</span><Paso valor={a.piezas} minimo={1} onCambiar={(n) => pon('piezas', n)} /></div>
                  <label className="ct-caja"><span className="ct-t">{a.precio === '' && sugerido ? 'Precio sugerido' : 'Precio'}</span><span className="ct-num">$<input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" value={a.precio !== '' ? a.precio : sugerido || ''} onChange={(e) => pon('precio', e.target.value)} /></span></label>
                </div>
                {compra.moneda === 'usd' && <Impuestos key={a.categoria} pct={pct} onCambiar={(v) => pon('pct', v)} />}
                <p className="ct-cuenta">{costo > 0 ? <>Te cuesta <b>{pesos(costo)}</b> · {precio >= costo ? <>ganas <b className="ct-verde">{redondo(precio - costo)}</b> por pieza</> : <b className="ct-rojo">pierdes {redondo(costo - precio)} por pieza</b>}</> : `El precio se sugiere con lo que normalmente ganas${a.categoria ? ` en ${a.categoria}` : ''}.`}</p>
                <details className="ct-porcat"><summary>Descripción y código</summary>
                  <label className="ct-ec">Descripción para el Mercadito<textarea rows={3} value={a.descripcion} onChange={(e) => pon('descripcion', e.target.value)} /></label>
                  <label className="ct-ec" style={{ marginTop: 10 }}>Código de barras<input placeholder="Vacío: se genera uno" value={a.codigo} onChange={(e) => pon('codigo', e.target.value)} /></label>
                </details>
                {error && <p className="ct-error" role="alert">{error}</p>}
                <div className="ct-guardar"><button type="button" className="pv-claro" onClick={cancelar}>Cancelar</button><button type="button" className="pv-btn" disabled={guardando || subiendo > 0} onClick={() => guardar()}>{guardando ? 'Guardando…' : 'Guardar y escanear otro'}</button></div>
                <button type="button" className="ct-liga" disabled={guardando || subiendo > 0} onClick={() => guardar(true)}>Me falta algo: dejarlo en Pendientes de aprobar</button>
              </>
            )}
          </div>
          <aside className="ct-tanda">
            <h3>En esta tanda <i>{tanda.length}</i></h3>
            {!tanda.length && <p>Lo que vayas guardando aparece aquí, por si quieres corregir algo.</p>}
            {tanda.map((t, i) => <button key={`${t.id}-${tanda.length - i}`} type="button" onClick={async () => { if (!hayDatos || await preguntar({ titulo: '¿Salir sin guardar este artículo?', texto: 'Lo que llevas escrito se pierde.', si: 'Salir sin guardar', no: 'Seguir aquí' })) onAbrir({ id: t.id }); }}>{t.foto ? <img src={t.foto} alt="" /> : <span className="ct-sinf" />}<span><b>{t.nombre}</b>{t.texto}</span></button>)}
          </aside>
        </div>
      </div>
    </Ventana>
  );
}
