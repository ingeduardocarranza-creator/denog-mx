'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import TarjetaCliente from '../../components/cliente/TarjetaCliente';
import { IconHouse } from '../../components/mercadito/HeaderIcons';
import MenuUsuario from '../../components/mercadito/MenuUsuario';
import { leerCarrito, vaciarCarrito, calcularTotales } from '../../../lib/mercadito/carritoUtils';
import { irAInicio, volverSeguro } from '../../../lib/mercadito/navegacion';

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NUMERO_DENOG = '526625486432';

const cristal = { background: 'rgba(255,255,255,0.62)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.95)', boxShadow: '0 18px 44px rgba(120,80,50,0.13), inset 0 1px 0 #fff' };
const botonCaja = { flex: 'none', width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };
const botonGris = { ...botonCaja, background: 'rgba(255,255,255,0.8)', border: '1px solid #fff', boxShadow: '0 4px 12px rgba(120,80,50,0.1)', color: '#2a2118' };
const botonNaranja = { ...botonCaja, background: '#c1553a', boxShadow: '0 6px 14px rgba(193,85,58,0.3)' };
const cta = { display: 'block', width: '100%', textAlign: 'center', textDecoration: 'none', background: 'linear-gradient(135deg,#c1553a,#a3432b)', color: '#fff', fontWeight: 800, fontSize: 15.5, border: 'none', borderRadius: 16, padding: 15, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 14px 30px rgba(193,85,58,0.33)' };
const inputStyle = { width: '100%', background: 'rgba(255,255,255,0.85)', border: '1px solid #fff', borderRadius: 14, padding: '13px 15px', color: '#2a2118', fontSize: 14, marginBottom: 10, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box', boxShadow: 'inset 0 1px 3px rgba(120,80,50,0.1), 0 2px 8px rgba(120,80,50,0.05)' };
const botonTerracota = cta;
const botonVerde = { ...cta, background: 'linear-gradient(135deg,#25D366,#1da851)', boxShadow: '0 14px 30px rgba(37,211,102,0.3)' };
const tarjeta = { ...cristal, borderRadius: 24, padding: 18, marginBottom: 16 };
const titulo = { fontFamily: 'var(--font-baloo2)', color: '#2a2118', fontWeight: 700, fontSize: 18, marginBottom: 10 };

export default function CheckoutMercadito() {
  const router = useRouter();
  const [cart, setCart] = useState([]);
  const [listo, setListo] = useState(false);
  const [cliente, setCliente] = useState(null);

  const [dispositivo, setDispositivo] = useState('movil');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState('');
  const [waAbierto, setWaAbierto] = useState(false);

  const [loginUsuario, setLoginUsuario] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginCargando, setLoginCargando] = useState(false);

  useEffect(() => {
    const cartActual = leerCarrito();
    setCart(cartActual);
    if (cartActual.length === 0) router.replace('/mercadito/carrito');

    const datos = localStorage.getItem('cliente');
    if (datos) { try { setCliente(JSON.parse(datos)); } catch {} }

    setDispositivo(window.matchMedia('(max-width: 640px)').matches ? 'movil' : 'desktop');
    setListo(true);
  }, []);

  const { total } = calcularTotales(cart);

  const resumenTexto = () => {
    const lineas = cart.map((ci) => `• ${ci.cantidad}x ${ci.nombre} — $${money(ci.precioUnitario)}`).join('\n');
    return `🛍️ *Pedido Mercadito Denog*\n\nCliente: ${nombre || '(sin nombre)'}\n\n${lineas}\n\nTotal: $${money(total)} MXN`;
  };

  const enviarInvitadoDesktop = async () => {
    if (!nombre.trim() || !telefono.trim()) { setError('Escribe tu nombre y tu número de WhatsApp.'); return; }
    setEnviando(true);
    setError('');
    try {
      const res = await fetch('/api/mercadito/pedidos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((ci) => ({ producto_id: ci.productoId, cantidad: ci.cantidad })),
          invitado: { nombre: nombre.trim(), telefono: telefono.trim() },
        }),
      });
      const datos = await res.json();
      if (!datos.ok) throw new Error(datos.mensaje || 'No se pudo enviar tu pedido.');
      vaciarCarrito();
      setEnviado(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const agregarAProximaEntrega = async () => {
    setEnviando(true);
    setError('');
    try {
      const res = await fetch('/api/mercadito/pedidos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((ci) => ({ producto_id: ci.productoId, cantidad: ci.cantidad })),
          cliente_id: cliente.id,
        }),
      });
      const datos = await res.json();
      if (!datos.ok) throw new Error(datos.mensaje || 'No se pudo enviar tu pedido.');
      vaciarCarrito();
      setEnviado(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const iniciarSesion = async (e) => {
    e.preventDefault();
    setLoginCargando(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: loginUsuario, password: loginPassword }),
      });
      const datos = await res.json();
      if (!datos.ok) throw new Error(datos.mensaje || 'No se pudo iniciar sesión.');
      const c = { id: datos.id, nombre: datos.nombre, rol: datos.rol };
      localStorage.setItem('cliente', JSON.stringify(c));
      setCliente(c);
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginCargando(false);
    }
  };

  if (!listo) return <div style={{ minHeight: '100vh', background: 'radial-gradient(60% 50% at 8% 4%, rgba(63,95,154,0.14), transparent 70%), radial-gradient(55% 45% at 96% 100%, rgba(193,85,58,0.16), transparent 70%), linear-gradient(175deg,#fdfaf5 0,#fbf8f3 40%,#f5ecdf 100%)' }} />;

  const clienteLogueado = !!cliente;
  const waLink = `https://wa.me/${NUMERO_DENOG}?text=${encodeURIComponent(resumenTexto())}`;
  const pantallaExito = enviado;

  return (
    <TarjetaCliente maxWidth={760} plano>
      <div style={{ paddingBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 18px 44px rgba(120,80,50,0.14), inset 0 1px 0 #fff', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div onClick={() => volverSeguro(router, '/mercadito/carrito')} style={{ ...botonGris, fontSize: 20 }}>←</div>
            <div onClick={() => irAInicio(router, cliente)} style={botonNaranja} title="Inicio">
              <IconHouse size={18} fill="#fff" />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src="/assets/wordmark-v2.png" alt="Denog" width={44} height={40} style={{ width: 44, height: 'auto', filter: 'drop-shadow(0 4px 10px rgba(63,95,154,.28))' }} />
            <div style={{ fontFamily: 'var(--font-baloo2)', color: '#2a2118', fontWeight: 700, fontSize: 21 }}>Pagar</div>
          </div>
          <MenuUsuario cliente={cliente} onLogin={setCliente} />
        </div>

        {pantallaExito ? (
          <div style={{ ...tarjeta, textAlign: 'center', padding: '36px 20px' }}>
            <div style={{ fontSize: 54 }}>🎉</div>
            <div style={{ ...titulo, fontSize: 24, marginBottom: 6 }}>¡Pedido recibido!</div>
            <div style={{ color: 'rgba(42,33,24,0.65)', fontSize: 14, lineHeight: 1.6, marginBottom: 22 }}>
              {clienteLogueado
                ? 'Se agregó a tu próxima entrega. Lo verás en tu Estado de Cuenta.'
                : 'Denog recibió tu pedido y te contactará por WhatsApp para confirmar.'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {clienteLogueado && <button type="button" onClick={() => router.push('/cliente/detalle')} style={cta}>Ver mi cuenta</button>}
              <button type="button" onClick={() => router.push('/mercadito')} style={{ ...cta, background: 'rgba(255,255,255,0.9)', color: '#a3432b', boxShadow: '0 6px 16px rgba(120,80,50,0.12)', border: '1px solid #fff' }}>Seguir comprando</button>
            </div>
          </div>
        ) : (
          <>
            <div style={tarjeta}>
              <div style={titulo}>🛍️ Tu pedido</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {cart.map((ci) => (
                  <div key={ci.productoId} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ flex: 'none', width: 48, height: 48, borderRadius: 12, background: ci.imagenUrl ? `center / cover no-repeat url(${ci.imagenUrl})` : 'rgba(193,85,58,0.1)', boxShadow: '0 4px 10px rgba(120,80,50,0.12)' }} />
                    <div style={{ flex: 1, minWidth: 0, color: '#2a2118', fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{ci.cantidad}× {ci.nombre}</div>
                    <div style={{ flex: 'none', color: '#2a2118', fontSize: 13.5, fontWeight: 700 }}>${money(ci.precioUnitario * ci.cantidad)}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(120,80,50,0.15)', marginTop: 14, paddingTop: 12 }}>
                <span style={{ color: 'rgba(42,33,24,0.65)', fontSize: 13, fontWeight: 600 }}>Total</span>
                <span style={{ color: '#c1553a', fontSize: 24, fontWeight: 800, fontFamily: 'var(--font-baloo2)' }}>${money(total)}</span>
              </div>
              <div style={{ color: 'rgba(42,33,24,0.5)', fontSize: 11.5, marginTop: 6 }}>🚚 Se entrega en tu próxima entrega o es de entrega inmediata. El envío o domicilio se coordina con Denog.</div>
              <div onClick={() => router.push('/mercadito/carrito')} style={{ color: '#a3432b', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', marginTop: 8 }}>← Editar carrito</div>
            </div>

            {error && <div style={{ background: 'rgba(192,57,43,0.1)', color: '#c0392b', fontSize: 12.5, borderRadius: 12, padding: '10px 12px', marginBottom: 12 }}>{error}</div>}

            {cliente ? (
              <div style={tarjeta}>
                <div style={titulo}>👋 Hola, {cliente.nombre}</div>
                <div style={{ color: 'rgba(42,33,24,0.6)', fontSize: 13, marginBottom: 14 }}>Tu pedido se suma a tu próxima entrega y lo ves en tu Estado de Cuenta.</div>
                <button type="button" disabled={enviando} onClick={agregarAProximaEntrega} style={{ ...cta, opacity: enviando ? 0.7 : 1 }}>
                  {enviando ? 'Enviando…' : '📦 Agregar a mi próxima entrega'}
                </button>
              </div>
            ) : (
              <>
                <div style={tarjeta}>
                  <div style={titulo}>📝 Tus datos</div>
                  <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre" style={inputStyle} />
                  {dispositivo === 'movil' ? (
                    <>
                      {nombre.trim() ? (
                        <a href={waLink} target="_blank" rel="noreferrer" onClick={() => setWaAbierto(true)} style={botonVerde}>💬 Enviar pedido por WhatsApp</a>
                      ) : (
                        <div style={{ ...botonVerde, opacity: 0.45, cursor: 'not-allowed' }}>💬 Enviar pedido por WhatsApp</div>
                      )}
                      {waAbierto && (
                        <button type="button" onClick={() => { vaciarCarrito(); setEnviado(true); }} style={{ ...cta, marginTop: 10, background: 'rgba(255,255,255,0.9)', color: '#a3432b', border: '1px solid #fff', boxShadow: '0 6px 16px rgba(120,80,50,0.12)' }}>
                          ✅ Ya envié mi pedido
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <input type="text" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Tu número de WhatsApp" style={inputStyle} />
                      <button type="button" disabled={enviando} onClick={enviarInvitadoDesktop} style={{ ...botonVerde, opacity: enviando ? 0.7 : 1 }}>
                        {enviando ? 'Enviando…' : '📨 Enviar pedido'}
                      </button>
                    </>
                  )}
                </div>

                <div style={tarjeta}>
                  <div style={titulo}>🔑 ¿Ya tienes cuenta?</div>
                  <div style={{ color: 'rgba(42,33,24,0.6)', fontSize: 12.5, marginBottom: 12 }}>
                    Inicia sesión para agregarlo directo a tu próxima entrega.
                  </div>
                  <form onSubmit={iniciarSesion}>
                    <input type="text" value={loginUsuario} onChange={(e) => setLoginUsuario(e.target.value)} placeholder="Usuario" style={inputStyle} />
                    <input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Contraseña" style={inputStyle} />
                    {loginError && <div style={{ color: '#c0392b', fontSize: 12, marginBottom: 8 }}>{loginError}</div>}
                    <button type="submit" disabled={loginCargando} style={{ ...cta, opacity: loginCargando ? 0.7 : 1 }}>
                      {loginCargando ? 'Entrando…' : 'Iniciar sesión →'}
                    </button>
                  </form>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </TarjetaCliente>
  );
}
