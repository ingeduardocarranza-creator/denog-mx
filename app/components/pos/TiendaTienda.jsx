'use client';

import CamposRutaDomicilio from '../domicilios/CamposRutaDomicilio'
import { useEffect, useMemo, useState } from 'react';
import {
  crearLineaCatalogo,
  crearLineaMonto,
  calcularLineaEfectiva,
  calcularTotalesCarrito,
} from '../../../lib/pos/tiendaUtils';
import Foto from './ProductoFoto';
import DescuentoForm from './DescuentoForm';

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
  const opcion = (q, icono, titulo, sub) => {
    const act = quien === q;
    return (
      <button key={q} type="button" onClick={() => elegir(q)}
        style={{ flex: 1, minWidth: 0, textAlign: 'center', cursor: 'pointer', borderRadius: 12, padding: '10px 6px',
          background: act ? 'var(--verde-suave)' : 'var(--w03)', border: `2px solid ${act ? 'var(--verde)' : 'var(--w08)'}` }}>
        <div style={{ fontSize: 22 }}>{icono}</div>
        <div style={{ fontWeight: 800, fontSize: 12, marginTop: 2 }}>{titulo}</div>
        <div style={{ fontSize: 10, opacity: .6, marginTop: 1 }}>{sub}</div>
      </button>
    );
  };
  return (
    <div style={{ background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 16, padding: 14 }}>
      <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 2 }}>🤝 ¿De quién es el cliente?</div>
      <div style={{ fontSize: 11, opacity: .6, marginBottom: 10 }}>Si fue venta con comisión, se aprueba después en Jarvis → Comisiones.</div>
      <div style={{ display: 'flex', gap: 8 }}>
        {opcion('normal', '🏬', 'De la tienda', 'Sin comisión')}
        {!esAdmin && opcion('mio', '🙋', 'Es mío', 'Comisión para mí')}
        {opcion('otro', '👥', 'De otro colaborador', 'Elijo a quién')}
      </div>
      {quien === 'otro' && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6 }}>¿De cuál colaborador?</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {otros.map((v) => {
              const act = vendedor?.id === v.id;
              return (
                <button key={v.id} type="button" onClick={() => setVendedor(v)}
                  style={{ padding: '8px 12px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 12,
                    background: act ? 'var(--verde-suave)' : 'var(--w03)', border: `2px solid ${act ? 'var(--verde)' : 'var(--w08)'}` }}>
                  {v.nombre.split(' ')[0]}
                </button>
              );
            })}
            {otros.length === 0 && <div style={{ fontSize: 12, opacity: .6 }}>No hay otros colaboradores.</div>}
          </div>
          {!vendedor && <div style={{ fontSize: 11, color: 'var(--marca)', marginTop: 6, fontWeight: 700 }}>⚠️ Elige al colaborador para poder cobrar.</div>}
        </div>
      )}
      {quien === 'mio' && <div style={{ fontSize: 11, marginTop: 8, color: 'var(--verde)', fontWeight: 700 }}>✓ La comisión será tuya.</div>}
      {quien === 'otro' && vendedor && <div style={{ fontSize: 11, marginTop: 8, color: 'var(--verde)', fontWeight: 700 }}>✓ La comisión será de {vendedor.nombre.split(' ')[0]}.</div>}
    </div>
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

  return (
    <div className="grid gap-5" style={{ gridTemplateColumns: '1fr 400px', alignItems: 'start' }}>
      {/* IZQUIERDA: entrada */}
      <div style={{ background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: 4, padding: 6, borderBottom: '1px solid var(--w08)' }}>
          <button
            type="button"
            onClick={() => setSubtab('monto')}
            style={{ flex: 1, background: subtab === 'monto' ? 'rgba(193,85,58,0.16)' : 'transparent', color: subtab === 'monto' ? 'var(--marca)' : 'var(--w55)', border: 'none', borderRadius: 11, padding: 13, fontSize: 15, fontWeight: subtab === 'monto' ? 800 : 700, cursor: 'pointer' }}
          >
            💵 Monto
          </button>
          <button
            type="button"
            onClick={() => setSubtab('productos')}
            style={{ flex: 1, background: subtab === 'productos' ? 'rgba(193,85,58,0.16)' : 'transparent', color: subtab === 'productos' ? 'var(--marca)' : 'var(--w55)', border: 'none', borderRadius: 11, padding: 13, fontSize: 15, fontWeight: subtab === 'productos' ? 800 : 700, cursor: 'pointer' }}
          >
            🔎 Productos
          </button>
        </div>

        {subtab === 'monto' ? (
          <div style={{ padding: '34px 28px 30px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 40, fontWeight: 400, color: 'var(--w55)' }}>$</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={montoFormateado}
                onChange={onMontoInput}
                style={{ width: 260, background: 'transparent', border: 'none', outline: 'none', color: 'var(--tinta)', fontSize: 64, fontWeight: 800, textAlign: 'left' }}
              />
            </div>
            {montoCentavos && (
              <button
                type="button"
                onClick={() => setMontoCentavos('')}
                style={{ marginTop: -12, background: 'transparent', border: 'none', color: 'var(--w40)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                ✕ Borrar monto
              </button>
            )}
            <input
              type="text"
              value={montoDesc}
              onChange={(e) => setMontoDesc(e.target.value)}
              placeholder="✏️ Agregar descripción (ej. Producto sin código)"
              style={{ width: '100%', maxWidth: 420, background: 'var(--w05)', border: '1px solid var(--w14)', borderRadius: 12, padding: '13px 16px', color: 'var(--tinta)', fontSize: 15, outline: 'none', textAlign: 'center' }}
            />
            <button
              type="button"
              onClick={agregarMonto}
              disabled={!montoValido}
              style={{ width: '100%', maxWidth: 420, border: 'none', borderRadius: 12, padding: 15, fontSize: 16, fontWeight: 800, cursor: montoValido ? 'pointer' : 'not-allowed', background: montoValido ? 'var(--marca)' : 'rgba(193,85,58,0.25)', color: montoValido ? 'var(--tinta)' : 'var(--w50)' }}
            >
              ＋ Agregar a la venta
            </button>
          </div>
        ) : (
          <div style={{ padding: '20px 22px 24px' }}>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, background: 'var(--w05)', border: '1px solid var(--marca)', borderRadius: 12, padding: '12px 16px' }}>
                <span style={{ fontSize: 16, opacity: 0.7 }}>🔍</span>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    const exacto = (productos || []).find((p) => p.codigo_barras === query.trim());
                    if (exacto) { agregarProducto(exacto); setQuery(''); return; }
                    if (productosFiltrados.length === 1) { agregarProducto(productosFiltrados[0]); setQuery(''); }
                  }}
                  placeholder="Buscar producto o escanear código de barras…"
                  style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--tinta)', fontSize: 15 }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {categorias.map((cat) => {
                const activo = cat === activeCat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCat(cat)}
                    style={{
                      background: activo ? 'rgba(193,85,58,0.18)' : 'var(--w05)',
                      color: activo ? 'var(--marca)' : 'var(--w70)',
                      border: `1px solid ${activo ? 'rgba(193,85,58,0.5)' : 'var(--w12)'}`,
                      borderRadius: 999,
                      padding: '8px 16px',
                      fontSize: 13,
                      fontWeight: activo ? 700 : 600,
                      cursor: 'pointer',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="scrollpane" style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 440, overflowY: 'auto', paddingRight: 4 }}>
              {productosFiltrados.length === 0 && (
                <div style={{ textAlign: 'center', padding: '30px 16px', color: 'var(--w40)', fontSize: 13 }}>Sin resultados.</div>
              )}
              {productosFiltrados.map((p) => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 14, background: 'var(--w04)', border: '1px solid var(--w08)', borderRadius: 12, padding: '10px 12px' }}>
                  <Foto imagenUrl={p.imagen_url} categoria={p.categoria} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.25 }}>{p.nombre}</div>
                    <div style={{ fontSize: 13, color: 'var(--w50)', marginTop: 2 }}>{p.categoria || 'Sin categoría'} · Stock {p.stock}</div>
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--ambar-t)', whiteSpace: 'nowrap' }}>$ {money(p.precio_venta)}</div>
                  <button
                    type="button"
                    onClick={() => agregarProducto(p)}
                    style={{ flex: 'none', width: 38, height: 38, borderRadius: 10, background: 'var(--marca)', color: '#ffffff', border: 'none', fontSize: 20, fontWeight: 700, cursor: 'pointer', lineHeight: 1 }}
                  >
                    ＋
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {vendedores && vendedores.length > 1 && !esVendedor && (
          <div style={{ margin: '0 22px 20px', background: 'var(--w03)', border: '1px solid var(--w07)', borderRadius: 12, padding: 12 }}>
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
      </div>

      {/* DERECHA: comisión + carrito */}
      <div style={{ position: 'sticky', top: 14, display: 'flex', flexDirection: 'column', gap: 12, alignSelf: 'start' }}>
      {esVendedor && (
        <BloqueComision esAdmin={esAdminPos} quien={quien} setQuien={setQuien} ventaPropia={ventaPropia} setVentaPropia={setVentaPropia}
          colaborador={colaborador} vendedor={vendedorTienda} setVendedor={setVendedorTienda} vendedores={vendedores} />
      )}
      <div style={{ background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 20px', borderBottom: '1px solid var(--w08)' }}>
          <div style={{ fontSize: 18, fontWeight: 800 }}>🛒 Carrito</div>
          <button type="button" onClick={() => setCart([])} style={{ background: 'transparent', border: 'none', color: 'var(--w45)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            🗑 Vaciar
          </button>
        </div>

        <div className="scrollpane" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '62vh', overflowY: 'auto' }}>
          {carritoVacio && (
            <div style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--w40)', fontSize: 14 }}>
              Carrito vacío.
              <br />
              Agrega un monto o un producto.
            </div>
          )}
          {lineas.map(({ linea, subtotal, baseSubtotal, tieneDescuento }) => (
            <div key={linea.id} style={{ background: 'var(--w04)', border: '1px solid var(--w08)', borderRadius: 12, padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Foto imagenUrl={linea.imagenUrl} categoria={linea.categoria} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{linea.nombre}</div>
                  <div style={{ fontSize: 12, color: 'var(--w50)', marginTop: 2 }}>
                    $ {money(linea.precioUnitario)} c/u{linea.descuentoValor > 0 ? ` · ${linea.descuentoTipo === 'amount' ? `−$${money(linea.descuentoValor)}` : `−${linea.descuentoValor}%`}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuId((m) => (m === linea.id ? null : linea.id))}
                  style={{ flex: 'none', width: 32, height: 32, borderRadius: 8, background: menuId === linea.id ? 'rgba(193,85,58,0.2)' : 'var(--w06)', color: menuId === linea.id ? 'var(--marca)' : 'var(--w70)', border: 'none', fontSize: 18, cursor: 'pointer', lineHeight: 1 }}
                >
                  ⋮
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button type="button" onClick={() => cambiarCantidad(linea.id, -1)} style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--w08)', color: 'var(--tinta)', border: 'none', fontSize: 16, cursor: 'pointer', lineHeight: 1 }}>−</button>
                  <span style={{ minWidth: 24, textAlign: 'center', fontSize: 14, fontWeight: 700 }}>{linea.cantidad}</span>
                  <button type="button" onClick={() => cambiarCantidad(linea.id, 1)} style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--w08)', color: 'var(--tinta)', border: 'none', fontSize: 16, cursor: 'pointer', lineHeight: 1 }}>＋</button>
                </div>
                <div style={{ textAlign: 'right' }}>
                  {tieneDescuento && <span style={{ fontSize: 12, color: 'var(--w40)', textDecoration: 'line-through', marginRight: 6 }}>$ {money(baseSubtotal)}</span>}
                  <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--ambar-t)' }}>$ {money(subtotal)}</span>
                </div>
              </div>
              {menuId === linea.id && (
                <div style={{ display: 'flex', gap: 8, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--w08)' }}>
                  <button type="button" onClick={() => abrirEditarPrecio(linea)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: 'rgba(193,85,58,0.14)', border: '1px solid rgba(193,85,58,0.4)', color: 'var(--marca)', fontSize: 12.5, fontWeight: 700, padding: '9px 6px', borderRadius: 9, cursor: 'pointer' }}>✏️ Precio</button>
                  <button type="button" onClick={() => abrirEditarDescuento(linea)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: 'rgba(52,211,153,0.14)', border: '1px solid rgba(52,211,153,0.4)', color: 'var(--verde)', fontSize: 12.5, fontWeight: 700, padding: '9px 6px', borderRadius: 9, cursor: 'pointer' }}>🏷 Descuento</button>
                  <button type="button" onClick={() => quitarLinea(linea.id)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: 'rgba(239,68,68,0.14)', border: '1px solid rgba(239,68,68,0.4)', color: 'var(--rojo-t)', fontSize: 12.5, fontWeight: 700, padding: '9px 6px', borderRadius: 9, cursor: 'pointer' }}>🗑 Quitar</button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div style={{ padding: '14px 20px 20px', borderTop: '1px solid var(--w08)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 14 }}>
            {clienteTienda ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 14, color: 'var(--w70)' }}>👤 {clienteTienda.nombre}</span>
                <button type="button" onClick={() => setClienteTienda(null)} style={{ background: 'transparent', border: 'none', color: 'var(--rojo-t)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Quitar</button>
              </div>
            ) : (
              <button type="button" onClick={() => setClientePickerOpen((o) => !o)} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'transparent', border: 'none', color: 'var(--marca)', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                👤 Agregar cliente
              </button>
            )}
            {clientePickerOpen && !clienteTienda && (
              <div style={{ background: 'var(--w04)', border: '1px solid var(--w10)', borderRadius: 10, padding: 8 }}>
                <input
                  type="text"
                  autoFocus
                  value={clienteQuery}
                  onChange={(e) => setClienteQuery(e.target.value)}
                  placeholder="Buscar por nombre o teléfono…"
                  style={{ width: '100%', background: 'transparent', border: 'none', outline: 'none', color: 'var(--tinta)', fontSize: 13, padding: '6px 4px' }}
                />
                {clientesFiltrados.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => { setClienteTienda(c); setClientePickerOpen(false); setClienteQuery(''); }}
                    style={{ padding: '8px 6px', fontSize: 13, color: 'var(--w70)', cursor: 'pointer', borderTop: '1px solid var(--w06)' }}
                  >
                    {c.nombre} <span style={{ color: 'var(--w40)', fontSize: 11 }}>{c.telefono}</span>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => { setVentaDiscountType(descuentoVenta?.tipo || 'percent'); setVentaDiscountDraft(descuentoVenta?.valor ? String(descuentoVenta.valor) : ''); setVentaDiscountOpen(true); }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'transparent', border: 'none', color: 'var(--marca)', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: 0 }}
            >
              🏷 Aplicar descuento{descuentoVenta?.valor > 0 ? ` (${descuentoVenta.tipo === 'amount' ? `−$${money(descuentoVenta.valor)}` : `−${descuentoVenta.valor}%`})` : ''}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <span style={{ fontSize: 15, color: 'var(--w60)', fontWeight: 600, whiteSpace: 'nowrap' }}>Total a cobrar</span>
            <span style={{ fontSize: 30, fontWeight: 900, color: 'var(--tinta)', whiteSpace: 'nowrap' }}>$ {money(total)}</span>
          </div>

          <button
            type="button"
            onClick={onCobrar}
            disabled={loading || carritoVacio || faltaColaborador}
            style={{ width: '100%', border: 'none', borderRadius: 12, padding: 16, fontSize: 17, fontWeight: 800, cursor: loading || carritoVacio ? 'not-allowed' : 'pointer', background: !loading && !carritoVacio ? 'var(--marca)' : 'rgba(193,85,58,0.25)', color: !loading && !carritoVacio ? 'var(--tinta)' : 'var(--w50)', boxShadow: !loading && !carritoVacio ? '0 6px 20px rgba(193,85,58,0.4)' : 'none' }}
          >
            {loading ? 'Procesando…' : `Cobrar $ ${money(total)}`}
          </button>
          {!carritoVacio && (
            <button
              type="button"
              onClick={() => setModalDom(true)}
              style={{ width: '100%', border: '1px solid rgba(251,191,36,0.4)', borderRadius: 12, padding: 13, fontSize: 14, fontWeight: 700, cursor: 'pointer', background: 'rgba(251,191,36,0.08)', color: 'var(--ambar-t)', marginTop: 8 }}
            >
              🚚 Agendar a domicilio
            </button>
          )}
        </div>
      </div>
      </div>

      {/* MODAL: Editar precio */}
      {editLinea && editMode === 'price' && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(8,12,24,0.7)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={(e) => { if (e.target === e.currentTarget) cerrarModalLinea(); }}>
          <div style={{ width: '100%', maxWidth: 460, background: 'var(--sup-2)', border: '1px solid var(--w12)', borderRadius: 18, padding: '26px 26px 24px', boxShadow: '0 24px 60px var(--w55)' }}>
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
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(8,12,24,0.7)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={(e) => { if (e.target === e.currentTarget) cerrarModalLinea(); }}>
          <div style={{ width: '100%', maxWidth: 480, background: 'var(--sup-2)', border: '1px solid var(--w12)', borderRadius: 18, padding: '26px 26px 24px', boxShadow: '0 24px 60px var(--w55)' }}>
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
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(8,12,24,0.7)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={(e) => { if (e.target === e.currentTarget) setVentaDiscountOpen(false); }}>
          <div style={{ width: '100%', maxWidth: 480, background: 'var(--sup-2)', border: '1px solid var(--w12)', borderRadius: 18, padding: '26px 26px 24px', boxShadow: '0 24px 60px var(--w55)' }}>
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
          style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(8,12,24,0.82)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ width: '100%', maxWidth: 500, background: 'var(--sup-2)', border: '1px solid rgba(251,191,36,0.25)', borderRadius: 20, padding: 24, maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 30px 70px var(--w70)' }}>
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

