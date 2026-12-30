'use client';

import CamposRutaDomicilio from '../domicilios/CamposRutaDomicilio'
import { useEffect, useMemo, useState } from 'react';
import {
  crearLineaCatalogo,
  crearLineaMonto,
  calcularLineaEfectiva,
  calcularTotalesCarrito,
} from '../../../lib/pos/tiendaUtils';
import Foto, { FotoGrande } from './ProductoFoto';
import DescuentoForm from './DescuentoForm';
import { ArrowLeft, Banknote, Minus, MoreVertical, Plus, Search, Tag, Truck, User } from 'lucide-react';

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });

// Bloque "¿Es venta con comisión?": 3 opciones simples. Quien recibe la comisión
// se guarda como vendedor de la venta (vendedorTienda).
function BloqueComision({ esAdmin, quien, setQuien, ventaPropia, setVentaPropia, colaborador, vendedor, setVendedor, vendedores }) {
  const otros = (vendedores || []).filter((v) => v.rol === 'vendedor' && v.id !== colaborador?.id);
  const elegir = (q) => {
    setQuien(q);
    if (q === 'normal') { setVentaPropia(false); setVendedor(colaborador); }
    if (q === 'mio') { setVentaPropia(true); setVendedor(colaborador); }
    if (q === 'otro') { setVentaPropia(true); setVendedor(null); }
  };
  const opcion = (activo, titulo, alTocar, clave) => (
    <button key={clave} type="button" aria-pressed={activo} onClick={alTocar}
      style={{ flex: '1 1 84px', minHeight: 48, borderRadius: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer',
        color: activo ? '#98391f' : 'var(--tinta)', background: activo ? '#fff' : 'transparent',
        boxShadow: activo ? '0 4px 12px rgba(120,80,50,0.18)' : 'none' }}>
      {titulo}
    </button>
  );
  const nombreCorto = vendedor?.nombre?.split(' ')[0];
  const nota = quien === 'mio' ? 'La comisión será tuya.'
    : quien === 'otro' && vendedor ? `La comisión será de ${nombreCorto}.`
    : quien === 'otro' ? '' : 'Venta de la tienda, sin comisión.';
  return (
    <section className="pv-vidrio" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ fontSize: 15, fontWeight: 800 }}>¿De quién es el cliente?</h2>
      <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 18, background: 'rgba(193,85,58,0.12)' }}>
        {opcion(quien === 'normal', 'Tienda', () => elegir('normal'), 'normal')}
        {!esAdmin && opcion(quien === 'mio', 'Mío', () => elegir('mio'), 'mio')}
        {opcion(quien === 'otro', 'De otro', () => elegir('otro'), 'otro')}
      </div>
      {quien === 'otro' && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', padding: 4, borderRadius: 18, background: 'rgba(193,85,58,0.07)' }}>
          {otros.map((v) => opcion(vendedor?.id === v.id, v.nombre.split(' ')[0], () => setVendedor(v), v.id))}
          {otros.length === 0 && <div className="pv-suave" style={{ fontSize: 13.5, padding: 8 }}>No hay otros colaboradores.</div>}
        </div>
      )}
      {quien === 'otro' && !vendedor && <div style={{ fontSize: 13.5, color: '#98391f', fontWeight: 700 }}>Elige al colaborador para poder cobrar.</div>}
      {nota && <div className="pv-suave" style={{ fontSize: 13 }}>{nota}{quien !== 'normal' && ' Se aprueba después en Chapo → Comisiones.'}</div>}
    </section>
  );
}

export default function TiendaTienda({
  productos,
  cart,
  setCart,
  descuentoVenta,
  setDescuentoVenta,
  vendedorTienda,
  setVendedorTienda,
  vendedores,
  // Comisión por venta propia (solo la usa la pantalla del colaborador).
  ventaPropia = false,
  setVentaPropia = null,
  colaborador,
  todosClientes,
  clienteTienda,
  setClienteTienda,
  onCobrar,
  loading,
}) {
  const [quienSel, setQuien] = useState('normal'); // normal | mio | otro
  const quien = ventaPropia ? quienSel : 'normal';
  const esVendedor = !!setVentaPropia && (colaborador?.rol === 'vendedor' || colaborador?.rol === 'admin');
  const esAdminPos = colaborador?.rol === 'admin';
  const faltaColaborador = esVendedor && quien === 'otro' && !vendedorTienda;
  const [subtab, setSubtab] = useState('productos');
  const [fotoGrande, setFotoGrande] = useState(null);
  // Captura el monto como si fuera una caja registradora: se escriben puros
  // dígitos y los 2 últimos siempre son los centavos, sin necesidad de
  // teclear el punto decimal (evita cobros confusos por un punto olvidado).
  const [montoCentavos, setMontoCentavos] = useState('');
  const montoNumero = parseInt(montoCentavos || '0', 10) / 100;
  const montoFormateado = montoNumero.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const onMontoInput = (e) => {
    const soloDigitos = e.target.value.replace(/\D/g, '');
    const comoEntero = parseInt(soloDigitos || '0', 10);
    if (comoEntero > 999999999) return; // tope ~$9,999,999.99
    setMontoCentavos(String(comoEntero));
  };
  const [montoDesc, setMontoDesc] = useState('');
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('Todos');

  const [menuId, setMenuId] = useState(null);
  const [editId, setEditId] = useState(null);
  const [editMode, setEditMode] = useState(null); // 'price' | 'discount'
  const [priceDraft, setPriceDraft] = useState('');
  const [discountType, setDiscountType] = useState('percent');
  const [discountDraft, setDiscountDraft] = useState('');

  const [ventaDiscountOpen, setVentaDiscountOpen] = useState(false);
  const [ventaDiscountType, setVentaDiscountType] = useState(descuentoVenta?.tipo || 'percent');
  const [ventaDiscountDraft, setVentaDiscountDraft] = useState(descuentoVenta?.valor ? String(descuentoVenta.valor) : '');

  const [clientePickerOpen, setClientePickerOpen] = useState(false);
  const [clienteQuery, setClienteQuery] = useState('');

  const domFormVacio = { nombre: '', telefono: '', direccion: '', colonia: '', referencias: '', entre_calles: '', instrucciones_acceso: '', exige_hora: false, hora_exacta: '', lat: '', lng: '', lat_ok: '', codigo_postal: '', fecha_preferida: '', horario: '', costo_envio: '', forma_pago: 'contra_entrega', pago_anticipado: '', metodo_pago_ant: 'Transferencia', notas: '' }
  const [modalDom, setModalDom] = useState(false)
  const [domForm, setDomForm] = useState(domFormVacio)
  const [agendando, setAgendando] = useState(false)
  const [distDom, setDistDom] = useState(null)

  // Envío sugerido: distancia tienda → dirección ($50 hasta 5 km, $70 después).
  useEffect(() => {
    if (!modalDom || !domForm.direccion || !domForm.colonia) return
    const t = setTimeout(async () => {
      try {
        const d = await fetch('/api/domicilios/distancia', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ direccion: domForm.direccion, colonia: domForm.colonia }),
        }).then(r => r.json())
        setDistDom(d?.ok ? d : null)
        if (d?.ok && d.costoEnvio) setDomForm(p => ({ ...p, costo_envio: String(d.costoEnvio) }))
      } catch { setDistDom(null) }
    }, 900)
    return () => clearTimeout(t)
  }, [modalDom, domForm.direccion, domForm.colonia])

  const horariosDom = (fecha) => {
    if (!fecha) return []
    const dia = new Date(fecha + 'T12:00:00').getDay()
    if (dia === 0) return []
    if (dia === 6) return ['10:00am - 1:00pm', '2:00pm - 5:00pm']
    return ['10:00am - 1:30pm', '3:00pm - 7:00pm']
  }

  const agendarDomicilio = async () => {
    if (!domForm.nombre || !domForm.telefono || !domForm.direccion || !domForm.colonia || !domForm.fecha_preferida || !domForm.horario || !domForm.costo_envio) {
      alert('Completa todos los campos obligatorios'); return
    }
    if (domForm.lat_ok !== `${domForm.direccion}|${domForm.colonia}` || domForm.lat === '' || domForm.lng === '') {
      alert('Confirma el punto exacto en el mapa (mueve el mapa hasta la casa y toca Confirmar este punto)'); return
    }
    setAgendando(true)
    const { lineas } = calcularTotalesCarrito(cart, { tipo: null, valor: 0 })
    const itemsTienda = lineas.map(({ linea }) => ({
      productoId: linea.productoId || null,
      nombre: linea.nombre,
      precio: linea.precioUnitario,
      cantidad: linea.cantidad,
      stockDisponible: linea.stockDisponible ?? null,
      origen: linea.origen,
    }))
    const subtotal = lineas.reduce((s, { subtotal: st }) => s + st, 0)
    const costoEnvio = parseFloat(domForm.costo_envio) || 0
    const total = subtotal + costoEnvio
    const pagoAnt = domForm.forma_pago === 'anticipado' ? (parseFloat(domForm.pago_anticipado) || 0) : 0

    const res = await fetch('/api/domicilios/crear', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        es_externo: true,
        nombre_externo: domForm.nombre,
        telefono_externo: domForm.telefono,
        direccion: domForm.direccion,
        colonia: domForm.colonia,
        referencias: domForm.referencias,
        entre_calles: domForm.entre_calles,
        instrucciones_acceso: domForm.instrucciones_acceso,
        hora_exacta: domForm.exige_hora ? (domForm.hora_exacta || null) : null,
        lat: domForm.lat_ok === `${domForm.direccion}|${domForm.colonia}` && domForm.lat !== '' ? Number(domForm.lat) : null,
        lng: domForm.lat_ok === `${domForm.direccion}|${domForm.colonia}` && domForm.lng !== '' ? Number(domForm.lng) : null,
        fecha_preferida: domForm.fecha_preferida,
        horario: domForm.horario,
        notas: domForm.notas,
        costo_envio: costoEnvio,
        subtotal, total,
        items_tienda: itemsTienda,
        forma_pago_ext: domForm.forma_pago,
        pago_anticipado_ext: pagoAnt,
        metodo_pago_ext: domForm.forma_pago === 'anticipado' ? domForm.metodo_pago_ant : null,
        venta_propia: !!setVentaPropia && ventaPropia === true,
        comision_para: (!!setVentaPropia && ventaPropia === true) ? (vendedorTienda?.id ?? null) : null,
      })
    }).then(r => r.json())

    setAgendando(false)
    if (res.ok) {
      setCart([])
      if (setVentaPropia) { setVentaPropia(false); setVendedorTienda(colaborador) }
      setModalDom(false)
      setDomForm(domFormVacio)
      alert('✅ Domicilio agendado. El stock fue descontado automáticamente.')
    } else {
      alert('Error: ' + res.mensaje)
    }
  }

  const categorias = useMemo(() => {
    const unicas = [...new Set((productos || []).map((p) => p.categoria).filter(Boolean))];
    return ['Todos', ...unicas];
  }, [productos]);

  const productosFiltrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (productos || []).filter((p) => {
      const enCategoria = activeCat === 'Todos' || p.categoria === activeCat;
      const coincide = q === '' || p.nombre?.toLowerCase().includes(q) || p.codigo_barras?.includes(query.trim());
      return enCategoria && coincide;
    });
  }, [productos, activeCat, query]);

  const clientesFiltrados = useMemo(() => {
    const q = clienteQuery.trim().toLowerCase();
    if (q === '') return [];
    return (todosClientes || []).filter((c) => c.nombre?.toLowerCase().includes(q) || c.telefono?.includes(clienteQuery.trim())).slice(0, 8);
  }, [todosClientes, clienteQuery]);

  const { lineas, subtotalBruto, total } = useMemo(() => calcularTotalesCarrito(cart, descuentoVenta), [cart, descuentoVenta]);

  const editLinea = cart.find((l) => l.id === editId) || null;

  const agregarProducto = (producto) => {
    setCart((prev) => {
      const existe = prev.find((l) => l.origen === 'catalogo' && l.productoId === producto.id);
      if (existe) {
        const tope = existe.stockDisponible;
        if (tope != null && existe.cantidad + 1 > tope) return prev;
        return prev.map((l) => (l === existe ? { ...l, cantidad: l.cantidad + 1 } : l));
      }
      return [...prev, crearLineaCatalogo(producto)];
    });
  };

  const agregarMonto = () => {
    if (!(montoNumero > 0)) return;
    setCart((prev) => [...prev, crearLineaMonto(montoDesc, montoNumero)]);
    setMontoCentavos('');
    setMontoDesc('');
  };

  const cambiarCantidad = (id, delta) => {
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.id !== id) return l;
          const nueva = l.cantidad + delta;
          if (delta > 0 && l.stockDisponible != null && nueva > l.stockDisponible) return l;
          return { ...l, cantidad: nueva };
        })
        .filter((l) => l.cantidad > 0)
    );
  };

  const quitarLinea = (id) => {
    setCart((prev) => prev.filter((l) => l.id !== id));
    setMenuId((m) => (m === id ? null : m));
    setEditId((e) => (e === id ? null : e));
  };

  const abrirEditarPrecio = (linea) => {
    setMenuId(null);
    setEditId(linea.id);
    setEditMode('price');
    setPriceDraft(String(linea.precioUnitario));
  };

  const abrirEditarDescuento = (linea) => {
    setMenuId(null);
    setEditId(linea.id);
    setEditMode('discount');
    setDiscountType(linea.descuentoTipo || 'percent');
    setDiscountDraft(linea.descuentoValor ? String(linea.descuentoValor) : '');
  };

  const cerrarModalLinea = () => {
    setEditId(null);
    setEditMode(null);
  };

  const guardarPrecio = () => {
    const v = parseFloat(priceDraft);
    if (!(v >= 0)) return cerrarModalLinea();
    setCart((prev) => prev.map((l) => (l.id === editId ? { ...l, precioUnitario: v } : l)));
    cerrarModalLinea();
  };

  const guardarDescuento = () => {
    let v = parseFloat(discountDraft);
    if (isNaN(v) || v < 0) v = 0;
    if (discountType === 'percent') v = Math.min(100, v);
    setCart((prev) => prev.map((l) => (l.id === editId ? { ...l, descuentoTipo: v > 0 ? discountType : null, descuentoValor: v } : l)));
    cerrarModalLinea();
  };

  const guardarDescuentoVenta = () => {
    let v = parseFloat(ventaDiscountDraft);
    if (isNaN(v) || v < 0) v = 0;
    if (ventaDiscountType === 'percent') v = Math.min(100, v);
    setDescuentoVenta(v > 0 ? { tipo: ventaDiscountType, valor: v } : { tipo: null, valor: 0 });
    setVentaDiscountOpen(false);
  };

  const montoValido = montoNumero > 0;
  const carritoVacio = cart.length === 0;
  const piezas = cart.reduce((a, l) => a + l.cantidad, 0);

  return (
    <div className="pv-dos">
      {/* IZQUIERDA: entrada */}
      <section className="pv-vidrio" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {subtab === 'monto' ? (
          <>
            <div><button type="button" className="pv-claro" onClick={() => setSubtab('productos')}><ArrowLeft size={18} aria-hidden /> Volver a productos</button></div>
            <div style={{ padding: '14px 8px 18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%' }}>
                <span className="pv-suave" style={{ fontSize: 40 }}>$</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  aria-label="Monto"
                  autoFocus
                  value={montoFormateado}
                  onChange={onMontoInput}
                  style={{ width: 280, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--tinta)', fontSize: 64, fontWeight: 800, letterSpacing: -2 }}
                />
              </label>
              {montoCentavos && (
                <button type="button" className="pv-claro" onClick={() => setMontoCentavos('')}>Borrar monto</button>
              )}
              <label className="pv-campo" style={{ width: '100%', maxWidth: 440 }}>
                <input type="text" aria-label="Descripción" value={montoDesc} onChange={(e) => setMontoDesc(e.target.value)} placeholder="Descripción (ej. Producto sin código)" />
              </label>
              <button type="button" className="pv-btn pv-cobrar" style={{ maxWidth: 440 }} onClick={agregarMonto} disabled={!montoValido}>Agregar a la venta</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <label className="pv-campo" style={{ flex: '1 1 260px' }}>
                <Search size={20} aria-hidden />
                <input
                  type="text"
                  aria-label="Buscar producto"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    const exacto = (productos || []).find((p) => p.codigo_barras === query.trim());
                    if (exacto) { agregarProducto(exacto); setQuery(''); return; }
                    if (productosFiltrados.length === 1) { agregarProducto(productosFiltrados[0]); setQuery(''); }
                  }}
                  placeholder="Buscar producto o escanear código de barras…"
                />
              </label>
              <button type="button" className="pv-claro" style={{ minHeight: 50 }} onClick={() => setSubtab('monto')}><Banknote size={19} aria-hidden /> Cobrar por monto</button>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {categorias.map((cat) => (
                <button key={cat} type="button" className="pv-claro" aria-pressed={cat === activeCat} onClick={() => setActiveCat(cat)}
                  style={cat === activeCat ? { background: 'rgba(193,85,58,0.16)', boxShadow: 'none' } : { color: 'var(--tinta)', boxShadow: 'none' }}>
                  {cat}
                </button>
              ))}
            </div>

            <div className="scrollpane pv-productos" style={{ maxHeight: 'max(440px, calc(100vh - 330px))', overflowY: 'auto', padding: 2 }}>
              {productosFiltrados.length === 0 && (
                <div className="pv-suave" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '30px 16px', fontSize: 15 }}>Sin resultados.</div>
              )}
              {productosFiltrados.map((p) => (
                <div key={p.id} className="pv-item" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Foto imagenUrl={p.imagen_url} categoria={p.categoria} nombre={p.nombre} size={72} onAmpliar={setFotoGrande} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.25 }}>{p.nombre}</div>
                    <div className="pv-suave" style={{ fontSize: 13, margin: '2px 0' }}>{p.categoria || 'Sin categoría'} · quedan {p.stock}</div>
                    <div className="tabular-nums" style={{ fontSize: 17, fontWeight: 800 }}>${money(p.precio_venta)}</div>
                  </div>
                  <button type="button" className="pv-btn pv-mas" aria-label={`Agregar ${p.nombre}`} onClick={() => agregarProducto(p)}><Plus size={22} aria-hidden /></button>
                </div>
              ))}
            </div>
          </>
        )}

        {vendedores && vendedores.length > 1 && !esVendedor && (
          <div style={{ background: 'rgba(255,255,255,0.5)', border: '1px solid var(--w07)', borderRadius: 12, padding: 12 }}>
            <div style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>👤 ¿Quién realizó esta venta?</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {vendedores.map((v) => {
                const activo = vendedorTienda?.id === v.id;
                const iniciales = v.nombre.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVendedorTienda(v)}
                    style={{ flex: 1, minWidth: 80, background: activo ? 'rgba(193,85,58,0.2)' : 'var(--w03)', border: `1px solid ${activo ? 'rgba(193,85,58,0.4)' : 'var(--w08)'}`, borderRadius: 10, padding: '8px 6px', cursor: 'pointer' }}
                  >
                    <div style={{ width: 28, height: 28, borderRadius: '50%', background: activo ? 'rgba(193,85,58,0.3)' : 'var(--w08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: activo ? 'var(--marca)' : 'var(--w50)', fontWeight: 700, margin: '0 auto 5px' }}>
                      {iniciales}
                    </div>
                    <div style={{ color: activo ? 'var(--marca)' : 'var(--w50)', fontSize: 11, fontWeight: activo ? 600 : 400 }}>{v.nombre.split(' ')[0]}</div>
                    {v.id === colaborador?.id && <div style={{ color: activo ? 'rgba(193,85,58,0.5)' : 'var(--w20)', fontSize: 9 }}>En sesión</div>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* DERECHA: carrito + comisión */}
      <div className="pv-col pv-lado">
      <section className="pv-vidrio pv-caja">
        <img className="pv-asoma" src="/assets/chapo/chapo-parado.webp" alt="" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>
            Carrito{!carritoVacio && ` · ${piezas} ${piezas === 1 ? 'pieza' : 'piezas'}`}
          </h2>
          {!carritoVacio && <button type="button" className="pv-suave" onClick={() => setCart([])} style={{ minHeight: 40, padding: '0 8px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Vaciar</button>}
        </div>

        {carritoVacio ? (
          <div className="pv-suave" style={{ padding: '18px 0', fontSize: 15 }}>Está vacío. Agrega un producto o un monto.</div>
        ) : (
          <div className="scrollpane" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '38vh', overflowY: 'auto', padding: 2 }}>
            {lineas.map(({ linea, subtotal, baseSubtotal, tieneDescuento }) => (
              <div key={linea.id} className="pv-item">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Foto imagenUrl={linea.imagenUrl} categoria={linea.categoria} nombre={linea.nombre} onAmpliar={setFotoGrande} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{linea.nombre}</div>
                    <div className="pv-suave" style={{ fontSize: 13, marginTop: 2 }}>
                      ${money(linea.precioUnitario)} c/u{linea.descuentoValor > 0 ? ` · ${linea.descuentoTipo === 'amount' ? `−$${money(linea.descuentoValor)}` : `−${linea.descuentoValor}%`}` : ''}
                    </div>
                  </div>
                  <button type="button" className="pv-claro pv-cant" aria-label={`Opciones de ${linea.nombre}`} aria-expanded={menuId === linea.id} onClick={() => setMenuId((m) => (m === linea.id ? null : linea.id))}><MoreVertical size={18} aria-hidden /></button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button type="button" className="pv-claro pv-cant" aria-label="Quitar una" onClick={() => cambiarCantidad(linea.id, -1)}><Minus size={17} aria-hidden /></button>
                    <span className="tabular-nums" style={{ minWidth: 26, textAlign: 'center', fontSize: 16, fontWeight: 800 }}>{linea.cantidad}</span>
                    <button type="button" className="pv-claro pv-cant" aria-label="Agregar una" onClick={() => cambiarCantidad(linea.id, 1)}><Plus size={17} aria-hidden /></button>
                  </div>
                  <div className="tabular-nums">
                    {tieneDescuento && <span className="pv-suave" style={{ fontSize: 13, textDecoration: 'line-through', marginRight: 6 }}>${money(baseSubtotal)}</span>}
                    <span style={{ fontSize: 17, fontWeight: 800 }}>${money(subtotal)}</span>
                  </div>
                </div>
                {menuId === linea.id && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    <button type="button" className="pv-claro" style={{ flex: 1, padding: '0 10px' }} onClick={() => abrirEditarPrecio(linea)}>Precio</button>
                    <button type="button" className="pv-claro" style={{ flex: 1, padding: '0 10px' }} onClick={() => abrirEditarDescuento(linea)}>Descuento</button>
                    <button type="button" className="pv-claro" style={{ flex: 1, padding: '0 10px', color: 'var(--rojo-t)' }} onClick={() => quitarLinea(linea.id)}>Quitar</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div style={{ borderTop: '1px solid var(--w10)', paddingTop: 12 }}>
          <div className="pv-suave" style={{ fontSize: 14.5, fontWeight: 700 }}>Total a cobrar</div>
          <div className="pv-total">${money(total)}</div>
        </div>

        <button type="button" className="pv-btn pv-cobrar" onClick={onCobrar} disabled={loading || carritoVacio || faltaColaborador}>
          {loading ? 'Procesando…' : faltaColaborador ? 'Falta elegir al colaborador' : `Cobrar $${money(total)}`}
        </button>

        {clienteTienda && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 15, fontWeight: 700 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><User size={18} aria-hidden /> {clienteTienda.nombre}</span>
            <button type="button" onClick={() => setClienteTienda(null)} style={{ minHeight: 40, padding: '0 8px', color: 'var(--rojo-t)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Quitar</button>
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {!clienteTienda && (
            <button type="button" className="pv-claro" style={{ flex: 1 }} aria-expanded={clientePickerOpen} onClick={() => setClientePickerOpen((o) => !o)}><User size={17} aria-hidden /> Cliente</button>
          )}
          <button
            type="button"
            className="pv-claro"
            style={{ flex: 1 }}
            onClick={() => { setVentaDiscountType(descuentoVenta?.tipo || 'percent'); setVentaDiscountDraft(descuentoVenta?.valor ? String(descuentoVenta.valor) : ''); setVentaDiscountOpen(true); }}
          >
            <Tag size={17} aria-hidden /> Descuento{descuentoVenta?.valor > 0 ? ` ${descuentoVenta.tipo === 'amount' ? `−$${money(descuentoVenta.valor)}` : `−${descuentoVenta.valor}%`}` : ''}
          </button>
        </div>
        {clientePickerOpen && !clienteTienda && (
          <div className="pv-item">
            <label className="pv-campo">
              <Search size={18} aria-hidden />
              <input type="text" aria-label="Buscar cliente" autoFocus value={clienteQuery} onChange={(e) => setClienteQuery(e.target.value)} placeholder="Nombre o teléfono…" />
            </label>
            {clientesFiltrados.map((c) => (
              <button
                key={c.id}
                type="button"
                className="pv-linea"
                onClick={() => { setClienteTienda(c); setClientePickerOpen(false); setClienteQuery(''); }}
                style={{ width: '100%', padding: '11px 8px', fontSize: 14.5, fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
              >
                {c.nombre} <span className="pv-suave" style={{ fontSize: 13 }}>{c.telefono}</span>
              </button>
            ))}
          </div>
        )}
        {!carritoVacio && (
          <button type="button" className="pv-claro" onClick={() => setModalDom(true)}><Truck size={18} aria-hidden /> Agendar a domicilio</button>
        )}
      </section>
      {esVendedor && (
        <BloqueComision esAdmin={esAdminPos} quien={quien} setQuien={setQuien} ventaPropia={ventaPropia} setVentaPropia={setVentaPropia}
          colaborador={colaborador} vendedor={vendedorTienda} setVendedor={setVendedorTienda} vendedores={vendedores} />
      )}
      </div>

      {fotoGrande && <FotoGrande foto={fotoGrande} onCerrar={() => setFotoGrande(null)} />}

      {/* MODAL: Editar precio */}
      {editLinea && editMode === 'price' && (
        <div className="pv-velo" style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(8,12,24,0.7)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={(e) => { if (e.target === e.currentTarget) cerrarModalLinea(); }}>
          <div className="pv-ventana" style={{ width: '100%', maxWidth: 460, background: 'var(--sup-2)', border: '1px solid var(--w12)', borderRadius: 18, padding: '26px 26px 24px', boxShadow: '0 24px 60px var(--w55)' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>Nuevo precio para el producto</div>
                <div style={{ fontSize: 14, color: 'var(--w50)', marginTop: 4 }}>Solo aplica a esta venta.</div>
              </div>
              <button type="button" onClick={cerrarModalLinea} style={{ flex: 'none', width: 34, height: 34, borderRadius: 10, background: 'var(--w06)', border: 'none', color: 'var(--w60)', fontSize: 18, cursor: 'pointer', lineHeight: 1 }}>✕</button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '20px 0' }}>
              <Foto imagenUrl={editLinea.imagenUrl} categoria={editLinea.categoria} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{editLinea.nombre}</div>
                <div style={{ fontSize: 14, color: 'var(--w55)', marginTop: 2 }}>$ {money(editLinea.precioUnitario)} /u.</div>
              </div>
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--w60)', marginBottom: 8 }}>Precio personalizado</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--w05)', border: '1px solid var(--marca)', borderRadius: 12, padding: '14px 16px' }}>
              <span style={{ fontSize: 20, color: 'var(--w60)', fontWeight: 700 }}>$</span>
              <input type="number" autoFocus value={priceDraft} onChange={(e) => setPriceDraft(e.target.value)} placeholder="0.00" style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--tinta)', fontSize: 20, fontWeight: 800 }} />
              <span style={{ fontSize: 14, color: 'var(--w45)', whiteSpace: 'nowrap' }}>Por unidad (u.)</span>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
              <button type="button" onClick={guardarPrecio} style={{ flex: 1, background: 'var(--marca)', color: '#ffffff', border: 'none', borderRadius: 12, padding: 14, fontSize: 15, fontWeight: 800, cursor: 'pointer' }}>Confirmar</button>
              <button type="button" onClick={cerrarModalLinea} style={{ flex: 1, background: 'var(--w06)', color: 'var(--w70)', border: '1px solid var(--w14)', borderRadius: 12, padding: 14, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Descuento por línea */}
      {editLinea && editMode === 'discount' && (
        <div className="pv-velo" style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(8,12,24,0.7)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={(e) => { if (e.target === e.currentTarget) cerrarModalLinea(); }}>
          <div className="pv-ventana" style={{ width: '100%', maxWidth: 480, background: 'var(--sup-2)', border: '1px solid var(--w12)', borderRadius: 18, padding: '26px 26px 24px', boxShadow: '0 24px 60px var(--w55)' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ fontSize: 22, fontWeight: 800 }}>Descuento sobre el producto</div>
              <button type="button" onClick={cerrarModalLinea} style={{ flex: 'none', width: 34, height: 34, borderRadius: 10, background: 'var(--w06)', border: 'none', color: 'var(--w60)', fontSize: 18, cursor: 'pointer', lineHeight: 1 }}>✕</button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '20px 0' }}>
              <Foto imagenUrl={editLinea.imagenUrl} categoria={editLinea.categoria} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{editLinea.nombre}</div>
                <div style={{ fontSize: 14, color: 'var(--w55)', marginTop: 2 }}>$ {money(editLinea.precioUnitario)} /u.</div>
              </div>
            </div>
            <DescuentoForm
              tipo={discountType}
              setTipo={setDiscountType}
              draft={discountDraft}
              setDraft={setDiscountDraft}
              confirmarLabel="Confirmar"
              onConfirmar={guardarDescuento}
              onCancelar={cerrarModalLinea}
            />
          </div>
        </div>
      )}

      {/* MODAL: Descuento a nivel venta */}
      {ventaDiscountOpen && (
        <div className="pv-velo" style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(8,12,24,0.7)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={(e) => { if (e.target === e.currentTarget) setVentaDiscountOpen(false); }}>
          <div className="pv-ventana" style={{ width: '100%', maxWidth: 480, background: 'var(--sup-2)', border: '1px solid var(--w12)', borderRadius: 18, padding: '26px 26px 24px', boxShadow: '0 24px 60px var(--w55)' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>Descuento sobre la venta</div>
                <div style={{ fontSize: 14, color: 'var(--w50)', marginTop: 4 }}>Se reparte entre todos los productos del carrito.</div>
              </div>
              <button type="button" onClick={() => setVentaDiscountOpen(false)} style={{ flex: 'none', width: 34, height: 34, borderRadius: 10, background: 'var(--w06)', border: 'none', color: 'var(--w60)', fontSize: 18, cursor: 'pointer', lineHeight: 1 }}>✕</button>
            </div>
            <div style={{ marginTop: 20 }}>
              <DescuentoForm
                tipo={ventaDiscountType}
                setTipo={setVentaDiscountType}
                draft={ventaDiscountDraft}
                setDraft={setVentaDiscountDraft}
                confirmarLabel="Confirmar"
                onConfirmar={guardarDescuentoVenta}
                onCancelar={() => setVentaDiscountOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
      {/* MODAL: Agendar domicilio externo */}
      {modalDom && (
        <div onClick={e => { if (e.target === e.currentTarget) setModalDom(false) }}
          className="pv-velo" style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(8,12,24,0.82)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="pv-ventana" style={{ width: '100%', maxWidth: 500, background: 'var(--sup-2)', border: '1px solid rgba(251,191,36,0.25)', borderRadius: 20, padding: 24, maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 30px 70px var(--w70)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>🚚 Agendar a domicilio</div>
                <div style={{ fontSize: 13, color: 'var(--w45)', marginTop: 3 }}>{cart.length} artículo(s) · ${money(calcularTotalesCarrito(cart, { tipo: null, valor: 0 }).total)}</div>
              </div>
              <button onClick={() => setModalDom(false)} style={{ background: 'var(--w06)', border: 'none', borderRadius: 10, width: 34, height: 34, color: 'var(--w60)', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>

            {/* Datos del cliente externo */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              {[
                { label: 'Nombre *', key: 'nombre', placeholder: 'Nombre completo' },
                { label: 'Teléfono *', key: 'telefono', placeholder: '662 000 0000' },
              ].map(f => (
                <div key={f.key}>
                  <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--w40)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>{f.label}</label>
                  <input type="text" value={domForm[f.key]} onChange={e => setDomForm(p => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    style={{ width: '100%', background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 10, padding: '9px 12px', color: 'var(--tinta)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }} />
                </div>
              ))}
            </div>

            {/* Dirección y fecha/horario: mismos campos que en el admin */}
            <CamposRutaDomicilio form={domForm} onChange={(p) => setDomForm(f => ({ ...f, ...p }))} ocultarContacto ocultarNotas />

            {/* Costo de envío */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--w40)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Costo de envío *{distDom && domForm.direccion && domForm.colonia ? <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 600, color: distDom.dentroCobertura ? 'var(--verde)' : 'var(--rojo-t)', marginLeft: 8 }}>{distDom.dentroCobertura ? `${distDom.distanciaKm} km desde la tienda` : `${distDom.distanciaKm} km: fuera de cobertura`}</span> : null}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {[50, 70, 100].map(n => (
                  <button key={n} type="button" onClick={() => setDomForm(p => ({ ...p, costo_envio: String(n) }))}
                    style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: `2px solid ${domForm.costo_envio === String(n) ? 'rgba(251,191,36,0.7)' : 'var(--w10)'}`, background: domForm.costo_envio === String(n) ? 'rgba(251,191,36,0.12)' : 'var(--w03)', color: domForm.costo_envio === String(n) ? 'var(--ambar-t)' : 'var(--w50)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                    ${n}
                  </button>
                ))}
                <input type="number" value={domForm.costo_envio} onChange={e => setDomForm(p => ({ ...p, costo_envio: e.target.value }))}
                  placeholder="Otro"
                  style={{ width: 70, background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 10, padding: '9px 10px', color: 'var(--tinta)', fontSize: 13, outline: 'none', textAlign: 'center' }} />
              </div>
            </div>

            {/* Forma de pago */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--w40)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>Forma de pago</label>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                {[['contra_entrega', '📦 Contra entrega'], ['anticipado', '✅ Anticipado']].map(([val, lbl]) => (
                  <button key={val} type="button" onClick={() => setDomForm(p => ({ ...p, forma_pago: val }))}
                    style={{ flex: 1, padding: '11px 8px', borderRadius: 10, border: `2px solid ${domForm.forma_pago === val ? 'rgba(52,211,153,0.6)' : 'var(--w10)'}`, background: domForm.forma_pago === val ? 'rgba(52,211,153,0.1)' : 'var(--w03)', color: domForm.forma_pago === val ? 'var(--verde)' : 'var(--w50)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                    {lbl}
                  </button>
                ))}
              </div>
              {domForm.forma_pago === 'anticipado' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--w40)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Monto pagado</label>
                    <input type="number" value={domForm.pago_anticipado} onChange={e => setDomForm(p => ({ ...p, pago_anticipado: e.target.value }))}
                      placeholder="0.00"
                      style={{ width: '100%', background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 10, padding: '9px 12px', color: 'var(--tinta)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--w40)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Método</label>
                    <select value={domForm.metodo_pago_ant} onChange={e => setDomForm(p => ({ ...p, metodo_pago_ant: e.target.value }))}
                      style={{ width: '100%', background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 10, padding: '9px 12px', color: 'var(--tinta)', fontSize: 13, outline: 'none' }}>
                      {['Transferencia', 'Efectivo', 'Terminal'].map(m => <option key={m} value={m} style={{ background: 'var(--sup-2)' }}>{m}</option>)}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Notas */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--w40)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>Notas (opcional)</label>
              <input type="text" value={domForm.notas} onChange={e => setDomForm(p => ({ ...p, notas: e.target.value }))}
                placeholder="Instrucciones especiales..."
                style={{ width: '100%', background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 10, padding: '9px 12px', color: 'var(--tinta)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }} />
            </div>

            {/* Resumen */}
            <div style={{ background: 'var(--w03)', border: '1px solid var(--w07)', borderRadius: 12, padding: '12px 14px', marginBottom: 16, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: 'var(--w50)' }}>Artículos</span>
                <span>${money(calcularTotalesCarrito(cart, { tipo: null, valor: 0 }).total)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: 'var(--w50)' }}>Envío</span>
                <span>${money(parseFloat(domForm.costo_envio) || 0)}</span>
              </div>
              {domForm.forma_pago === 'anticipado' && parseFloat(domForm.pago_anticipado) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'var(--verde)' }}>Ya pagó</span>
                  <span style={{ color: 'var(--verde)' }}>−${money(parseFloat(domForm.pago_anticipado) || 0)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 15, borderTop: '1px solid var(--w08)', paddingTop: 8, marginTop: 4 }}>
                <span>Por cobrar al entregar</span>
                <span style={{ color: 'var(--ambar-t)' }}>${money(
                  calcularTotalesCarrito(cart, { tipo: null, valor: 0 }).total +
                  (parseFloat(domForm.costo_envio) || 0) -
                  (domForm.forma_pago === 'anticipado' ? (parseFloat(domForm.pago_anticipado) || 0) : 0)
                )}</span>
              </div>
            </div>

            {esVendedor && (
              <div style={{ marginBottom: 14 }}>
                <BloqueComision esAdmin={esAdminPos} quien={quien} setQuien={setQuien} ventaPropia={ventaPropia} setVentaPropia={setVentaPropia}
                  colaborador={colaborador} vendedor={vendedorTienda} setVendedor={setVendedorTienda} vendedores={vendedores} />
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setModalDom(false)}
                style={{ flex: 1, background: 'transparent', border: '1px solid var(--w15)', borderRadius: 12, padding: 13, color: 'var(--w50)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                Cancelar
              </button>
              <button onClick={agendarDomicilio} disabled={agendando}
                style={{ flex: 2, background: agendando ? 'rgba(251,191,36,0.3)' : '#fbbf24', border: 'none', borderRadius: 12, padding: 13, color: 'var(--tinta)', fontSize: 14, fontWeight: 800, cursor: agendando ? 'wait' : 'pointer' }}>
                {agendando ? 'Agendando...' : '🚚 Confirmar domicilio'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

