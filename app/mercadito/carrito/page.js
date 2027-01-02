'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import TarjetaCliente from '../../components/cliente/TarjetaCliente';
import { IconHouse } from '../../components/mercadito/HeaderIcons';
import MenuUsuario from '../../components/mercadito/MenuUsuario';
import { leerCarrito, guardarCarrito, actualizarCantidad, quitarLinea, calcularTotales, sincronizarStock } from '../../../lib/mercadito/carritoUtils';
import { irAInicio, volverSeguro } from '../../../lib/mercadito/navegacion';
import { separarTalla } from '../../../lib/tallas';
import { CantidadBox, TallaTag } from '../../components/cliente/LineaProducto';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const cristal = { background: 'rgba(255,255,255,0.62)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 18px 44px rgba(120,80,50,0.13), inset 0 1px 0 #fff' };
const botonCaja = { flex: 'none', width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };
const botonGris = { ...botonCaja, background: 'rgba(255,255,255,0.8)', border: '1px solid #fff', boxShadow: '0 4px 12px rgba(120,80,50,0.1)', color: '#2a2118' };
const botonNaranja = { ...botonCaja, background: '#c1553a', boxShadow: '0 6px 14px rgba(193,85,58,0.3)' };
const cta = { display: 'block', width: '100%', textAlign: 'center', textDecoration: 'none', background: 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', fontWeight: 800, fontSize: 15.5, border: 'none', borderRadius: 16, padding: 15, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 14px 30px rgba(193,85,58,0.33)' };

export default function CarritoMercadito() {
  const router = useRouter();
  const [cart, setCart] = useState([]);
  const [stockPorProducto, setStockPorProducto] = useState({});
  const [listo, setListo] = useState(false);
  const [aviso, setAviso] = useState('');
  const [cliente, setCliente] = useState(null);

  useEffect(() => {
    const datos = localStorage.getItem('cliente');
    if (datos) { try { setCliente(JSON.parse(datos)) } catch {} }
  }, []);

  // Trae el stock real y fresco de cada producto en el carrito, y ajusta el
  // carrito si algo cambió desde que se agregó (bajó el stock, se agotó, o
  // ya no existe/no está publicado) — misma regla que ya usa el checkout.
  const sincronizar = async () => {
    const actual = leerCarrito();
    if (actual.length === 0) { setCart([]); setStockPorProducto({}); setListo(true); return; }

    const ids = actual.map((l) => l.productoId);
    const { data, error } = await supabase.from('productos_tienda').select('id, stock, precio_venta').eq('activo', true).eq('mostrar_en_mercadito', true).in('id', ids);
    // Si falla el internet no se sabe qué hay: el carrito se queda como está
    // (antes se vaciaba completo).
    if (error) { setCart(actual); setListo(true); return; }
    const productosPorId = Object.fromEntries((data || []).map((p) => [p.id, p]));

    const { cart: ajustado, removidos } = sincronizarStock(actual, productosPorId);
    const antes = Object.fromEntries(actual.map((l) => [l.productoId, l]));
    const otroPrecio = ajustado.filter((l) => l.precioUnitario !== antes[l.productoId].precioUnitario);
    if (removidos.length > 0 || otroPrecio.length > 0 || ajustado.some((l) => l.cantidad !== antes[l.productoId].cantidad)) {
      guardarCarrito(ajustado);
      if (removidos.length > 0) {
        setAviso(`Actualizamos tu carrito: ${removidos.map((r) => r.nombre).join(', ')} ya no ${removidos.length === 1 ? 'tiene' : 'tienen'} stock y se quitó.`);
      } else if (otroPrecio.length > 0) {
        setAviso(`Cambió el precio de ${otroPrecio.map((l) => l.nombre).join(', ')}. Ya ves el precio de hoy.`);
      } else {
        setAviso('Ajustamos algunas cantidades a lo que hay disponible en stock.');
      }
    }
    setCart(ajustado);
    setStockPorProducto(Object.fromEntries((data || []).map((p) => [p.id, Number(p.stock) || 0])));
    setListo(true);
  };

  useEffect(() => {
    sincronizar();

    // Solo "storage" (otra pestaña) — el evento propio del carrito ya lo
    // disparamos nosotros mismos con guardarCarrito() en cada +/-, así que
    // escucharlo aquí solo provocaría una consulta de stock redundante por
    // cada clic.
    const onCambioOtraPestana = () => sincronizar();
    window.addEventListener('storage', onCambioOtraPestana);
    return () => window.removeEventListener('storage', onCambioOtraPestana);
  }, []);

  const actualizar = (next) => {
    setCart(next);
    guardarCarrito(next);
  };

  const { total } = calcularTotales(cart);

  if (!listo) return <div style={{ minHeight: '100vh', background: 'radial-gradient(60% 50% at 8% 4%, rgba(63,95,154,0.14), transparent 70%), radial-gradient(55% 45% at 96% 100%, rgba(193,85,58,0.16), transparent 70%), linear-gradient(175deg,#fdfaf5 0,#fbf8f3 40%,#f5ecdf 100%)' }} />;

  return (
    <TarjetaCliente maxWidth={760} plano>
      <div style={{ paddingBottom: cart.length ? 110 : 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 18px 44px rgba(120,80,50,0.14), inset 0 1px 0 #fff', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div onClick={() => volverSeguro(router, '/mercadito')} style={{ ...botonGris, fontSize: 20 }}>←</div>
            <div onClick={() => irAInicio(router, cliente)} style={botonNaranja} title="Inicio">
              <IconHouse size={18} fill="#fff" />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src="/assets/wordmark-v2.png" alt="Denog" width={44} height={40} style={{ width: 44, height: 'auto', filter: 'drop-shadow(0 4px 10px rgba(63,95,154,.28))' }} />
            <div style={{ fontFamily: 'var(--font-baloo2)', color: '#2a2118', fontWeight: 700, fontSize: 21 }}>Tu carrito</div>
          </div>
          <MenuUsuario cliente={cliente} onLogin={setCliente} />
        </div>

        {aviso && (
          <div style={{ background: 'rgba(250,204,21,0.15)', border: '1.5px solid rgba(202,138,4,0.3)', color: '#8a6d00', fontSize: 12, borderRadius: 10, padding: '10px 12px', marginBottom: 14, lineHeight: 1.5 }}>
            ⚠️ {aviso}
          </div>
        )}

        {cart.length === 0 ? (
          <div style={{ ...cristal, borderRadius: 26, textAlign: 'center', padding: '40px 20px' }}>
            <div style={{ fontSize: 46 }}>🛒</div>
            <div style={{ fontFamily: 'var(--font-baloo2)', color: '#2a2118', fontWeight: 700, fontSize: 20, marginTop: 6 }}>Tu carrito está vacío</div>
            <div style={{ color: 'rgba(42,33,24,0.55)', fontSize: 13, margin: '6px 0 18px' }}>Mira lo que tenemos listo para tu próxima entrega.</div>
            <button type="button" onClick={() => router.push('/mercadito')} style={{ ...cta, display: 'inline-block', width: 'auto', padding: '13px 28px' }}>Ir al Mercadito</button>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
              {cart.map((ci) => {
                const stockDisponible = stockPorProducto[ci.productoId] ?? Infinity;
                const enTope = ci.cantidad >= stockDisponible;
                return (
                  <div key={ci.productoId} style={{ display: 'flex', alignItems: 'center', gap: 12, ...cristal, borderRadius: 20, padding: 12 }}>
                    <div
                      style={{
                        flex: 'none', width: 72, height: 72, borderRadius: 14,
                        background: ci.imagenUrl ? `center / cover no-repeat url(${ci.imagenUrl})` : 'rgba(193,85,58,0.1)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
                      }}
                    >
                      {!ci.imagenUrl && '🛍️'}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: '#2a2118', fontSize: 13.5, fontWeight: 600, lineHeight: 1.3 }}>{separarTalla(ci.nombre).nombre || ci.nombre}</div>
                      {separarTalla(ci.nombre).talla && <div style={{ marginTop: 4 }}><TallaTag talla={separarTalla(ci.nombre).talla} /></div>}
                      <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 12, marginTop: 2 }}>
                        ${money(ci.precioUnitario)} c/u · Subtotal ${money(ci.precioUnitario * ci.cantidad)}
                      </div>
                      {enTope && (
                        <div style={{ color: '#a3432b', fontSize: 10.5, marginTop: 2 }}>Solo quedan {stockDisponible} en stock</div>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div onClick={() => actualizar(actualizarCantidad(cart, ci.productoId, ci.cantidad - 1, stockDisponible))} style={{ width: 36, height: 36, borderRadius: 11, fontSize: 18, fontWeight: 800, background: 'rgba(193,85,58,0.1)', color: '#a3432b', userSelect: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>−</div>
                        <CantidadBox n={ci.cantidad} />
                        <div
                          onClick={() => !enTope && actualizar(actualizarCantidad(cart, ci.productoId, ci.cantidad + 1, stockDisponible))}
                          style={{ width: 36, height: 36, borderRadius: 11, fontSize: 18, fontWeight: 800, userSelect: 'none', background: enTope ? 'rgba(0,0,0,0.03)' : 'rgba(193,85,58,0.1)', color: enTope ? 'rgba(42,33,24,0.25)' : '#a3432b', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: enTope ? 'not-allowed' : 'pointer' }}
                        >
                          +
                        </div>
                      </div>
                      <div onClick={() => { if (window.confirm('¿Quitar este producto del carrito?')) actualizar(quitarLinea(cart, ci.productoId)); }} style={{ color: '#c0392b', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: '4px 0' }}>🗑 Quitar</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ position: 'fixed', left: 12, right: 12, bottom: 14, zIndex: 40, maxWidth: 736, margin: '0 auto', ...cristal, borderRadius: 22, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 'none' }}>
                <div style={{ color: 'rgba(42,33,24,0.55)', fontSize: 11.5, fontWeight: 600 }}>Total · {cart.reduce((n, l) => n + l.cantidad, 0)} artículo(s)</div>
                <div style={{ color: '#2a2118', fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-baloo2)', lineHeight: 1.1 }}>${money(total)}</div>
              </div>
              <button type="button" onClick={() => router.push('/mercadito/checkout')} style={{ ...cta, flex: 1 }}>
                Continuar a pagar →
              </button>
            </div>
            <div style={{ color: 'rgba(42,33,24,0.4)', fontSize: 11, marginTop: 4, textAlign: 'center' }}>
              🔒 Tu carrito se guarda solo; si cierras la página seguirá aquí hasta que lo vacíes.
            </div>
          </>
        )}
      </div>
    </TarjetaCliente>
  );
}
