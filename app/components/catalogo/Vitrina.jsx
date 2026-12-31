'use client';

import { memo, useState } from 'react';
import { Check, ScanBarcode, Search } from 'lucide-react';
import CamaraLector from '@/app/components/CamaraLector';
import { mismoCodigo, pesos, piezas, redondo } from '@/lib/catalogo/costo';
import { Foto, Paso } from './Piezas';

const VER = {
  venta: [['', 'Todos'], ['poco', 'Quedan 1 o 2'], ['si', 'En el Mercadito'], ['no', 'No están en el Mercadito']],
  completar: [['', 'Todo lo que falta'], ['foto', 'Les falta foto'], ['costo', 'Les falta costo']],
  todos: [['', 'Todos'], ['foto', 'Les falta foto'], ['texto', 'Les falta descripción']],
  foto: [['', 'Todos']],
  revision: [['', 'Todos']],
  fuera: [['', 'Todos'], ['agotados', 'Agotados'], ['pausados', 'Pausados'], ['foto', 'Sin foto'], ['costo', 'Sin costo']],
};
const PASA = {
  poco: (g) => g.stock > 0 && g.stock <= 2,
  si: (g) => g.miembros.some((p) => p.mostrar_en_mercadito),
  no: (g) => !g.miembros.some((p) => p.mostrar_en_mercadito),
  foto: (g) => g.sinFoto,
  texto: (g) => g.miembros.some((p) => !p.descripcion),
  costo: (g) => g.sinCosto,
  agotados: (g) => g.miembros.some((p) => p.activo && !(p.stock > 0)),
  pausados: (g) => g.miembros.some((p) => !p.activo),
};
const margen = (p) => (Number(p.costo) > 0 && Number(p.precio_venta) > 0 ? 1 - p.costo / p.precio_venta : -1);
const ORDEN = {
  nuevo: ['Más nuevos', (a, b) => b.p.id - a.p.id],
  nombre: ['Nombre, de la A a la Z', (a, b) => a.titulo.localeCompare(b.titulo, 'es')],
  caro: ['Precio, del más alto', (a, b) => b.p.precio_venta - a.p.precio_venta],
  barato: ['Precio, del más bajo', (a, b) => a.p.precio_venta - b.p.precio_venta],
  costo: ['Costo, del más alto', (a, b) => (b.p.costo || 0) - (a.p.costo || 0)],
  deja: ['Los que dejan más', (a, b) => margen(b.p) - margen(a.p)],
  dejamenos: ['Los que dejan menos', (a, b) => (margen(a.p) < 0 ? 9 : margen(a.p)) - (margen(b.p) < 0 ? 9 : margen(b.p))],
  mas: ['Con más piezas', (a, b) => b.stock - a.stock],
  menos: ['Con menos piezas', (a, b) => a.stock - b.stock],
};

// El colaborador no ve precios, costos ni piezas: tampoco puede ordenar por ellos.
const ORDEN_COLABORA = ['nuevo', 'nombre'];

const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const coincide = (g, q) => {
  const texto = sinAcentos(g.miembros.map((p) => `${p.nombre} ${p.codigo_barras} ${p.categoria}`).join(' '));
  return sinAcentos(q).split(/\s+/).every((w) => texto.includes(w)) || g.miembros.some((p) => mismoCodigo(p.codigo_barras, q));
};

const Tarjeta = memo(function Tarjeta({ g, colabora, marcado, marcando, onAbrir, onMarcar, onStock }) {
  const { p } = g;
  const gana = Number(p.costo) > 0 ? p.precio_venta - p.costo : null;
  const varias = g.miembros.length > 1;
  const precios = g.miembros.map((x) => Number(x.precio_venta) || 0);
  const abrir = () => (marcando ? onMarcar(g) : onAbrir(p.id));
  return (
    <article className={`ct-tar ${marcado ? 'ct-sel' : ''}`}>
      <button type="button" className="ct-foto" onClick={abrir} aria-label={`${marcando ? 'Marcar' : 'Abrir'} ${g.titulo}`}><Foto url={g.foto} /></button>
      <div className="ct-sobre">
        {varias && <span className="ct-aviso ct-v">{g.miembros.length} opciones</span>}
        {p.pendiente_aprobacion && colabora && <span className="ct-aviso">En revisión</span>}
        {!p.pendiente_aprobacion && g.miembros.every((x) => !x.activo) && <span className="ct-aviso ct-g">Pausado</span>}
        {g.foto && g.sinCosto && <span className="ct-aviso">Falta costo</span>}
      </div>
      {marcando && (
        <button type="button" className="pv-casilla" aria-pressed={marcado} aria-label={`Marcar ${g.titulo}`} onClick={() => onMarcar(g)}>{marcado && <Check size={18} aria-hidden />}</button>
      )}
      <div className="ct-txt" onClick={abrir}>
        <p className="ct-nom"><span className="ct-dos-l">{g.titulo}</span></p>
        {colabora && <p className="pv-suave ct-et">{p.categoria || 'Sin categoría'}</p>}
        {!colabora && <><p className="ct-pre">{varias && Math.min(...precios) !== Math.max(...precios) && <small>desde </small>}{pesos(Math.min(...precios))}</p>
        {gana === null ? <span className="ct-gana ct-no">Falta el costo</span>
          : gana > 0 ? <span className="ct-gana">Ganas {redondo(gana)}</span>
          : <span className="ct-gana ct-rojo">{gana < 0 ? `Pierdes ${redondo(-gana)}` : 'No ganas nada'}</span>}</>}
      </div>
      {colabora ? <button type="button" className="pv-claro" onClick={abrir}>Editar</button> : <div className="ct-pie">
        {varias
          ? <><span style={{ fontWeight: 700, fontSize: 14 }}>{piezas(g.stock)}</span><button type="button" className="pv-claro" onClick={() => onAbrir(p.id)}>Ver</button></>
          : <><span className="pv-suave ct-et">Piezas</span><Paso valor={p.stock} nombre={p.nombre} onCambiar={(n) => onStock(p.id, n)} /></>}
      </div>}
    </article>
  );
});

export default function Vitrina({ colabora = false, tab, grupos, otras, categorias, marcas, onMarcas, marcando, onMarcando, onAbrir, onStock, onTab, onNuevo, onCategorias, q, setQ }) {
  const [cat, setCat] = useState('');
  const [ver, setVer] = useState('');
  const [orden, setOrden] = useState('nuevo');
  const [camara, setCamara] = useState(false);

  const busca = q.trim();
  const base = grupos.filter((g) => !busca || coincide(g, busca));
  const enTab = [...new Set(grupos.flatMap((g) => g.miembros.map((p) => p.categoria)).filter(Boolean))];
  const chips = categorias.filter((c) => enTab.includes(c));
  const lista = base.filter((g) => (!cat || g.miembros.some((p) => p.categoria === cat)) && (!ver || PASA[ver](g))).sort(ORDEN[orden][1]);
  const enOtras = busca && !lista.length ? otras.map((o) => ({ ...o, n: o.grupos.filter((g) => coincide(g, busca)).length })).filter((o) => o.n) : [];

  // La pistola escribe el código y da Enter: si es de un artículo, se abre.
  const codigoLeido = (texto) => {
    const todos = [grupos, ...otras.map((o) => o.grupos)].flat().flatMap((g) => g.miembros);
    const p = todos.find((x) => mismoCodigo(x.codigo_barras, texto));
    if (p) { setQ(''); onAbrir(p.id); return true; }
    return false;
  };
  const marcadas = lista.length > 0 && lista.every((g) => g.miembros.every((p) => marcas.includes(p.id)));
  const alternarTodas = () => {
    const ids = lista.flatMap((g) => g.miembros.map((p) => p.id));
    onMarcas(marcadas ? marcas.filter((i) => !ids.includes(i)) : [...new Set([...marcas, ...ids])]);
  };

  return (
    <>
      <section className="pv-vidrio ct-barra">
        <div className="ct-fila1">
          <label className="pv-campo">
            <Search size={20} aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por nombre o escanea el código" aria-label="Buscar en el catálogo"
              onKeyDown={(e) => { if (e.key === 'Enter' && busca && !codigoLeido(busca) && lista.length === 1) onAbrir(lista[0].p.id); }} />
          </label>
          <button type="button" className="pv-claro ct-solocel" aria-label="Escanear con la cámara" onClick={() => setCamara(!camara)}><ScanBarcode size={22} aria-hidden /></button>
          {VER[tab].length > 1 && <label className="ct-elegir">Ver<select value={ver} onChange={(e) => setVer(e.target.value)}>{VER[tab].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
          <label className="ct-elegir">Orden<select value={orden} onChange={(e) => setOrden(e.target.value)}>{Object.entries(ORDEN).filter(([k]) => !colabora || ORDEN_COLABORA.includes(k)).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label>
          {!colabora && <button type="button" className="pv-claro" style={{ minHeight: 50 }} onClick={() => { onMarcando(!marcando); onMarcas([]); }}>{marcando ? 'Terminar' : 'Seleccionar varios'}</button>}
        </div>
        <CamaraLector abiertaExterna={camara} alCambiar={setCamara} cerrarAlLeer claseCerrar="pv-claro" onLeer={(t) => { if (!codigoLeido(t[0])) setQ(t[0]); return true; }} />
        <div className="ct-cats">
          <button type="button" className="ct-cat" aria-pressed={!cat} onClick={() => setCat('')}>Todo</button>
          {chips.map((c) => <button key={c} type="button" className="ct-cat" aria-pressed={cat === c} onClick={() => setCat(cat === c ? '' : c)}>{c}</button>)}
          {!colabora && <button type="button" className="ct-cat ct-editar" onClick={onCategorias}>Editar categorías</button>}
        </div>
        {marcando && <button type="button" className="ct-liga" style={{ alignSelf: 'flex-start' }} onClick={alternarTodas}>{marcadas ? 'Quitar todas las marcas' : `Marcar los ${lista.length} que se ven`}</button>}
      </section>
      {lista.length > 0 && (
        <div className="ct-vit">
          {lista.map((g) => (
            <Tarjeta key={g.clave} g={g} colabora={colabora} marcando={marcando} marcado={g.miembros.every((p) => marcas.includes(p.id))} onAbrir={onAbrir} onStock={onStock}
              onMarcar={(x) => { const ids = x.miembros.map((p) => p.id); onMarcas(ids.every((i) => marcas.includes(i)) ? marcas.filter((i) => !ids.includes(i)) : [...new Set([...marcas, ...ids])]); }} />
          ))}
        </div>
      )}
      {!lista.length && (
        <section className="pv-vidrio ct-nada">
          <p className="ct-h2">{busca ? `Nada con «${busca}» aquí` : grupos.length ? 'Ningún artículo con ese filtro' : tab === 'completar' || tab === 'foto' ? 'Todo está completo' : 'Todavía no hay artículos aquí'}</p>
          <div className="ct-opciones">
            {enOtras.map((o) => <button key={o.tab} type="button" className="pv-claro" onClick={() => onTab(o.tab)}>Hay {o.n} en {o.nombre}</button>)}
            {busca && !enOtras.length && <button type="button" className="pv-btn" onClick={() => onNuevo(busca)}>Agregarlo como nuevo</button>}
            {!busca && grupos.length > 0 && <button type="button" className="pv-claro" onClick={() => { setCat(''); setVer(''); }}>Quitar filtros</button>}
          </div>
        </section>
      )}
    </>
  );
}
