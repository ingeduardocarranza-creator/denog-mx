'use client';

// Catálogo del admin. Esta página guarda la lista y decide qué ventana se ve;
// cada parte vive en app/components/catalogo/ y las cuentas en lib/catalogo/.
import '@/app/components/pos/vidrio.css';
import '@/app/components/catalogo/catalogo.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cabezaId, tituloDe } from '@/lib/mercadito/variantes';
import { api } from '@/lib/catalogo/api';
import { codigoNuevo, multiplicadores, tipoCambioReciente } from '@/lib/catalogo/costo';
import Encabezado, { PESTANAS } from '@/app/components/catalogo/Encabezado';
import Vitrina from '@/app/components/catalogo/Vitrina';
import Ficha from '@/app/components/catalogo/Ficha';
import PorAprobar from '@/app/components/catalogo/PorAprobar';
import Alta from '@/app/components/catalogo/Alta';
import Analisis from '@/app/components/catalogo/Analisis';
import { EditarCategorias, Juntar, NuevaVariante } from '@/app/components/catalogo/Ventanas';
import { Pregunta } from '@/app/components/catalogo/Piezas';

const DE_SIEMPRE = ['Ropa', 'Calzado', 'Comida / Snacks', 'Artículos de Hogar', 'Cuidado Personal'];
const leerOcultas = () => { try { return JSON.parse(localStorage.getItem('cat_ocultas') || '[]'); } catch { return []; } };
const enVenta = (p) => p.activo && Number(p.stock) > 0;

// Una tarjeta por publicación: las tallas y colores de un artículo van juntas.
function tarjeta(miembros, fotoDeCabeza) {
  const p = miembros.find((x) => x.grupo_id == null) || miembros[0];
  return {
    clave: `${p.id}-${miembros.length}`, p, miembros,
    titulo: miembros.length > 1 ? tituloDe(p) : p.nombre || '',
    stock: miembros.reduce((n, x) => n + (Number(x.stock) || 0), 0),
    foto: p.imagen_url || miembros.find((x) => x.imagen_url)?.imagen_url || fotoDeCabeza || null,
    sinFoto: !p.imagen_url && !fotoDeCabeza,
    sinCosto: miembros.some((x) => !(Number(x.costo) > 0)),
  };
}

export default function CatalogoTienda() {
  const [productos, setProductos] = useState(null);
  const [falla, setFalla] = useState('');
  const [tab, setTab] = useState('venta');
  const [q, setQ] = useState('');
  const [quietos, setQuietos] = useState([]);       // los que se acaban de mover no brincan de pestaña
  const [marcando, setMarcando] = useState(false);
  const [marcas, setMarcas] = useState([]);
  const [ventana, setVentana] = useState(null);     // { tipo, ... }
  const [pregunta, setPregunta] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [ocultas, setOcultas] = useState([]);
  const [version, setVersion] = useState(0);

  const pendientes = useRef({});                    // piezas movidas que aún no se guardan
  const cargar = useCallback(async () => {
    try {
      const r = await api('GET');
      // Lo que se está moviendo con − y + todavía no llega al servidor.
      setProductos(r.productos.map((p) => (p.id in pendientes.current ? { ...p, stock: pendientes.current[p.id].n } : p)));
      setOcultas(leerOcultas());
      setFalla('');
    } catch (e) { setFalla(e.message); }
    setVersion((v) => v + 1);
  }, []);
  useEffect(() => { const t = setTimeout(cargar, 0); return () => clearTimeout(t); }, [cargar]);
  // Reportes manda a Análisis con /admin/catalogo#analisis.
  useEffect(() => { const t = setTimeout(() => { if (window.location.hash === '#analisis') setTab('analisis'); }, 0); return () => clearTimeout(t); }, []);

  const reloj = useRef(0);
  const avisar = useCallback((texto, mal) => {
    setAviso({ texto, mal });
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setAviso(null), mal ? 9000 : 3200);
  }, []);
  const preguntar = useCallback((p) => new Promise((ok) => setPregunta({ ...p, contestar: (si) => { setPregunta(null); ok(si); } })), []);

  // − y +: se ve al instante y se guarda cuando se deja de tocar, en un solo
  // cambio. Si se cierra la página antes, se manda en ese momento.
  const mandar = useCallback(async (id, extra) => {
    const x = pendientes.current[id];
    if (!x) return;
    clearTimeout(x.t);
    try {
      await api('PATCH', { id, stock: x.n }, '', extra);
      if (pendientes.current[id] === x) delete pendientes.current[id];
      if ((x.antes > 0) !== (x.n > 0)) cargar();
    } catch (e) {
      if (pendientes.current[id] === x) delete pendientes.current[id];
      avisar(`No se guardaron las piezas: ${e.message}`, true);
      cargar();
    }
  }, [avisar, cargar]);
  const cambiarStock = (id, n) => {
    const previo = pendientes.current[id];
    if (previo) clearTimeout(previo.t);
    setProductos((l) => l.map((p) => (p.id === id ? { ...p, stock: n } : p)));
    setQuietos((s) => (s.includes(id) ? s : [...s, id]));
    const x = { n, antes: previo ? previo.antes : Number(productos.find((p) => p.id === id)?.stock) || 0 };
    x.t = setTimeout(() => mandar(id), 700);
    pendientes.current[id] = x;
  };
  useEffect(() => {
    const salir = () => Object.keys(pendientes.current).forEach((id) => mandar(Number(id), { keepalive: true }));
    window.addEventListener('pagehide', salir);
    return () => { window.removeEventListener('pagehide', salir); salir(); };
  }, [mandar]);

  const { grupos, cuenta, pendientesAprobar, categorias, tcActual, multiplicador } = useMemo(() => {
    const todos = productos || [];
    const aprobados = todos.filter((p) => !p.pendiente_aprobacion);
    const porCabeza = new Map();
    for (const p of aprobados) { const k = cabezaId(p); if (!porCabeza.has(k)) porCabeza.set(k, []); porCabeza.get(k).push(p); }
    const g = { venta: [], completar: [], fuera: [] };
    for (const m of porCabeza.values()) {
      const t = tarjeta(m);
      const vende = m.some(enVenta);
      g[vende ? 'venta' : 'fuera'].push(t);
      // Recién agotado o recién surtido: se queda donde estaba mientras se mueve.
      if (m.some((p) => quietos.includes(p.id))) g[vende ? 'fuera' : 'venta'].push({ ...t, prestado: true });
      for (const p of m) {
        if (!enVenta(p)) continue;
        const uno = tarjeta([p], t.foto);
        if (uno.sinFoto || uno.sinCosto) g.completar.push(uno);
      }
    }
    const pend = todos.filter((p) => p.pendiente_aprobacion);
    const usadas = [...new Set(todos.map((p) => p.categoria).filter(Boolean))];
    return {
      grupos: g,
      cuenta: { venta: g.venta.filter((x) => !x.prestado).length, completar: g.completar.length, fuera: g.fuera.filter((x) => !x.prestado).length, aprobar: pend.length },
      pendientesAprobar: pend,
      categorias: [...new Set([...DE_SIEMPRE, ...usadas])].filter((c) => usadas.includes(c) || !ocultas.includes(c)).sort((a, b) => a.localeCompare(b, 'es')),
      tcActual: tipoCambioReciente(todos),
      multiplicador: multiplicadores(todos),
    };
  }, [productos, ocultas, quietos]);

  const irA = (t) => { setTab(t); setMarcas([]); setMarcando(false); setQuietos([]); if (t !== tab) window.scrollTo({ top: 0 }); };
  const cerrar = () => setVentana(null);
  const abrir = useCallback((id, propuesta) => setVentana({ tipo: 'ficha', id, propuesta }), []);

  const enLote = async (cambios, texto) => {
    try {
      const r = await api('PATCH', { ids: marcas, ...cambios });
      avisar(`${r.cambiados} ${r.cambiados === 1 ? 'artículo' : 'artículos'}: ${texto}.`);
      setMarcas([]);
      cargar();
    } catch (e) { avisar(e.message, true); }
  };
  // El servidor no borra lo que ya tiene ventas, reseñas o conteos.
  const eliminar = async (lista) => {
    const uno = lista.length === 1;
    if (!(await preguntar({ titulo: uno ? '¿Eliminar este artículo?' : `¿Eliminar ${lista.length} artículos?`, texto: `${uno ? `«${lista[0].nombre}» se borra` : 'Se borran'} por completo y no se puede deshacer. Si solo quieres dejar de venderlo, mejor páusalo.`, si: 'Eliminar', peligro: true }))) return;
    try {
      const r = await api('DELETE', { ids: lista.map((p) => p.id) });
      const no = [
        r.omitidos?.length && `No se borró ${r.omitidos.join(', ')}: ya tiene ventas, reseñas o conteos. Mejor páusalo.`,
        r.omitidosVariantes?.length && `No se borró ${r.omitidosVariantes.join(', ')}: elimina o saca primero sus tallas y colores.`,
      ].filter(Boolean).join(' ');
      avisar(`${r.eliminados ? (r.eliminados === 1 ? 'Eliminado. ' : `${r.eliminados} eliminados. `) : ''}${no}`, !!no);
      if (r.eliminados) cerrar();
      setMarcas([]);
      cargar();
    } catch (e) { avisar(e.message, true); }
  };
  // Copia sin piezas y pausada, con código nuevo, y se abre para ajustarla.
  const duplicar = async (p) => {
    try {
      const r = await api('POST', {
        nombre: `${p.nombre} (copia)`, codigo_barras: codigoNuevo(), costo: Number(p.costo) || 0, precio_venta: Number(p.precio_venta) || 0, stock: 0, categoria: p.categoria, imagen_url: p.imagen_url || null,
        activo: false, mostrar_en_mercadito: false, descripcion: p.descripcion || null, galeria: p.galeria || [], costo_usd: p.costo_usd ?? null, costo_tipo_cambio: p.costo_tipo_cambio ?? null, costo_impuesto_pct: p.costo_impuesto_pct ?? null, pendiente_aprobacion: false,
      });
      await cargar();
      avisar('Esta es la copia. Está pausada y sin piezas.');
      abrir(r.id);
    } catch (e) { avisar(e.message, true); }
  };
  const sacar = async (p) => {
    if (!(await preguntar({ titulo: `¿Sacar «${p.variante || p.nombre}» del grupo?`, texto: 'Queda como un artículo aparte, con el mismo nombre.', si: 'Sacarlo' }))) return;
    try { await api('PATCH', { id: p.id, grupo_id: null, variante: null }); avisar('Ya es un artículo aparte.'); cerrar(); cargar(); } catch (e) { avisar(e.message, true); }
  };

  const elegido = ventana?.tipo === 'ficha' ? productos?.find((p) => p.id === ventana.id) : null;
  const grupoDe = (p) => productos.filter((x) => cabezaId(x) === cabezaId(p)).sort((a, b) => (a.grupo_id == null ? -1 : b.grupo_id == null ? 1 : a.id - b.id));
  const marcados = (productos || []).filter((p) => marcas.includes(p.id));
  const comunes = { preguntar, avisar, onCerrar: cerrar };

  return (
    <div className="pv ct">
      <div className="pv-marco">
        <Encabezado tab={tab} cuenta={productos ? cuenta : {}} onTab={irA} onAgregar={() => setVentana({ tipo: 'alta' })} />
        {!productos && <section className="pv-vidrio ct-nada"><p className="ct-h2">{falla || 'Cargando tu catálogo…'}</p>{falla && <div className="ct-opciones"><button type="button" className="pv-claro" onClick={cargar}>Intentar otra vez</button></div>}</section>}
        {productos && tab in grupos && (
          <Vitrina key={tab} tab={tab} grupos={grupos[tab]} categorias={categorias} q={q} setQ={setQ} marcas={marcas} onMarcas={setMarcas} marcando={marcando} onMarcando={setMarcando}
            otras={PESTANAS.filter(([k]) => k !== tab && k !== 'completar' && k !== 'analisis').map(([k, nombre]) => ({ tab: k, nombre, grupos: k === 'aprobar' ? pendientesAprobar.map((p) => tarjeta([p])) : grupos[k] }))}
            onAbrir={(id) => (pendientesAprobar.some((p) => p.id === id) ? irA('aprobar') : abrir(id))} onStock={cambiarStock} onTab={irA} onNuevo={(t) => setVentana({ tipo: 'alta', codigo: t })} onCategorias={() => setVentana({ tipo: 'categorias' })} />
        )}
        {productos && tab === 'aprobar' && <PorAprobar lista={pendientesAprobar} categorias={categorias} tcActual={tcActual} multiplicador={multiplicador} preguntar={preguntar} avisar={avisar} onCambio={cargar} onEliminar={eliminar} />}
        {productos && tab === 'analisis' && <Analisis version={version} onAbrir={abrir} avisar={avisar} />}
      </div>

      {marcas.length > 0 && (
        <div className="ct-lote" role="toolbar" aria-label="Cambiar los marcados">
          <b>{marcas.length} {marcas.length === 1 ? 'marcado' : 'marcados'}</b>
          {marcados.some((p) => p.activo) && <button type="button" onClick={() => enLote({ activo: false }, 'en pausa')}>Pausar</button>}
          {marcados.some((p) => !p.activo) && <button type="button" onClick={() => enLote({ activo: true }, 'activos')}>Activar</button>}
          {marcados.some((p) => !p.mostrar_en_mercadito) && <button type="button" onClick={() => enLote({ mostrar_en_mercadito: true }, 'en el Mercadito')}>Poner en Mercadito</button>}
          {marcados.some((p) => p.mostrar_en_mercadito) && <button type="button" onClick={() => enLote({ mostrar_en_mercadito: false }, 'fuera del Mercadito')}>Quitar del Mercadito</button>}
          <select aria-label="Cambiar categoría" value="" onChange={(e) => e.target.value && enLote({ categoria: e.target.value }, `ahora en ${e.target.value}`)}><option value="">Categoría</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select>
          {marcas.length > 1 && <button type="button" onClick={() => setVentana({ tipo: 'juntar', lista: marcados })}>Juntar como tallas o colores</button>}
          <button type="button" className="ct-x" onClick={() => eliminar(marcados)}>Eliminar</button>
          <button type="button" onClick={() => setMarcas([])}>Quitar marcas</button>
        </div>
      )}

      {elegido && (
        <Ficha key={`${elegido.id}-${ventana.propuesta || ''}`} p={elegido} grupo={grupoDe(elegido)} productos={productos} categorias={categorias} tcActual={tcActual} propuesta={ventana.propuesta} {...comunes}
          onVer={(id) => abrir(id)} onGuardado={() => { cerrar(); cargar(); }} onVariante={(cabeza, base) => setVentana({ tipo: 'variante', cabeza, base })} onDuplicar={duplicar} onEliminar={eliminar} onSacar={sacar} />
      )}
      {ventana?.tipo === 'variante' && <NuevaVariante cabeza={ventana.cabeza} base={ventana.base} productos={productos} {...comunes} onListo={async (id) => { await cargar(); abrir(id); }} />}
      {ventana?.tipo === 'juntar' && <Juntar articulos={ventana.lista} {...comunes} onListo={() => { cerrar(); setMarcas([]); setMarcando(false); cargar(); }} />}
      {ventana?.tipo === 'categorias' && (
        <EditarCategorias categorias={categorias} productos={productos} {...comunes} onCambio={cargar}
          onOcultar={(c) => { const l = [...new Set([...leerOcultas(), c])]; try { localStorage.setItem('cat_ocultas', JSON.stringify(l)); } catch {} setOcultas(l); }} />
      )}
      {ventana?.tipo === 'alta' && productos && (
        <Alta productos={productos} categorias={categorias} tcActual={tcActual} multiplicador={multiplicador} codigoInicial={ventana.codigo} preguntar={preguntar} onCerrar={cerrar} onCambio={cargar}
          onAbrir={(p) => { const x = productos.find((y) => y.id === p.id); if (x?.pendiente_aprobacion) { cerrar(); irA('aprobar'); } else abrir(p.id); }} />
      )}
      <Pregunta pregunta={pregunta} />
      {aviso && <div className={`ct-tost ${aviso.mal ? 'ct-mal' : ''}`} role={aviso.mal ? 'alert' : 'status'} onClick={() => setAviso(null)}>{aviso.texto}</div>}
    </div>
  );
}
