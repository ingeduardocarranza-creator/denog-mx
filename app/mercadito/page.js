'use client';

import React from 'react';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import ProductoCard from '../components/mercadito/ProductoCard';
import { agruparPublicaciones } from '../../lib/mercadito/variantes';
import { COLUMNAS_PUBLICAS } from '../../lib/mercadito/columnas';
import TarjetaCliente from '../components/cliente/TarjetaCliente';
import { IconHouse, IconCart } from '../components/mercadito/HeaderIcons';
import MenuUsuario from '../components/mercadito/MenuUsuario';
import { emojiPara } from '../../lib/mercadito/categorias';
import { leerCarrito, guardarCarrito, agregarAlCarrito, calcularTotales, CARRITO_EVENTO } from '../../lib/mercadito/carritoUtils';
import { irAInicio, volverSeguro } from '../../lib/mercadito/navegacion';

// Invitación al grupo de ventas. Si cambia el enlace, cambiarlo también en app/pantalla/page.js.
const LINK_GRUPO_WHATSAPP = 'https://chat.whatsapp.com/IV2gJFYKrnX0eWYMk4xoB9';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const botonCaja = { flex: 'none', width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };
const botonGris = { ...botonCaja, background: 'rgba(0,0,0,0.05)', border: '1.5px solid rgba(0,0,0,0.08)', color: '#2a2118' };
const botonNaranja = { ...botonCaja, background: '#c1553a' };

export default function MercaditoCatalogo() {
  const router = useRouter();
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [query, setQuery] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('Todos');
  const [cart, setCart] = useState([]);
  const [cliente, setCliente] = useState(null);
  const [verTodas, setVerTodas] = useState(false);

  // Desde la portada se puede llegar con ?categoria=Nombre ya filtrado.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('categoria');
    if (c) setCategoriaActiva(c);
  }, []);

  useEffect(() => {
    setCart(leerCarrito());
    const datos = localStorage.getItem('cliente');
    if (datos) { try { setCliente(JSON.parse(datos)) } catch {} }
    (async () => {
      const { data } = await supabase
        .from('productos_tienda')
        .select(COLUMNAS_PUBLICAS)
        .eq('activo', true)
        .eq('mostrar_en_mercadito', true)
        .gt('stock', 0) // sin stock no se muestra; al reponer vuelve solo
        .order('id', { ascending: false });
      setProductos(data || []);
      setCargando(false);
    })();

    // El carrito puede cambiar desde otra pestaña (evento "storage") o desde
    // esta misma sin recargar (evento propio que dispara guardarCarrito) —
    // en ambos casos refrescamos el badge/cantidades al instante.
    const onCambio = () => setCart(leerCarrito());
    window.addEventListener(CARRITO_EVENTO, onCambio);
    window.addEventListener('storage', onCambio);
    return () => {
      window.removeEventListener(CARRITO_EVENTO, onCambio);
      window.removeEventListener('storage', onCambio);
    };
  }, []);

  const cantidadEnCarrito = (productoId) => cart.find((l) => l.productoId === productoId)?.cantidad || 0;
  // Publicación con variantes: lo que hay en el carrito de todas sus variantes.
  const enCarritoDe = (p) => (p.variantes ? p.variantes.reduce((n, v) => n + cantidadEnCarrito(v.id), 0) : cantidadEnCarrito(p.id));

  const categorias = useMemo(() => {
    // Las categorías con más productos primero.
    const cuenta = {};
    productos.forEach((p) => { if (p.categoria) cuenta[p.categoria] = (cuenta[p.categoria] || 0) + 1; });
    const unicas = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]);
    return ['Todos', ...unicas];
  }, [productos]);

  // Las variantes de un mismo artículo (Talla S, M, L…) se ven como UNA tarjeta.
  const publicaciones = useMemo(() => agruparPublicaciones(productos), [productos]);

  const productosFiltrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visibles = publicaciones.filter((p) =>
      // Al buscar se revisan TODAS las categorías; el chip activo solo filtra cuando no hay búsqueda.
      (q !== '' || categoriaActiva === 'Todos' || p.categoria === categoriaActiva) &&
      (q === '' || p.nombre.toLowerCase().includes(q) ||
        (p.categoria || '').toLowerCase().includes(q) ||
        (p.variantes || []).some((v) => (v.nombre || '').toLowerCase().includes(q)))
    );
    // Orden: con stock y con foto primero, luego con stock sin foto (siguen
    // activos pero al final), y al fondo los agotados (también con foto antes).
    // Antes de este orden iban revueltos: de 303 productos publicados 81 están
    // en cero. Una repisa donde uno de cada cuatro no se puede comprar se siente
    // vacía aunque esté llena.
    const hayStock = (p) => (Number(p.stock) || 0) > 0;
    const conFoto = (p) => !!p.imagen_url;
    const conStock = visibles.filter(hayStock);
    const agotados = visibles.filter((p) => !hayStock(p));
    return [
      ...conStock.filter(conFoto), ...conStock.filter((p) => !conFoto(p)),
      ...agotados.filter(conFoto), ...agotados.filter((p) => !conFoto(p)),
    ];
  }, [publicaciones, categoriaActiva, query]);

  const disponibles = useMemo(
    () => productosFiltrados.filter((p) => (Number(p.stock) || 0) > 0).length,
    [productosFiltrados]
  );

  const agregar = (producto) => {
    const next = agregarAlCarrito(cart, producto, 1);
    setCart(next);
    guardarCarrito(next);
  };

  const { totalArticulos, total } = calcularTotales(cart);

  return (
    <TarjetaCliente maxWidth={1240} plano>
      <style>{`.pcard{transition:transform .25s ease,box-shadow .25s ease}.pcard:hover{transform:translateY(-6px);box-shadow:0 34px 60px rgba(120,80,50,.22),0 6px 14px rgba(120,80,50,.08)!important}.chip-mas{display:none!important}@media(max-width:760px){.chip-mas{display:flex!important}.chips-row:not(.abierto) .chip-extra{display:none!important}}`}</style>
      <div style={{ paddingBottom: totalArticulos > 0 ? 84 : 24 }}>
        {/* Encabezado: cápsula de cristal flotante */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 18px 44px rgba(120,80,50,0.14), inset 0 1px 0 #fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div onClick={() => volverSeguro(router, '/')} style={{ ...botonGris, fontSize: 20 }}>←</div>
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
        <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 13, textAlign: 'center', margin: '14px 4px 0' }}>
          Productos listos para agregar a tu próxima entrega o de entrega inmediata
        </div>

        {/* Publicidad del grupo de WhatsApp: a esta página llega el QR de la lona */}
        <a
          href={LINK_GRUPO_WHATSAPP}
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 560, margin: '14px auto 0', padding: '12px 16px', borderRadius: 18, background: 'linear-gradient(135deg,#1f8a4c,#17693a)', color: '#fff', textDecoration: 'none', boxShadow: '0 12px 28px rgba(31,138,76,0.28)' }}
        >
          <span style={{ fontSize: 26 }}>💬</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>Únete a nuestro grupo de WhatsApp</span>
            <span style={{ display: 'block', fontSize: 12.5, opacity: 0.9 }}>Ahí publicamos las ventas en línea</span>
          </span>
          <span style={{ flex: 'none', background: '#fff', color: '#17693a', fontWeight: 800, fontSize: 13, borderRadius: 999, padding: '8px 14px' }}>Unirme</span>
        </a>

        {/* Buscador + categorías sueltas (sin tarjetón) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, margin: '16px 4px 6px' }}>
          <div style={{ flex: '1 1 260px', maxWidth: 420, display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.8)', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 8px 22px rgba(120,80,50,0.1), inset 0 1px 0 #fff', borderRadius: 14, padding: '11px 14px' }}>
            <span style={{ opacity: 0.5, fontSize: 14 }}>🔍</span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto…"
              style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#2a2118', fontSize: 14 }}
            />
          </div>
          <div className={'chips-row' + (verTodas ? ' abierto' : '')} style={{ flex: '1 1 100%', display: 'flex', flexWrap: 'wrap', gap: 8, padding: '4px 2px 10px' }}>
            {categorias.map((c, idx) => {
              const activa = query.trim() === '' && c === categoriaActiva;
              return (
                <button
                  key={c}
                  className={idx >= 7 && !activa ? 'chip-extra' : ''}
                  onClick={() => { setQuery(''); setCategoriaActiva(c); }}
                  style={{
                    flex: 'none', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
                    padding: '9px 14px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: 12.5, fontWeight: 700,
                    background: activa ? '#c1553a' : 'rgba(255,255,255,0.8)',
                    color: activa ? '#fff' : '#2a2118',
                    border: activa ? '1px solid #c1553a' : '1px solid rgba(255,255,255,0.95)',
                    boxShadow: activa ? '0 8px 20px rgba(193,85,58,0.3)' : '0 4px 12px rgba(120,80,50,0.08)',
                  }}
                >
                  <span>{c === 'Todos' ? '✨' : emojiPara(c)}</span>{c === 'Todos' ? 'Lo nuevo' : c}
                </button>
              );
            })}
            {categorias.length > 8 && (
              <button
                className="chip-mas"
                onClick={() => setVerTodas((v) => !v)}
                style={{ flex: 'none', padding: '9px 14px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, background: 'transparent', color: '#a3432b', border: '1.5px dashed rgba(193,85,58,0.5)' }}
              >
                {verTodas ? 'Ver menos ▴' : `Ver todas (${categorias.length - 1}) ▾`}
              </button>
            )}
          </div>
        </div>

        {/* Catálogo */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" style={{ padding: 6, gap: 18 }}>
          {cargando ? (
            <div style={{ gridColumn: '1 / -1', color: 'rgba(42,33,24,0.4)', fontSize: 13, textAlign: 'center', padding: '40px 0' }}>Cargando catálogo…</div>
          ) : productosFiltrados.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', color: 'rgba(42,33,24,0.4)', fontSize: 13, textAlign: 'center', padding: '40px 0' }}>No hay productos que coincidan.</div>
          ) : (
            <>
              {productosFiltrados.map((p, i) => (
                <React.Fragment key={p.id}>
                  {/* Separador justo donde empiezan los agotados, para que se
                      entienda que la repisa de arriba sí se puede comprar. */}
                  {i === disponibles && disponibles > 0 && (
                    <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 12, margin: '14px 0 2px' }}>
                      <div style={{ flex: 1, height: 1, background: 'rgba(42,33,24,0.10)' }} />
                      <span style={{ color: 'rgba(42,33,24,0.45)', fontSize: 11.5, fontWeight: 700, letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
                        Por ahora agotados
                      </span>
                      <div style={{ flex: 1, height: 1, background: 'rgba(42,33,24,0.10)' }} />
                    </div>
                  )}
                  <ProductoCard producto={p} onAdd={agregar} enCarrito={enCarritoDe(p)} etiqueta={i < 2 && p.imagen_url && categoriaActiva === 'Todos' && query === '' ? 'NUEVO' : null} />
                </React.Fragment>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Barra inferior fija del carrito */}
      {totalArticulos > 0 && (
        <div
          onClick={() => router.push('/mercadito/carrito')}
          style={{
            position: 'fixed', bottom: 14, left: 14, right: 14, zIndex: 30,
            maxWidth: 620, margin: '0 auto', borderRadius: 18,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '14px 20px', background: 'linear-gradient(135deg,#c1553a,#a3432b)', cursor: 'pointer', boxShadow: '0 -10px 30px rgba(193,85,58,0.28)',
          }}
        >
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 13 }}>🛒 {totalArticulos} artículo(s)</div>
          <div style={{ color: '#fff', fontWeight: 800, fontSize: 14 }}>Ver carrito · ${money(total)} →</div>
        </div>
      )}
    </TarjetaCliente>
  );
}
