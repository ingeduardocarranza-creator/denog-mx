'use client';

// Catálogo del colaborador: el mismo diseño del admin, sin precios, costos ni
// piezas. Puede agregar artículos (quedan en revisión) y completar su ficha.
import '@/app/components/pos/vidrio.css';
import '@/app/components/catalogo/catalogo.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/catalogo/api';
import Encabezado from '@/app/components/catalogo/Encabezado';
import Vitrina from '@/app/components/catalogo/Vitrina';
import FichaColaborador from '@/app/components/catalogo/FichaColaborador';
import { Pregunta } from '@/app/components/catalogo/Piezas';

const PESTANAS = [['todos', 'Artículos'], ['foto', 'Les falta foto'], ['revision', 'En revisión']];
const DE_SIEMPRE = ['Ropa', 'Calzado', 'Comida / Snacks', 'Artículos de Hogar', 'Cuidado Personal'];
const nada = () => {};

export default function CatalogoColaborador() {
  const [productos, setProductos] = useState(null);
  const [falla, setFalla] = useState('');
  const [tab, setTab] = useState('todos');
  const [q, setQ] = useState('');
  const [ventana, setVentana] = useState(null);     // { id } o { nuevo, texto }
  const [pregunta, setPregunta] = useState(null);
  const [aviso, setAviso] = useState(null);

  const cargar = useCallback(async () => {
    try { setProductos((await api('GET')).productos); setFalla(''); } catch (e) { setFalla(e.message); }
  }, []);
  useEffect(() => { const t = setTimeout(cargar, 0); return () => clearTimeout(t); }, [cargar]);

  const reloj = useRef(0);
  const avisar = useCallback((texto) => {
    setAviso(texto);
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setAviso(null), 3500);
  }, []);
  const preguntar = useCallback((p) => new Promise((ok) => setPregunta({ ...p, contestar: (si) => { setPregunta(null); ok(si); } })), []);

  const { grupos, categorias } = useMemo(() => {
    const todos = productos || [];
    const fotos = new Map(todos.map((p) => [p.id, p.imagen_url]));
    // Cada talla o color va en su propia tarjeta, porque cada una se edita aparte.
    const g = { todos: [], foto: [], revision: [] };
    for (const p of todos) {
      const foto = p.imagen_url || fotos.get(p.grupo_id) || null;
      const t = { clave: String(p.id), p, miembros: [p], titulo: p.nombre || '', stock: 0, foto, sinFoto: !foto, sinCosto: false };
      if (p.pendiente_aprobacion) { g.revision.push(t); continue; }
      g.todos.push(t);
      if (t.sinFoto && p.activo) g.foto.push(t);
    }
    return { grupos: g, categorias: [...new Set([...DE_SIEMPRE, ...todos.map((p) => p.categoria).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'es')) };
  }, [productos]);

  const irA = (t) => { setTab(t); if (t !== tab) window.scrollTo({ top: 0 }); };
  const cerrar = () => setVentana(null);
  const elegido = ventana?.id ? productos?.find((p) => p.id === ventana.id) : null;

  return (
    <div className="pv ct">
      <div className="pv-marco">
        <Encabezado pestanas={PESTANAS} tab={tab} cuenta={productos ? { todos: grupos.todos.length, foto: grupos.foto.length, revision: grupos.revision.length } : {}} onTab={irA} onAgregar={() => setVentana({ nuevo: true })} />
        {!productos && <section className="pv-vidrio ct-nada"><p className="ct-h2">{falla || 'Cargando el catálogo…'}</p>{falla && <div className="ct-opciones"><button type="button" className="pv-claro" onClick={cargar}>Intentar otra vez</button></div>}</section>}
        {productos && tab === 'revision' && <p className="pv-suave" style={{ padding: '0 8px', fontWeight: 600 }}>Lo que agregas espera aquí hasta que el admin le ponga precio y piezas.</p>}
        {productos && (
          <Vitrina key={tab} colabora tab={tab} grupos={grupos[tab]} categorias={categorias} q={q} setQ={setQ} marcas={[]} onMarcas={nada} marcando={false} onMarcando={nada} onStock={nada} onCategorias={nada}
            otras={PESTANAS.filter(([k]) => k !== tab && k !== 'foto').map(([k, nombre]) => ({ tab: k, nombre, grupos: grupos[k] }))}
            onAbrir={(id) => setVentana({ id })} onTab={irA} onNuevo={(texto) => setVentana({ nuevo: true, texto })} />
        )}
      </div>
      {productos && (elegido || ventana?.nuevo) && (
        <FichaColaborador key={elegido?.id || 'nuevo'} p={elegido} textoInicial={ventana.texto} productos={productos} categorias={categorias} preguntar={preguntar} avisar={avisar}
          onVer={(id) => setVentana({ id })} onCerrar={cerrar} onGuardado={(nuevo) => { cerrar(); if (nuevo) { setQ(''); irA('revision'); } cargar(); }} />
      )}
      <Pregunta pregunta={pregunta} />
      {aviso && <div className="ct-tost" role="status" onClick={() => setAviso(null)}>{aviso}</div>}
    </div>
  );
}
