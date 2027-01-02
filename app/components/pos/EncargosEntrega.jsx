'use client';

import { useMemo, useState } from 'react';
import FotoPedido from '../FotoPedido';
import { BOLSAS, Bolsa, TarjetaBolsa, TarjetaFragil, TarjetaPiezas, VentanaFragil } from './TarjetasPedido';
import { crearLineaCatalogo, crearLineaMonto, calcularTotalesCarrito } from '../../../lib/pos/tiendaUtils';
import Foto, { FotoGrande } from './ProductoFoto';
import DescuentoForm from './DescuentoForm';
import { AlertTriangle, Banknote, Check, Lock, Minus, MoreVertical, Plus, QrCode, Search, ShoppingBag, Store } from 'lucide-react';
import { calcularCuentaEntrega, indicePrimerBloqueCobrable } from '../../../lib/pos/cuentaEntrega';
import { leerPase } from '../../../lib/pos/lectorCliente';
import { dejaViejo } from '../../../lib/recogidas/regla';
import { CabezaCobro, Ventana } from './VentanaCobro';

const money = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const formatearFechaCorta = (fecha) => {
  if (!fecha) return '';
  const d = new Date(fecha);
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
};

const iniciales = (nombre) =>
  (nombre || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();

const Renglon = ({ a, b, color }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 15, fontWeight: 600, color }}>
    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a}</span>
    <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>{b}</span>
  </div>
);

// Encabezado de cada entrega: la fecha es el dato con el que se busca la bolsa,
// así que va como hoja de calendario. `estado`: 'lista' | 'atrasada' | 'camino'.
// Sin `monto` (Por recoger) no enseña dinero.
export function CabezaEntrega({ entrega, estado, orden, piezas, llevan, fragiles, tipos, monto }) {
  const d = new Date(`${entrega.fecha_entrega}T12:00:00`);
  const parte = (o) => d.toLocaleDateString('es-MX', o).replace('.', '');
  const anio = d.getFullYear() !== new Date().getFullYear() ? ` de ${d.getFullYear()}` : '';
  return (
    <header className="pv-entrega" data-estado={estado}>
      <div className="pv-dia" aria-hidden>
        {entrega.fecha_entrega ? <>
          <span>{parte({ month: 'short' })}</span>
          <strong className="tabular-nums">{d.getDate()}</strong>
          <span>{parte({ weekday: 'short' })}</span>
        </> : <ShoppingBag size={30} />}
      </div>
      <div style={{ flex: '1 1 210px', minWidth: 0 }}>
        {orden && <div className="pv-suave" style={{ fontSize: 13, fontWeight: 700 }}>{orden}</div>}
        <h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.4, lineHeight: 1.2 }}>{entrega.fecha_entrega ? `Entrega del ${d.getDate()} de ${parte({ month: 'long' })}${anio}` : 'Entrega sin fecha'}</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          <span className="pv-pildora pv-estado">{estado === 'camino' ? <><Lock size={14} aria-hidden /> Aún no llega</> : estado === 'atrasada' ? 'Atrasada, ya está en tienda' : 'En tienda'}</span>
          <span className="pv-pildora pv-dato">{llevan < piezas ? `Lleva ${llevan} de ${piezas}` : piezas} {piezas === 1 ? 'pieza' : 'piezas'}</span>
          {tipos.map((t) => <span key={t} className="pv-pildora pv-dato"><Bolsa tipo={t} alto={18} /> {BOLSAS[t].label}</span>)}
          {fragiles > 0 && <span className="pv-pildora pv-alerta"><AlertTriangle size={14} aria-hidden /> {fragiles} {fragiles === 1 ? 'frágil' : 'frágiles'}</span>}
        </div>
      </div>
      {monto != null && <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
        <div className="pv-suave" style={{ fontSize: 13, fontWeight: 600 }}>{estado === 'camino' ? 'Todavía no se cobra' : 'Esta entrega'}</div>
        <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.6 }}>${money(monto)}</div>
      </div>}
    </header>
  );
}

export default function EncargosEntrega({
  clienteSeleccionado,
  conCodigo,
  onCambiarCliente,
  busquedaCliente,
  setBusquedaCliente,
  clientesFiltrados,
  onSeleccionarCliente,
  bloquesEntregas,
  productosSeleccionados,
  setProductosSeleccionados,
  listaAnticipos,
  productos,
  cart,
  setCart,
  sumaEncargosTotalNeto,
  pedidosMercadito = [],
  mercaditoSeleccionado = {},
  setMercaditoSeleccionado,
  sumaMercaditoSeleccionado = 0,
  onCobrar,
  loading,
  conPermiso = false,      // leyó el permiso de otra persona, no el código del cliente
  avisoPreparado = null,
  noEncontradas = [],
  setNoEncontradas,
}) {
  const [query, setQuery] = useState('');
  // Lo normal es que el cliente muestre su QR. Buscar por nombre es la salida
  // para quien no lo trae, y se cierra sola al elegir cliente.
  const [porNombre, setPorNombre] = useState(false);
  if (clienteSeleccionado && porNombre) setPorNombre(false);
  const cambiarModo = (v) => { setPorNombre(v); setBusquedaCliente(''); };
  const [fotoModal, setFotoModal] = useState(null);

  const [menuId, setMenuId] = useState(null);
  const [editId, setEditId] = useState(null);
  const [editMode, setEditMode] = useState(null); // 'price' | 'discount'
  const [priceDraft, setPriceDraft] = useState('');
  const [discountType, setDiscountType] = useState('percent');
  const [discountDraft, setDiscountDraft] = useState('');

  // Primero sale lo más antiguo: no se lleva lo nuevo dejando una entrega
  // anterior (lib/recogidas/regla.js; el servidor revisa lo mismo al cobrar).
  const [deja, setDeja] = useState(null);
  const enTienda = bloquesEntregas.filter((b) => !b.bloqueada).map((b) => ({ fecha: b.entrega.fecha_entrega || '', pedidos: b.pedidos.map((p) => p.id) }));
  const alternar = (p, bloque) => {
    const quedaria = { ...productosSeleccionados, [p.id]: !productosSeleccionados[p.id] };
    const faltan = dejaViejo(enTienda, new Set(Object.keys(quedaria).filter((id) => quedaria[id])), new Set(noEncontradas));
    if (!faltan.length) { setProductosSeleccionados(quedaria); return; }
    setDeja({ quedaria, faltan, fecha: bloque.entrega.fecha_entrega || '', quita: !quedaria[p.id] });
  };
  const nombresDeja = deja ? bloquesEntregas.flatMap((b) => b.pedidos).filter((p) => deja.faltan.includes(p.id)).map((p) => p.descripcion) : [];

  // El resumen de arriba (piezas, empaque, frágiles) es para lo que el
  // colaborador va a entregar HOY. Una entrega que todavía no llega no cuenta.
  const bloquesCobrables = bloquesEntregas.filter((b) => !b.bloqueada);
  const hayBloqueadas = bloquesEntregas.length > bloquesCobrables.length;

  // Lo frágil que se lleva ahora, de encargos y de Mercadito.
  const fragiles = [
    ...bloquesCobrables.flatMap((b) => b.pedidos)
      .filter((p) => p.apartado_fragil && productosSeleccionados[p.id])
      .map((p) => ({ id: p.id, nombre: p.descripcion, url: p.imagen_url_firmada, cantidad: Number(p.cantidad) || 1 })),
    ...pedidosMercadito.filter((pm) => mercaditoSeleccionado[pm.id]).flatMap((pm) => (pm.items || [])
      .map((it, i) => ({ id: `${pm.id}-${i}`, nombre: it.nombre, url: it.imagen_url, cantidad: Number(it.cantidad) || 1, fragil: it.apartado_fragil }))
      .filter((it) => it.fragil)),
  ];
  const totalPiezasFragil = fragiles.reduce((s, a) => s + a.cantidad, 0);
  // Cliente al que se le está revisando lo frágil: si el lector cambia de
  // cliente con la ventana abierta, se cierra sola.
  const [revisando, setRevisando] = useState(null);

  const bolsas = Object.keys(BOLSAS).filter((t) => bloquesCobrables.some((b) => b.pedidos.some((p) => p.tipo_empaque === t)));

  const totalPiezas = bloquesCobrables.reduce(
    (sum, b) =>
      sum +
      b.pedidos
        .filter((p) => productosSeleccionados[p.id])
        .reduce((s, p) => s + (Number(p.cantidad) || 1), 0),
    0
  );

  const productosFiltrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q === '') return [];
    return (productos || [])
      .filter((p) => p.nombre?.toLowerCase().includes(q) || p.codigo_barras?.includes(query.trim()))
      .slice(0, 8);
  }, [productos, query]);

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
    setQuery('');
  };

  // Venta por monto libre dentro de Encargos. La pestaña Tienda ya lo tenía;
  // aquí faltaba, y el cliente que recoge su pedido muchas veces se lleva algo
  // que no está dado de alta en el catálogo. Sin esto había que cobrarlo por
  // fuera y ese peso no quedaba apuntado en ningún lado.
  const [montoLibre, setMontoLibre] = useState('');
  const [descLibre, setDescLibre] = useState('');
  const [porMonto, setPorMonto] = useState(false);
  const agregarMontoLibre = () => {
    const valor = Number(montoLibre);
    if (!valor || valor <= 0) return;
    setCart((prev) => [...prev, crearLineaMonto(descLibre, valor)]);
    setMontoLibre('');
    setDescLibre('');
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

  const { lineas: lineasTienda, total: montoTiendaExtra } = useMemo(
    () => calcularTotalesCarrito(cart, { tipo: null, valor: 0 }),
    [cart]
  );
  const storeCount = cart.reduce((a, l) => a + l.cantidad, 0);
  const total = sumaEncargosTotalNeto + sumaMercaditoSeleccionado + montoTiendaExtra;
  // No hay nada que entregar: cero cobrable, cero mercadito, cero tienda, y lo
  // único que tiene el cliente es una entrega que todavía no llega.
  const sinNadaQueCobrar =
    hayBloqueadas &&
    bloquesCobrables.length === 0 &&
    total === 0 &&
    pedidosMercadito.length === 0 &&
    lineasTienda.length === 0;
  const editLinea = cart.find((l) => l.id === editId) || null;

  // La cuenta de cada entrega completa (lo ya entregado y lo ya pagado), no
  // solo lo que se lleva ahora: ver lib/pos/cuentaEntrega.js. Antes se restaba
  // la lista de anticipos entera, y una entrega que ya se había cobrado en una
  // primera vuelta descontaba su anticipo dos veces (saldo $0 con mercancía
  // por cobrar).
  const cuentas = bloquesEntregas.map((bloque, idx) => {
    const ahora = bloque.pedidos.reduce((acc, p) => acc + (productosSeleccionados[p.id] ? Number(p.precio_venta) || 0 : 0), 0);
    const generales = (!bloque.bloqueada && idx === indicePrimerBloqueCobrable(bloquesEntregas))
      ? listaAnticipos.filter((ant) => !ant.entrega_id).reduce((acc, a) => acc + Number(a.monto), 0)
      : 0;
    return { ahora, ...calcularCuentaEntrega({ entrega: bloque.entrega, subtotalArticulos: ahora, generales }) };
  });
  const fechaCorta = (fecha) => fecha
    ? new Date(fecha + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })
    : '';

  return (
    <div className="pv-dos">
      {/* IZQUIERDA */}
      <div className="pv-col">
        {/* Cliente. z-index: la lista de resultados debe quedar encima de las
            tarjetas de abajo, que por ser de vidrio crean su propia capa. */}
        <section
          className="pv-vidrio"
          style={{ position: 'relative', zIndex: 6, padding: '18px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}
        >
          {!clienteSeleccionado && !porNombre ? (
            <div className="pv-qr">
              <span className="pv-qr-icono"><QrCode size={92} strokeWidth={1.5} aria-hidden /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1.15 }}>Escanea el código QR del cliente</h2>
                <p className="pv-suave" style={{ fontSize: 14.5, lineHeight: 1.45, margin: '6px 0 14px' }}>Pide que lo muestre: viene en su estado de cuenta. Así la entrega es a la persona correcta.</p>
                <label className="pv-campo" style={{ minHeight: 58 }}>
                  <QrCode size={22} aria-hidden />
                  <input
                    key="codigo"
                    type="text"
                    aria-label="Código del cliente"
                    placeholder="Código D-XXXXX"
                    value={busquedaCliente}
                    onChange={(e) => setBusquedaCliente(e.target.value)}
                    autoComplete="off"
                    autoFocus
                    style={{ fontSize: 16, fontWeight: 600 }}
                  />
                </label>
                {busquedaCliente.replace(/[^a-z0-9]/gi, '').length > (/^p/i.test(busquedaCliente.trim()) ? 10 : 5) && !leerPase(busquedaCliente) && (
                  <div role="alert" style={{ fontSize: 14, fontWeight: 700, color: '#a3241b', padding: '10px 4px 0' }}>Ese código no es de ningún cliente. Vuelve a escanearlo.</div>
                )}
                <button type="button" className="pv-qr-nombre" onClick={() => cambiarModo(true)}>El cliente no trae su código</button>
              </div>
            </div>
          ) : !clienteSeleccionado ? (
            <div style={{ position: 'relative', width: '100%' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                <div>
                  <h2 style={{ fontSize: 19, fontWeight: 800, letterSpacing: -0.3 }}>Buscar sin código</h2>
                  <div className="pv-suave" style={{ fontSize: 14 }}>Confirma su nombre completo y teléfono antes de entregar.</div>
                </div>
                <button type="button" className="pv-claro" onClick={() => cambiarModo(false)}><QrCode size={18} aria-hidden /> Escanear código</button>
              </div>
              <label className="pv-campo" style={{ minHeight: 58 }}>
                <Search size={22} aria-hidden />
                <input
                  key="nombre"
                  type="text"
                  aria-label="Buscar cliente"
                  placeholder="Nombre o teléfono"
                  value={busquedaCliente}
                  onChange={(e) => setBusquedaCliente(e.target.value)}
                  style={{ fontSize: 16, fontWeight: 500 }}
                  autoFocus
                />
              </label>
              {clientesFiltrados.length > 0 && (
                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 8, zIndex: 20, background: '#fffdfa', border: '1px solid var(--w10)', borderRadius: 18, overflow: 'auto', maxHeight: 360, boxShadow: '0 20px 44px rgba(120,80,50,0.22)' }}>
                  {clientesFiltrados.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSeleccionarCliente(c)}
                      className="pv-linea hover:bg-[#f9eee6]"
                      style={{ width: '100%', padding: '13px 18px', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: 12, textAlign: 'left', color: 'var(--tinta)' }}
                    >
                      <span>{c.nombre}</span>
                      <span className="pv-suave tabular-nums" style={{ fontSize: 13 }}>{c.telefono}</span>
                    </button>
                  ))}
                </div>
              )}
              {busquedaCliente.trim().length > 2 && clientesFiltrados.length === 0 && (
                <div className="pv-suave" style={{ fontSize: 14, padding: '10px 4px 0' }}>
                  No hay ningún cliente con “{busquedaCliente.trim()}”.
                </div>
              )}
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 52, height: 52, flex: 'none', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(193,85,58,0.12)', color: '#98391f', fontSize: 18, fontWeight: 800 }}>
                  {iniciales(clienteSeleccionado.nombre)}
                </div>
                <div>
                  <h2 style={{ fontSize: 21, fontWeight: 800, letterSpacing: -0.3, lineHeight: 1.2 }}>{clienteSeleccionado.nombre}</h2>
                  <div className="pv-suave tabular-nums" style={{ fontSize: 14, marginTop: 2 }}>{clienteSeleccionado.telefono}</div>
                  <span className={`pv-pildora ${conCodigo ? 'pv-verificado' : 'pv-sincodigo'}`}>
                    {conCodigo ? <Check size={15} strokeWidth={3} aria-hidden /> : <AlertTriangle size={14} aria-hidden />}
                    {conPermiso ? 'Permiso verificado: recoge otra persona' : conCodigo ? 'Código verificado' : 'Sin código: confirma quién recoge'}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <button type="button" className="pv-claro" onClick={onCambiarCliente}>Cambiar</button>
              </div>
            </>
          )}
        </section>

        {clienteSeleccionado && avisoPreparado}

        {/* Piezas, bolsa y frágil: lo que se revisa antes de entregar */}
        {(totalPiezas > 0 || bolsas.length > 0 || totalPiezasFragil > 0) && (
          <div className="pv-tarjetas">
            {totalPiezas > 0 && <TarjetaPiezas total={totalPiezas} titulo={`${totalPiezas === 1 ? 'pieza' : 'piezas'} ${pedidosMercadito.length > 0 ? 'de su encargo' : 'a entregar'}`} />}
            {bolsas.length > 0 && <TarjetaBolsa tipos={bolsas} />}
            {totalPiezasFragil > 0 && <TarjetaFragil articulos={fragiles} total={totalPiezasFragil} onAmpliar={setFotoModal} />}
          </div>
        )}

        {lineasTienda.length > 0 && (
          <section className="pv-vidrio" style={{ padding: '18px 20px' }}>
            <h2 style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 16, fontWeight: 800, marginBottom: 12 }}>
              Se lleva de la tienda<span className="tabular-nums">${money(montoTiendaExtra)}</span>
            </h2>
            <div className="pv-dens pv-lineas">
              {lineasTienda.map(({ linea, subtotal, baseSubtotal, tieneDescuento }) => (
                <div key={linea.id} className="pv-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Foto imagenUrl={linea.imagenUrl} categoria={linea.categoria} nombre={linea.nombre} size={48} onAmpliar={setFotoModal} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{linea.nombre}</div>
                      <div className="pv-suave" style={{ fontSize: 12.5 }}>
                        ${money(linea.precioUnitario)} c/u{linea.descuentoValor > 0 ? ` · ${linea.descuentoTipo === 'amount' ? `−$${money(linea.descuentoValor)}` : `−${linea.descuentoValor}%`}` : ''}
                      </div>
                    </div>
                    <button type="button" className="pv-claro pv-cant" aria-label={`Opciones de ${linea.nombre}`} aria-expanded={menuId === linea.id} onClick={() => setMenuId((m) => (m === linea.id ? null : linea.id))}><MoreVertical size={18} aria-hidden /></button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button type="button" className="pv-claro pv-cant" aria-label="Quitar una" onClick={() => cambiarCantidad(linea.id, -1)}><Minus size={17} aria-hidden /></button>
                      <span className="tabular-nums" style={{ minWidth: 24, textAlign: 'center', fontSize: 15, fontWeight: 800 }}>{linea.cantidad}</span>
                      <button type="button" className="pv-claro pv-cant" aria-label="Agregar una" onClick={() => cambiarCantidad(linea.id, 1)}><Plus size={17} aria-hidden /></button>
                    </div>
                    <div className="tabular-nums">
                      {tieneDescuento && <span className="pv-suave" style={{ fontSize: 12.5, textDecoration: 'line-through', marginRight: 6 }}>${money(baseSubtotal)}</span>}
                      <span style={{ fontSize: 16, fontWeight: 800 }}>${money(subtotal)}</span>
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
          </section>
        )}

        {/* Una tarjeta por entrega: quien trae varias se busca entrega por entrega. */}
        {bloquesEntregas.map((bloque, idx) => {
          // Una entrega que todavía no llega a tienda se muestra —para que
          // el colaborador sepa que el encargo existe— pero no se puede
          // tocar ni sumar. El servidor rechaza el cobro de todos modos;
          // esto evita que alguien llegue siquiera a intentarlo.
          const bloqueada = bloque.bloqueada;
          const cuenta = cuentas[idx];
          // Una entrega bloqueada no se cobra: solo se muestran, de
          // referencia, los anticipos que ya recibió.
          const anticiposDeEsteBloque = bloqueada
            ? listaAnticipos.filter((ant) => ant.entrega_id === bloque.entrega.id)
            : [];
          const contar = (lista) => lista.reduce((n, p) => n + (Number(p.cantidad) || 1), 0);

          return (
            <section key={bloque.entrega.id} className="pv-vidrio" style={{ overflow: 'hidden' }}>
              <CabezaEntrega
                entrega={bloque.entrega}
                estado={bloqueada ? 'camino' : bloque.atrasada ? 'atrasada' : 'lista'}
                orden={bloquesEntregas.length > 1 ? `Entrega ${idx + 1} de ${bloquesEntregas.length}` : null}
                piezas={contar(bloque.pedidos)}
                llevan={contar(bloqueada ? bloque.pedidos : bloque.pedidos.filter((p) => productosSeleccionados[p.id]))}
                fragiles={contar(bloque.pedidos.filter((p) => p.apartado_fragil))}
                tipos={Object.keys(BOLSAS).filter((t) => bloque.pedidos.some((p) => p.tipo_empaque === t))}
                monto={bloqueada ? bloque.pedidos.reduce((acc, p) => acc + (Number(p.precio_venta) || 0), 0) : cuenta.neto}
              />

              {bloqueada && (
                <div style={{ padding: '12px 20px', fontSize: 14, color: 'var(--ambar-t)', lineHeight: 1.5 }}>
                  Esta entrega está <strong>en proceso</strong>: la mercancía todavía no llega.
                  No se puede cobrar hasta que se marque como <strong>En tienda</strong> en Encargos → Entregas.
                </div>
              )}

              <div style={bloqueada ? { opacity: 0.78, pointerEvents: 'none' } : undefined}>
                {bloque.pedidos.map((p) => {
                  const checked = !bloqueada && !!productosSeleccionados[p.id];
                  // En un bloque bloqueado la tarjeta entera ya va atenuada;
                  // si además tachamos cada renglón por "no palomeado", el
                  // texto se vuelve ilegible y el colaborador no puede
                  // decirle al cliente qué trae en camino.
                  const legible = bloqueada || checked;
                  const cant = Number(p.cantidad) || 1;
                  return (
                    <div key={p.id} className="pv-linea" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 20px' }}>
                      <button
                        type="button"
                        className="pv-casilla"
                        aria-pressed={checked}
                        aria-label={`Entregar ${p.descripcion}`}
                        disabled={bloqueada}
                        onClick={() => alternar(p, bloque)}
                      >
                        {checked && <Check size={18} strokeWidth={3} aria-hidden />}
                      </button>
                      <FotoPedido
                        url={p.imagen_url_firmada}
                        descripcion={p.descripcion}
                        tam={56}
                        style={{ borderRadius: 16, border: p.apartado_fragil ? '2px solid var(--ambar)' : '1px solid var(--w10)', background: 'rgba(255,255,255,0.7)', opacity: legible ? 1 : 0.4 }}
                        onAmpliar={p.imagen_url_firmada ? () => setFotoModal({ url: p.imagen_url_firmada, descripcion: p.descripcion }) : null}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3, opacity: legible ? 1 : 0.55, textDecoration: legible ? 'none' : 'line-through' }}>
                          {p.descripcion}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 }}>
                          {/* Más de una pieza resalta: es donde se cuenta mal. */}
                          <span className={cant > 1 ? 'pv-pildora' : 'pv-suave'} style={cant > 1 ? { padding: '3px 10px', background: 'rgba(193,85,58,0.14)', color: '#98391f', fontWeight: 800 } : { fontSize: 13.5, fontWeight: 600 }}>
                            {cant} {cant === 1 ? 'pieza' : 'piezas'}
                          </span>
                          {p.apartado_fragil && (
                            <span className="pv-pildora pv-alerta" style={{ padding: '3px 10px' }}>
                              <AlertTriangle size={14} aria-hidden /> Frágil, está en apartados
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="tabular-nums" style={{ fontSize: 17, fontWeight: 800, color: legible ? 'var(--tinta)' : 'var(--w50)', whiteSpace: 'nowrap' }}>
                        ${money(p.precio_venta)}
                      </div>
                    </div>
                  );
                })}
                {!bloqueada && cuenta.descuentoAhora > 0 && (
                  <div className="pv-linea" style={{ display: 'flex', justifyContent: 'space-between', padding: '11px 20px', fontSize: 14.5, fontWeight: 700, color: '#0b6e4f' }}>
                    <span>Anticipos y abonos aplicados</span>
                    <span className="tabular-nums">−${money(Math.round(cuenta.descuentoAhora))}</span>
                  </div>
                )}
                {!bloqueada && cuenta.descuentoAhora === 0 && cuenta.yaEntregado > 0 && (
                  <div className="pv-linea pv-suave" style={{ padding: '11px 20px', fontSize: 13.5 }}>
                    Lo que se entregó antes (${money(cuenta.yaEntregado)}) ya está pagado; esto es una segunda vuelta de la misma entrega.
                  </div>
                )}
                {anticiposDeEsteBloque.map((anticipo, aIdx) => (
                  <div key={anticipo.id || aIdx} className="pv-linea" style={{ display: 'flex', justifyContent: 'space-between', padding: '11px 20px', fontSize: 14, fontWeight: 600, color: '#0b6e4f' }}>
                    <span>Anticipo vinculado ({anticipo.creado_en ? formatearFechaCorta(anticipo.creado_en) : 'Fecha reciente'})</span>
                    <span className="tabular-nums">−${money(anticipo.monto)}</span>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* Pedidos de Mercadito y apartados de tienda pendientes de este cliente.
            Los apartados llegan en la misma lista (tipo 'apartado'), pero se
            muestran en su propia tarjeta. */}
        {[
          { clave: 'mercadito', titulo: 'Su Mercadito', lista: pedidosMercadito.filter((pm) => pm.tipo !== 'apartado') },
          { clave: 'apartados', titulo: 'Apartados de tienda', lista: pedidosMercadito.filter((pm) => pm.tipo === 'apartado') },
        ].filter((sec) => sec.lista.length > 0).map((sec) => (
          <section key={sec.clave} className="pv-vidrio" style={{ overflow: 'hidden' }}>
            <header className="pv-entrega" data-estado="tienda">
              <div className="pv-dia" aria-hidden>{sec.clave === 'apartados' ? <Store size={30} /> : <ShoppingBag size={30} />}</div>
              <div style={{ flex: '1 1 210px', minWidth: 0 }}>
                <h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.4, lineHeight: 1.2 }}>{sec.titulo}</h3>
                <div className="pv-suave" style={{ fontSize: 14, marginTop: 3 }}>Pendiente de recoger</div>
              </div>
              <div className="tabular-nums" style={{ marginLeft: 'auto', fontSize: 24, fontWeight: 800, letterSpacing: -0.6 }}>${money(sec.lista.filter((pm) => mercaditoSeleccionado[pm.id]).reduce((n, pm) => n + (Number(pm.saldo) || 0), 0))}</div>
            </header>
            {sec.lista.map((pm) => {
              const checked = !!mercaditoSeleccionado[pm.id];
              const cubierto = pm.saldo <= 0;
              const itemsFragiles = (pm.items || [])
                .filter((it) => it.apartado_fragil)
                .reduce((s, it) => s + (Number(it.cantidad) || 1), 0);
              return (
                <div key={pm.id} className="pv-linea" style={{ padding: '12px 20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <button
                      type="button"
                      className="pv-casilla"
                      aria-pressed={checked}
                      aria-label={`Entregar ${pm.folio}`}
                      onClick={() => setMercaditoSeleccionado({ ...mercaditoSeleccionado, [pm.id]: !checked })}
                    >
                      {checked && <Check size={18} strokeWidth={3} aria-hidden />}
                    </button>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 15, fontWeight: 700, opacity: checked ? 1 : 0.6 }}>{pm.folio}</span>
                      {itemsFragiles > 0 && (
                        <span className="pv-pildora pv-alerta" style={{ padding: '3px 10px' }}><AlertTriangle size={14} aria-hidden /> {itemsFragiles} frágil</span>
                      )}
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 17, fontWeight: 800, color: checked ? (cubierto ? '#0b6e4f' : 'var(--tinta)') : 'var(--w50)', whiteSpace: 'nowrap' }}>
                      ${money(pm.saldo)}
                    </div>
                  </div>

                  <div style={{ marginLeft: 44, marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {(pm.items || []).map((it, idx) => pm.tipo === 'apartado' ? (
                      // Apartado de tienda: con su foto del catálogo y el
                      // nombre grande, para ubicarlo rápido en el anaquel.
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 0' }}>
                        <FotoPedido
                          url={it.imagen_url}
                          descripcion={it.nombre}
                          tam={72}
                          style={{ borderRadius: 16, border: '2px solid var(--marca)', background: 'rgba(255,255,255,0.7)' }}
                          onAmpliar={it.imagen_url ? () => setFotoModal({ url: it.imagen_url, descripcion: it.nombre }) : null}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{it.nombre}</div>
                          <div className="pv-suave" style={{ fontSize: 13.5, marginTop: 3 }}>
                            {it.cantidad} pieza{Number(it.cantidad) !== 1 ? 's' : ''} · ${money(it.precio_unitario)} c/u
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div key={idx} className="pv-suave" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 14 }}>
                        <span>{it.cantidad}x {it.nombre}</span>
                        {it.apartado_fragil && (
                          <span className="pv-pildora pv-alerta" style={{ padding: '3px 10px', whiteSpace: 'normal' }}>Frágil: no empacar, dejar en área de cuidado</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div style={{ marginLeft: 44, fontSize: 13, color: cubierto ? '#0b6e4f' : 'var(--pv-suave)', marginTop: 6 }}>
                    Total ${money(pm.total)} · Pagado ${money(pm.pagado)}
                    {cubierto ? ' · cubierto por anticipo' : ` · Saldo $${money(pm.saldo)}`}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>

      {/* DERECHA: agregar de la tienda arriba y el total debajo. Nada de lo que
          se agrega crece en esta columna, para que las dos queden a la vista. */}
      <div className="pv-col pv-lado">
        {/* Agregar producto de tienda */}
        <section className="pv-vidrio" style={{ position: 'relative', zIndex: 5, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800 }}>¿Se lleva algo más de la tienda?</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button type="button" className="pv-metodo pv-opcion" aria-pressed={!porMonto} onClick={() => setPorMonto(false)}>
              <Search size={24} aria-hidden /> Del catálogo
              <span>Buscar el producto</span>
            </button>
            <button type="button" className="pv-metodo pv-opcion" aria-pressed={porMonto} onClick={() => setPorMonto(true)}>
              <Banknote size={24} aria-hidden /> Por monto
              <span>No está en catálogo</span>
            </button>
          </div>

          {!porMonto ? (
            <div style={{ position: 'relative' }}>
              <label className="pv-campo">
                <Search size={20} aria-hidden />
                <input
                  type="text"
                  aria-label="Buscar producto de tienda"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    const exacto = (productos || []).find((p) => p.codigo_barras === query.trim());
                    if (exacto || productosFiltrados.length === 1) agregarProducto(exacto || productosFiltrados[0]);
                  }}
                  placeholder="Nombre o código de barras…"
                />
              </label>
              {productosFiltrados.length > 0 && (
                <div className="scrollpane" style={{ position: 'absolute', top: '100%', left: -8, right: -8, marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 330, overflowY: 'auto', padding: 8, background: '#fffdfa', border: '1px solid var(--w10)', borderRadius: 22, boxShadow: '0 20px 44px rgba(120,80,50,0.26)' }}>
                  {productosFiltrados.map((p) => (
                    <div key={p.id} className="pv-item" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 9 }}>
                      <Foto imagenUrl={p.imagen_url} categoria={p.categoria} nombre={p.nombre} size={62} onAmpliar={setFotoModal} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.25 }}>{p.nombre}</div>
                        <div className="pv-suave" style={{ fontSize: 12.5 }}>Quedan {p.stock}</div>
                        <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 800 }}>${money(p.precio_venta)}</div>
                      </div>
                      <button type="button" className="pv-btn pv-mas" aria-label={`Agregar ${p.nombre}`} onClick={() => agregarProducto(p)}><Plus size={22} aria-hidden /></button>
                    </div>
                  ))}
                </div>
              )}
              {query.trim() !== '' && productosFiltrados.length === 0 && (
                <div className="pv-suave" style={{ fontSize: 14, marginTop: 10 }}>
                  No hay nada con “{query.trim()}”. Si no está en el catálogo, elige <strong>Por monto</strong>.
                </div>
              )}
            </div>
          ) : (
            // Lo que no está en el catálogo. Se guarda como venta de tienda con
            // origen 'manual_monto' y sin costo: el admin lo concilia después.
            // Lo importante es que el peso quede apuntado con su descripción.
            <>
              <label className="pv-campo">
                <input type="text" aria-label="Qué se llevó" autoFocus value={descLibre} onChange={(e) => setDescLibre(e.target.value)} placeholder="¿Qué se lleva?" />
              </label>
              <label className="pv-campo">
                <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--tinta)' }}>$</span>
                <input type="number" inputMode="decimal" aria-label="Monto" value={montoLibre} onChange={(e) => setMontoLibre(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && agregarMontoLibre()} placeholder="¿Cuánto cuesta?" style={{ fontSize: montoLibre ? 20 : 15, fontWeight: montoLibre ? 800 : 400 }} />
              </label>
              <button type="button" className="pv-btn" style={{ minHeight: 50 }} onClick={agregarMontoLibre} disabled={!(Number(montoLibre) > 0)}>
                <Plus size={19} aria-hidden /> {Number(montoLibre) > 0 ? `Agregar $${money(montoLibre)}` : 'Agregar'}
              </button>
            </>
          )}
        </section>

        <section className="pv-vidrio pv-caja">
          {bloquesCobrables.length > 0 && bloquesEntregas.map((b, idx) => {
            const c = cuentas[idx];
            const deAntes = c.neto - c.ahora;
            if (b.bloqueada || (c.ahora === 0 && c.neto === 0)) return null;
            return (
              <div key={b.entrega.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Renglon a={`Entrega del ${fechaCorta(b.entrega.fecha_entrega)}`} b={`$${money(c.ahora)}`} />
                {c.descuentoAhora > 0 && <Renglon a="Anticipos y abonos" b={`−$${money(c.descuentoAhora)}`} color="#0b6e4f" />}
                {c.ahora > 0 && deAntes > 0 && <Renglon a="Saldo de lo ya entregado" b={`$${money(deAntes)}`} />}
              </div>
            );
          })}
          {pedidosMercadito.filter((pm) => mercaditoSeleccionado[pm.id]).map((pm) => (
            <Renglon key={pm.id} a={pm.tipo === 'apartado' ? `Apartado · ${pm.items?.[0]?.nombre || ''}` : `Mercadito · ${pm.folio}`} b={`$${money(pm.saldo)}`} />
          ))}
          {lineasTienda.length > 0 && <Renglon a={`Productos de tienda (${storeCount})`} b={`$${money(montoTiendaExtra)}`} />}
          <div style={{ borderTop: clienteSeleccionado ? '1px solid var(--w10)' : 'none', paddingTop: clienteSeleccionado ? 12 : 0 }}>
            <div className="pv-suave" style={{ fontSize: 14.5, fontWeight: 700 }}>Total a cobrar</div>
            <div className="pv-total">${money(total)}</div>
          </div>
          {/* Si lo único que tiene el cliente son entregas que todavía no
              llegan, no hay nada que entregar: el botón no debe invitar a
              apretarlo "a ver qué pasa". */}
          {sinNadaQueCobrar ? (
            <div className="pv-alerta" style={{ borderRadius: 18, padding: 15, textAlign: 'center', fontSize: 15, fontWeight: 800, lineHeight: 1.45 }}>
              Nada que entregar todavía
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>Su encargo está en una entrega que aún no llega a tienda.</div>
            </div>
          ) : (
            <button type="button" className="pv-btn pv-cobrar" onClick={() => (totalPiezasFragil > 0 ? setRevisando(clienteSeleccionado.id) : onCobrar())} disabled={loading || !clienteSeleccionado}>
              {loading ? 'Procesando…' : !clienteSeleccionado ? 'Escanea el código primero' : total === 0 ? 'Marcar como entregado' : `Cobrar $${money(total)}`}
            </button>
          )}
        </section>
      </div>

      {revisando && revisando === clienteSeleccionado?.id && totalPiezasFragil > 0 && (
        <VentanaFragil
          onAmpliar={setFotoModal}
          articulos={fragiles}
          total={totalPiezasFragil}
          cliente={clienteSeleccionado.nombre}
          siguiente={total === 0 ? 'entregar' : 'cobrar'}
          onAceptar={() => { setRevisando(null); onCobrar(); }}
          onCerrar={() => setRevisando(null)}
        />
      )}

      {deja && (
        <Ventana etiqueta="Primero lo más antiguo" ancho={480} onCerrar={() => setDeja(null)}>
          <CabezaCobro sobre={clienteSeleccionado?.nombre} nombre="Primero se entrega lo más antiguo" detalle={`${nombresDeja.slice(0, 3).join(', ')}${nombresDeja.length > 3 ? ` y ${nombresDeja.length - 3} más` : ''}: es de una entrega anterior. No se puede quedar si se lleva algo más nuevo.`} onCerrar={() => setDeja(null)} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 24 }}>
            <button type="button" className="pv-btn pv-cobrar" onClick={() => { setProductosSeleccionados({ ...deja.quedaria, ...Object.fromEntries(deja.faltan.map((id) => [id, true])) }); setDeja(null); }}>Sí se lo lleva</button>
            {deja.quita && <button type="button" className="pv-claro" style={{ minHeight: 52, whiteSpace: 'normal' }} onClick={() => { const nuevas = bloquesEntregas.filter((b) => (b.entrega.fecha_entrega || '') > deja.fecha).flatMap((b) => b.pedidos); setProductosSeleccionados({ ...deja.quedaria, ...Object.fromEntries(nuevas.map((p) => [p.id, false])) }); setDeja(null); }}>Dejar también lo más nuevo</button>}
            <button type="button" className="pv-claro" style={{ minHeight: 52, whiteSpace: 'normal' }} onClick={() => { setNoEncontradas([...new Set([...noEncontradas, ...deja.faltan])]); setProductosSeleccionados(deja.quedaria); setDeja(null); }}>No lo encontramos en la tienda</button>
          </div>
        </Ventana>
      )}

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
              onConfirmar={guardarDescuento}
              onCancelar={cerrarModalLinea}
            />
          </div>
        </div>
      )}
      {fotoModal && <FotoGrande foto={fotoModal} onCerrar={() => setFotoModal(null)} />}
    </div>
  );
}
