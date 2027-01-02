'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import ProductoCard from '../../../components/mercadito/ProductoCard';
import { createClient } from '@supabase/supabase-js';
import TarjetaCliente from '../../../components/cliente/TarjetaCliente';
import { IconHouse, IconCart } from '../../../components/mercadito/HeaderIcons';
import MenuUsuario from '../../../components/mercadito/MenuUsuario';
import { leerCarrito, guardarCarrito, agregarAlCarrito, calcularTotales, CARRITO_EVENTO } from '../../../../lib/mercadito/carritoUtils';
import { irAInicio, volverSeguro } from '../../../../lib/mercadito/navegacion';
import { tituloDe, agruparPublicaciones } from '../../../../lib/mercadito/variantes';
import { COLUMNAS_PUBLICAS } from '../../../../lib/mercadito/columnas';
import { emojiPara } from '../../../../lib/mercadito/categorias';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const botonCaja = { flex: 'none', width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };
const botonGris = { ...botonCaja, background: 'rgba(0,0,0,0.05)', border: '1.5px solid rgba(0,0,0,0.08)', color: '#2a2118' };
const botonNaranja = { ...botonCaja, background: '#c1553a' };

const estrellasLabel = (n) => '★'.repeat(Math.round(n || 0)) + '☆'.repeat(5 - Math.round(n || 0));

export default function FichaProducto() {
  const { id } = useParams();
  const router = useRouter();

  const [producto, setProducto] = useState(null);   // el artículo principal del grupo (o el único)
  const [variantes, setVariantes] = useState([]);   // todas las variantes publicadas (incluye al principal)
  const [selId, setSelId] = useState(null);         // variante elegida
  const [cargando, setCargando] = useState(true);
  const [fotoActiva, setFotoActiva] = useState(null);
  const [cantidad, setCantidad] = useState(1);
  const [agregado, setAgregado] = useState(false);
  const [enCarrito, setEnCarrito] = useState(0);
  const [totalArticulos, setTotalArticulos] = useState(0);

  const [resenas, setResenas] = useState([]);
  const [cliente, setCliente] = useState(null);
  const [misEstrellas, setMisEstrellas] = useState(0);
  const [miComentario, setMiComentario] = useState('');
  const [enviandoResena, setEnviandoResena] = useState(false);
  const [resenaEnviada, setResenaEnviada] = useState(false);
  const [errorResena, setErrorResena] = useState('');
  const [relacionados, setRelacionados] = useState([]);

  useEffect(() => {
    const datos = localStorage.getItem('cliente');
    if (datos) setCliente(JSON.parse(datos));

    (async () => {
      const { data } = await supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('id', id).eq('mostrar_en_mercadito', true).single();
      if (!data) { setProducto(null); setCargando(false); return; }

      // ¿Es parte de un grupo de variantes? Se cargan las hermanas publicadas y con stock:
      // lo agotado no se muestra (y vuelve solo cuando se repone).
      const grupo = data.grupo_id ?? data.id;
      const { data: hermanas } = await supabase
        .from('productos_tienda').select(COLUMNAS_PUBLICAS)
        .or(`id.eq.${grupo},grupo_id.eq.${grupo}`)
        .eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0)
        .order('id', { ascending: true });
      const lista = hermanas || [];
      if (lista.length === 0) { setProducto(null); setCargando(false); return; }
      // El artículo principal da el título, la descripción y las fotos extra,
      // aunque él mismo esté agotado.
      let cabeza = lista.find((m) => m.grupo_id == null);
      if (!cabeza) {
        const { data: h } = await supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('id', grupo).single();
        cabeza = h || lista[0];
      }
      // Si llegó a una variante concreta, esa; si no, la primera.
      const elegida = lista.find((m) => String(m.id) === String(id)) || lista[0];
      setVariantes(lista);
      setProducto(cabeza);
      setSelId(elegida.id);
      setFotoActiva(elegida.imagen_url || cabeza.imagen_url || null);
      setCargando(false);

      const { data: r } = await supabase
        .from('mercadito_resenas')
        .select('*, clientes(nombre)')
        .in('producto_id', [...new Set([...lista.map((m) => m.id), cabeza.id])])
        .order('creado_en', { ascending: false });
      setResenas(r || []);
    })();
  }, [id]);

  // "También te puede gustar": de la misma categoría, con foto primero.
  useEffect(() => {
    if (!producto?.categoria) return;
    (async () => {
      const { data } = await supabase
        .from('productos_tienda').select(COLUMNAS_PUBLICAS)
        .eq('categoria', producto.categoria)
        .eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0)
        .order('id', { ascending: false }).limit(60);
      const grupo = producto.grupo_id ?? producto.id;
      const otros = agruparPublicaciones((data || []).filter((p) => (p.grupo_id ?? p.id) !== grupo));
      setRelacionados([...otros.filter((p) => p.imagen_url), ...otros.filter((p) => !p.imagen_url)].slice(0, 5));
    })();
  }, [producto]);

  useEffect(() => {
    if (selId == null) return;

    const actualizarEnCarrito = () => {
      const cart = leerCarrito();
      const linea = cart.find((l) => String(l.productoId) === String(selId));
      setEnCarrito(linea?.cantidad || 0);
      setTotalArticulos(calcularTotales(cart).totalArticulos);
    };
    actualizarEnCarrito();
    window.addEventListener(CARRITO_EVENTO, actualizarEnCarrito);
    window.addEventListener('storage', actualizarEnCarrito);
    return () => {
      window.removeEventListener(CARRITO_EVENTO, actualizarEnCarrito);
      window.removeEventListener('storage', actualizarEnCarrito);
    };
  }, [selId]);

  if (cargando) {
    return <div style={{ minHeight: '100vh', background: 'radial-gradient(60% 50% at 8% 4%, rgba(63,95,154,0.14), transparent 70%), radial-gradient(55% 45% at 96% 100%, rgba(193,85,58,0.16), transparent 70%), linear-gradient(175deg,#fdfaf5 0,#fbf8f3 40%,#f5ecdf 100%)' }} />;
  }
  if (!producto) {
    return (
      <div style={{ minHeight: '100vh', background: 'radial-gradient(60% 50% at 8% 4%, rgba(63,95,154,0.14), transparent 70%), radial-gradient(55% 45% at 96% 100%, rgba(193,85,58,0.16), transparent 70%), linear-gradient(175deg,#fdfaf5 0,#fbf8f3 40%,#f5ecdf 100%)', color: 'rgba(42,33,24,0.55)', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-poppins)' }}>
        <div>Este producto ya no está disponible.</div>
        <button onClick={() => router.push('/mercadito')} style={{ background: '#c1553a', color: '#fff', border: 'none', borderRadius: 12, padding: '11px 20px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Ver el Mercadito</button>
      </div>
    );
  }

  const sel = variantes.find((m) => m.id === selId) || producto;
  const conVariantes = variantes.length > 1;
  const titulo = tituloDe(producto);
  const stock = Number(sel.stock) || 0;
  const disponibleParaAgregar = Math.max(0, stock - enCarrito);
  const stockLabel = stock <= 0 ? '❌ Agotado' : stock <= 3 ? `⚠️ Últimas piezas (${stock})` : '✅ En stock';
  const miniaturas = [...new Set([sel.imagen_url || producto.imagen_url, ...(producto.galeria || [])].filter(Boolean))];
  const elegirVariante = (m) => {
    setSelId(m.id);
    setCantidad(1);
    setFotoActiva(m.imagen_url || producto.imagen_url || null);
  };
  const avgStars = resenas.length ? resenas.reduce((a, r) => a + r.estrellas, 0) / resenas.length : 0;

  const agregarAlCarritoYVolver = () => {
    const cart = agregarAlCarrito(leerCarrito(), sel, cantidad);
    guardarCarrito(cart);
    setAgregado(true);
    setTimeout(() => setAgregado(false), 6000);
  };

  const shareText = encodeURIComponent(`Mira este producto en el Mercadito de Denog: ${sel.nombre} — $${money(sel.precio_venta)} MXN\n${typeof window !== 'undefined' ? window.location.href : ''}`);

  const enviarResena = async () => {
    if (!misEstrellas) { setErrorResena('Selecciona una calificación en estrellas.'); return; }
    setEnviandoResena(true);
    setErrorResena('');
    try {
      const res = await fetch('/api/mercadito/resenas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ producto_id: sel.id, cliente_id: cliente.id, estrellas: misEstrellas, comentario: miComentario.trim() }),
      });
      const datos = await res.json();
      if (!datos.ok) throw new Error(datos.mensaje || 'No se pudo enviar tu opinión.');
      setResenaEnviada(true);
      setResenas((r) => [{ estrellas: misEstrellas, comentario: miComentario.trim(), clientes: { nombre: cliente.nombre } }, ...r]);
    } catch (err) {
      setErrorResena(err.message);
    } finally {
      setEnviandoResena(false);
    }
  };


  const cristal = { background: 'rgba(255,255,255,0.62)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 22px 50px rgba(120,80,50,0.14), inset 0 1px 0 #fff' };
  const agregarRelacionado = (p) => {
    guardarCarrito(agregarAlCarrito(leerCarrito(), p, 1));
  };
  const chipBase = { padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700 };

  return (
    <TarjetaCliente maxWidth={1100} plano>
      <style>{`.fp-grid{display:grid;grid-template-columns:1fr;gap:20px;margin-top:18px}@media(min-width:860px){.fp-grid{grid-template-columns:1.05fr 1fr;gap:26px;align-items:start}}.fp-rel{display:grid;grid-template-columns:repeat(2,1fr);gap:16px}@media(min-width:640px){.fp-rel{grid-template-columns:repeat(3,1fr)}}@media(min-width:960px){.fp-rel{grid-template-columns:repeat(5,1fr)}}.fp-th{transition:transform .2s}.fp-th:hover{transform:translateY(-3px)}.pcard{transition:transform .25s ease,box-shadow .25s ease}.pcard:hover{transform:translateY(-6px);box-shadow:0 34px 60px rgba(120,80,50,.22),0 6px 14px rgba(120,80,50,.08)!important}`}</style>

      {/* Encabezado: cápsula de cristal flotante */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 18px 44px rgba(120,80,50,0.14), inset 0 1px 0 #fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div onClick={() => volverSeguro(router, '/mercadito')} style={{ ...botonGris, fontSize: 20 }}>←</div>
          <div onClick={() => irAInicio(router, cliente)} style={botonNaranja} title="Inicio">
            <IconHouse size={18} fill="#fff" />
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/assets/wordmark-v2.png" alt="Denog" width={44} height={40} style={{ width: 44, height: 'auto', filter: 'drop-shadow(0 4px 10px rgba(63,95,154,.28))' }} />
          <div style={{ fontFamily: 'var(--font-baloo2)', color: '#2a2118', fontWeight: 700, fontSize: 22 }}>Mercadito</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div onClick={() => router.push('/mercadito/carrito')} style={{ ...botonCaja, position: 'relative', background: 'rgba(193,85,58,0.13)' }} title="Carrito">
            <IconCart size={18} fill="#c1553a" />
            {totalArticulos > 0 && (
              <span style={{ position: 'absolute', top: -4, right: -4, width: 16, height: 16, background: '#c1553a', color: '#fff', fontSize: 9, fontWeight: 800, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid #fbf8f3' }}>
                {totalArticulos}
              </span>
            )}
          </div>
          <MenuUsuario cliente={cliente} onLogin={setCliente} />
        </div>
      </div>

      {/* Ruta: Mercadito › Categoría */}
      <div style={{ margin: '14px 6px 0', fontSize: 12.5, color: 'rgba(42,33,24,0.55)' }}>
        <span onClick={() => router.push('/mercadito')} style={{ cursor: 'pointer', color: '#a3432b', fontWeight: 700 }}>Mercadito</span>
        {producto.categoria && <> › <span onClick={() => router.push('/mercadito?categoria=' + encodeURIComponent(producto.categoria))} style={{ cursor: 'pointer' }}>{emojiPara(producto.categoria)} {producto.categoria}</span></>}
      </div>

      <div className="fp-grid">
        {/* Foto flotante */}
        <div>
          <div
            style={{
              ...cristal, width: '100%', aspectRatio: '1 / 1', borderRadius: 28, padding: 12,
            }}
          >
            <div style={{ width: '100%', height: '100%', borderRadius: 20, background: fotoActiva ? `center / contain no-repeat url(${fotoActiva}), #fff` : 'rgba(193,85,58,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 64 }}>
              {!fotoActiva && '🛍️'}
            </div>
          </div>
          {miniaturas.length > 1 && (
            <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
              {miniaturas.map((url, i) => (
                <div
                  key={i}
                  className="fp-th"
                  onClick={() => setFotoActiva(url)}
                  style={{
                    width: 62, height: 62, borderRadius: 14, cursor: 'pointer',
                    background: `center / cover no-repeat url(${url})`,
                    border: url === fotoActiva ? '2.5px solid #c1553a' : '2px solid #fff',
                    boxShadow: '0 8px 18px rgba(120,80,50,0.15)',
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Panel de compra flotante */}
        <div style={{ ...cristal, borderRadius: 28, padding: 22 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            {producto.categoria && <span style={{ ...chipBase, background: 'rgba(63,95,154,0.12)', color: '#3f5f9a' }}>{emojiPara(producto.categoria)} {producto.categoria}</span>}
            <span style={{ ...chipBase, background: stock <= 0 ? 'rgba(192,57,43,0.12)' : stock <= 3 ? 'rgba(184,134,11,0.14)' : 'rgba(46,125,79,0.12)', color: stock <= 0 ? '#c0392b' : stock <= 3 ? '#8a6508' : '#2e7d4f' }}>{stockLabel}</span>
          </div>

          <h1 style={{ color: '#2a2118', fontSize: 25, fontWeight: 700, lineHeight: 1.2, margin: 0, fontFamily: 'var(--font-baloo2)' }}>{titulo}</h1>
          <div style={{ color: '#c1553a', fontSize: 34, fontWeight: 800, marginTop: 8, lineHeight: 1, fontFamily: 'var(--font-baloo2)' }}>${money(sel.precio_venta)} <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(42,33,24,0.5)' }}>MXN</span></div>

          {resenas.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <div style={{ color: '#facc15', fontSize: 15, letterSpacing: 1 }}>{estrellasLabel(avgStars)}</div>
              <div style={{ color: 'rgba(42,33,24,0.55)', fontSize: 12 }}>{avgStars.toFixed(1)} · {resenas.length} opinión(es)</div>
            </div>
          )}

          {conVariantes && (
            <div style={{ marginTop: 16 }}>
              <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
                Opción: <span style={{ color: '#2a2118' }}>{sel.variante}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {variantes.map((m) => {
                  const activa = m.id === selId;
                  const agot = (Number(m.stock) || 0) <= 0;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => elegirVariante(m)}
                      aria-pressed={activa}
                      style={{
                        cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, borderRadius: 12, padding: '9px 14px',
                        background: activa ? '#c1553a' : 'rgba(255,255,255,0.85)',
                        color: activa ? '#fff' : agot ? 'rgba(42,33,24,0.35)' : '#2a2118',
                        border: activa ? '1.5px solid #c1553a' : '1.5px solid rgba(255,255,255,0.95)',
                        boxShadow: activa ? '0 8px 18px rgba(193,85,58,0.3)' : '0 4px 12px rgba(120,80,50,0.08)',
                        textDecoration: agot && !activa ? 'line-through' : 'none',
                      }}
                    >
                      {m.variante || m.nombre}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {producto.descripcion && (
            <div style={{ color: 'rgba(42,33,24,0.7)', fontSize: 14, lineHeight: 1.7, marginTop: 16 }}>{producto.descripcion}</div>
          )}

          {disponibleParaAgregar > 0 ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 20 }}>
                <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 13, fontWeight: 600 }}>Cantidad</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.85)', border: '1px solid #fff', borderRadius: 14, padding: 4, boxShadow: '0 4px 12px rgba(120,80,50,0.08)' }}>
                  <div onClick={() => setCantidad((c) => Math.max(1, c - 1))} style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(193,85,58,0.1)', color: '#a3432b', fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', userSelect: 'none' }}>−</div>
                  <div style={{ color: '#2a2118', fontSize: 16, fontWeight: 700, width: 28, textAlign: 'center' }}>{Math.min(cantidad, disponibleParaAgregar)}</div>
                  <div onClick={() => setCantidad((c) => Math.min(disponibleParaAgregar, c + 1))} style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(193,85,58,0.1)', color: '#a3432b', fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', userSelect: 'none' }}>+</div>
                </div>
              </div>
              {enCarrito > 0 && (
                <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 11.5, marginTop: 8 }}>Ya tienes {enCarrito} en tu carrito · quedan {disponibleParaAgregar} disponibles</div>
              )}
              <button
                type="button"
                onClick={agregarAlCarritoYVolver}
                style={{ position: 'sticky', bottom: 14, zIndex: 20, width: '100%', textAlign: 'center', background: agregado ? '#2e7d4f' : 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', fontWeight: 800, fontSize: 15.5, border: 'none', borderRadius: 16, padding: 16, marginTop: 16, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 14px 30px rgba(193,85,58,0.35)' }}
              >
                {agregado ? '✅ Agregado al carrito' : '🛒 Agregar al carrito'}
              </button>
            </>
          ) : stock > 0 && (
            <div style={{ color: 'rgba(42,33,24,0.55)', fontSize: 12.5, marginTop: 20, textAlign: 'center', background: 'rgba(255,255,255,0.7)', borderRadius: 14, padding: 13 }}>
              Ya tienes todo el stock disponible ({stock}) en tu carrito.
            </div>
          )}

          <a
            href={`https://wa.me/?text=${shareText}`}
            target="_blank" rel="noreferrer"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', background: 'rgba(37,211,102,0.12)', border: '1.5px solid rgba(37,211,102,0.4)', color: '#1f8a4c', fontWeight: 700, fontSize: 13, borderRadius: 14, padding: 12, marginTop: 12 }}
          >
            💬 Compartir por WhatsApp
          </a>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 16, color: 'rgba(42,33,24,0.65)', fontSize: 12.5 }}>
            <div>🚚 Se agrega a tu próxima entrega o es de entrega inmediata</div>
            <div>💬 También puedes pedirlo por WhatsApp</div>
          </div>
        </div>
      </div>

      {/* También te puede gustar */}
      {relacionados.length > 0 && (
        <div style={{ marginTop: 34 }}>
          <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 20, margin: '0 6px 14px', fontFamily: 'var(--font-baloo2)' }}>También te puede gustar</div>
          <div className="fp-rel">
            {relacionados.map((p) => <ProductoCard key={p.id} producto={p} onAdd={agregarRelacionado} />)}
          </div>
        </div>
      )}

      {/* Opiniones */}
      <div style={{ ...cristal, borderRadius: 28, padding: 22, marginTop: 34, marginBottom: 20 }}>
        <div style={{ color: '#2a2118', fontWeight: 700, fontSize: 18, marginBottom: 12, fontFamily: 'var(--font-baloo2)' }}>Opiniones de clientes</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
          {resenas.length === 0 && <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 12.5 }}>Todavía no hay opiniones de este producto.</div>}
          {resenas.map((r, i) => (
            <div key={i} style={{ background: 'rgba(255,255,255,0.8)', border: '1px solid #fff', borderRadius: 16, padding: 14, boxShadow: '0 6px 16px rgba(120,80,50,0.08)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <div style={{ color: '#2a2118', fontSize: 13, fontWeight: 700 }}>{r.clientes?.nombre || 'Cliente'}</div>
                <div style={{ color: '#facc15', fontSize: 13, letterSpacing: 1 }}>{estrellasLabel(r.estrellas)}</div>
              </div>
              {r.comentario && <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 13, lineHeight: 1.5 }}>{r.comentario}</div>}
            </div>
          ))}
        </div>

        {cliente ? (
          resenaEnviada ? (
            <div style={{ color: '#2e7d4f', fontSize: 13, fontWeight: 700 }}>✅ Gracias por tu opinión.</div>
          ) : (
            <>
              <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 12, marginBottom: 8 }}>Disponible si compraste este producto.</div>
              <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} onClick={() => setMisEstrellas(n)} style={{ fontSize: 24, color: n <= misEstrellas ? '#facc15' : 'rgba(0,0,0,0.15)', cursor: 'pointer' }}>★</div>
                ))}
              </div>
              <textarea
                value={miComentario}
                onChange={(e) => setMiComentario(e.target.value)}
                placeholder="Cuéntanos qué tal el producto…"
                style={{ width: '100%', minHeight: 70, background: 'rgba(255,255,255,0.8)', border: '1px solid #fff', borderRadius: 14, padding: '11px 13px', color: '#2a2118', fontSize: 13, marginBottom: 10, outline: 'none', fontFamily: 'inherit', resize: 'none', boxShadow: 'inset 0 1px 3px rgba(120,80,50,0.08)' }}
              />
              {errorResena && <div style={{ color: '#c0392b', fontSize: 12, marginBottom: 8 }}>{errorResena}</div>}
              <div
                onClick={enviandoResena ? undefined : enviarResena}
                style={{ textAlign: 'center', background: 'rgba(193,85,58,0.1)', border: '1.5px solid rgba(193,85,58,0.4)', color: '#a3432b', fontWeight: 700, fontSize: 13, borderRadius: 12, padding: 12, cursor: enviandoResena ? 'default' : 'pointer' }}
              >
                {enviandoResena ? 'Enviando…' : 'Enviar opinión'}
              </div>
            </>
          )
        ) : (
          <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 12.5 }}>Inicia sesión y compra el producto para poder dejar tu opinión.</div>
        )}
      </div>

      {agregado && (
        <div style={{ position: 'fixed', left: 12, right: 12, bottom: 84, zIndex: 60, maxWidth: 460, margin: '0 auto', ...cristal, background: 'rgba(255,255,255,0.92)', borderRadius: 22, padding: 14 }}>
          <div style={{ color: '#2e7d4f', fontWeight: 800, fontSize: 14, marginBottom: 10 }}>✅ Agregado al carrito · Total ${money(calcularTotales(leerCarrito()).total)}</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => router.push('/mercadito')} style={{ flex: 1, background: 'rgba(193,85,58,0.1)', color: '#a3432b', fontWeight: 700, fontSize: 13, border: 'none', borderRadius: 12, padding: 11, cursor: 'pointer', fontFamily: 'inherit' }}>Seguir comprando</button>
            <button type="button" onClick={() => router.push('/mercadito/carrito')} style={{ flex: 1, background: 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', fontWeight: 800, fontSize: 13, border: 'none', borderRadius: 12, padding: 11, cursor: 'pointer', fontFamily: 'inherit' }}>Ir al carrito →</button>
          </div>
        </div>
      )}
    </TarjetaCliente>
  );
}
