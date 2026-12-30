'use client';

import { useState, useEffect } from 'react';
import TiendaTienda from '../../components/pos/TiendaTienda';
import EncargosEntrega from '../../components/pos/EncargosEntrega';
import { calcularCuentaEntrega, indicePrimerBloqueCobrable } from '../../../lib/pos/cuentaEntrega';
import { calcularTotalesCarrito, evaluarDescuento } from '../../../lib/pos/tiendaUtils';
import TransferenciasPorAplicar from '../../components/cobro/TransferenciasPorAplicar';
import PantallaClienteEnlace from '../../components/pos/PantallaClienteEnlace';
import { armarEstadoPantalla } from '../../../lib/pantallaCliente/estado';
import { useLectorCliente } from '../../../lib/pos/lectorCliente';

async function cargarDatosIniciales() {
  const [clRes, prRes, enRes] = await Promise.all([
    fetch('/api/clientes/listar').then(r => r.json()),
    fetch('/api/productos?stock=true').then(r => r.json()),
    fetch('/api/entregas').then(r => r.json()),
  ])
  return {
    clientes: clRes.clientes || [],
    productos: prRes.productos || [],
    entregas: enRes.entregas || [],
  }
}


const formatearFecha = (fecha) => {
  if (!fecha) return ''
  const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
  const d = new Date(fecha + 'T12:00:00')
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`
}

const formatearFechaCorta = (fecha) => {
  if (!fecha) return ''
  const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
  const d = new Date(fecha)
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`
}
export default function PuntoDeVenta() {
  const [modo, setModo] = useState('modo1');
  const [loading, setLoading] = useState(false);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
  const [ticketListo, setTicketListo] = useState(null);
  const [envioTicketEstado, setEnvioTicketEstado] = useState(null); // null | 'enviando' | 'ok' | 'error'

  const [todosClientes, setTodosClientes] = useState([]);
  const [todosProductos, setTodosProductos] = useState([]);
  const [todasEntregas, setTodasEntregas] = useState([]);

  const [busquedaCliente, setBusquedaCliente] = useState('');

  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
  const [bloquesEntregas, setBloquesEntregas] = useState([]);

  const [pedidosMercaditoCliente, setPedidosMercaditoCliente] = useState([]);
  const [mercaditoSeleccionado, setMercaditoSeleccionado] = useState({});

  const [listaAnticipos, setListaAnticipos] = useState([]);
  const [anticiposDisponibles, setAnticiposDisponibles] = useState(0);

  const [productosSeleccionados, setProductosSeleccionados] = useState({});
  const [carritoEncargoTienda, setCarritoEncargoTienda] = useState([]);
  const [carritoVentaTienda, setCarritoVentaTienda] = useState([]);
  const [descuentoVentaTienda, setDescuentoVentaTienda] = useState({ tipo: null, valor: 0 });
  // Fase 5: si el descuento es grande (>20% o >$200) hay que decir quién lo
  // autoriza antes de poder cobrar. No bloquea descuentos chicos.
  const [autorizadoDescuentoPor, setAutorizadoDescuentoPor] = useState('');
  const [clienteTienda, setClienteTienda] = useState(null);

  const [mostrarModalCobro, setMostrarModalCobro] = useState(false);
  const [modalMetodo1, setModalMetodo1] = useState('Efectivo');
  const [modalMonto1, setModalMonto1] = useState('');
  const [modalRecibido, setModalRecibido] = useState('');
  const [modalRecibidoSplit, setModalRecibidoSplit] = useState('');
  const [modalDosMetodos, setModalDosMetodos] = useState(false);
  const [modalMetodo2, setModalMetodo2] = useState('Transferencia');

  const [turnoEstado, setTurnoEstado] = useState('cargando');
  const [turnoOcupado, setTurnoOcupado] = useState(null);
  const [colaborador, setColaborador] = useState(null);

  useEffect(() => {
    cargarDatosIniciales().then(({ clientes, productos, entregas }) => {
      setTodosClientes(clientes)
      setTodosProductos(productos)
      setTodasEntregas(entregas)
    })
  }, []);

  useEffect(() => {
    const datos = localStorage.getItem('cliente')
    if (datos) {
      const c = JSON.parse(datos)
      setColaborador(c)
      verificarTurno(c.id)
      const onVisible = () => { if (document.visibilityState === 'visible') verificarTurno(c.id) }
      document.addEventListener('visibilitychange', onVisible)
      return () => document.removeEventListener('visibilitychange', onVisible)
    } else {
      setTurnoEstado('sin_turno')
    }
  }, [])

  // Ojo: esto NO debe filtrar por fecha. El turno abierto puede ser de un
  // día anterior (se abrió y no se cerró antes de medianoche); si aquí se
  // preguntara solo por "hoy" la pantalla diría "sin turno" mientras el
  // POST de apertura (que sí valida contra el último movimiento global)
  // rechazaría con "ya hay un turno abierto" — el bug que reportó Lalo.
  // /api/caja?estado=turno regresa ese mismo último movimiento global, la
  // misma fuente de verdad que usa el servidor para bloquear doble apertura.
  const verificarTurno = async (colaborador_id) => {
    const res = await fetch('/api/caja?estado=turno')
    const data = await res.json()
    if (data.ok) {
      const mov = data.ultimoMovimiento
      if (!mov || mov.tipo !== 'apertura') {
        setTurnoEstado('sin_turno')
      } else if (String(mov.colaborador_id) === String(colaborador_id)) {
        setTurnoEstado('activo')
      } else {
        setTurnoEstado('caja_ocupada')
        setTurnoOcupado({ nombre: mov.clientes?.nombre || 'Colaborador', desde: mov.creado_en })
      }
    } else {
      setTurnoEstado('sin_turno')
    }
  }

  const getDiaSemana = () => {
    const dias = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
    return dias[new Date().getDay()]
  }

  const getMesActual = () => {
    const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
    const d = new Date()
    return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`
  }

  const cambiarDeModoLimpiandoTodo = (nuevoModo) => {
    setModo(nuevoModo);
    setClienteSeleccionado(null);
    setBloquesEntregas([]);
    setPedidosMercaditoCliente([]);
    setMercaditoSeleccionado({});
    setAnticiposDisponibles(0);
    setListaAnticipos([]);
    setProductosSeleccionados({});
    setCarritoEncargoTienda([]);
    setBusquedaCliente('');
    setModalMonto1('');
    setModalDosMetodos(false);
    setModalMetodo1('Efectivo');
    setModalMetodo2('Transferencia');
    setModalRecibido('');
    setModalRecibidoSplit('');
    setMensaje({ tipo: '', texto: '' });
    setTicketListo(null);
  };

  const limpiarClienteEncargo = () => {
    setClienteSeleccionado(null);
    setBloquesEntregas([]);
    setPedidosMercaditoCliente([]);
    setMercaditoSeleccionado({});
    setListaAnticipos([]);
    setAnticiposDisponibles(0);
    setProductosSeleccionados({});
    setCarritoEncargoTienda([]);
    setBusquedaCliente('');
  };

  const seleccionarClienteEncargo = async (cliente) => {
    setClienteSeleccionado(cliente);
    setBusquedaCliente('');
    setCarritoEncargoTienda([]);
    setModalMonto1('');
    setModalDosMetodos(false);
    setTicketListo(null);

    const res = await fetch(`/api/punto-venta/cliente?cliente_id=${cliente.id}`).then(r => r.json())
    const historialPedidos = res.pedidos || []
    const pedidosMercaditoConSaldo = res.mercadito || []
    const pagos = res.anticipos || []

    setPedidosMercaditoCliente(pedidosMercaditoConSaldo);
    const seleccionMercaditoInicial = {};
    pedidosMercaditoConSaldo.forEach((pm) => { seleccionMercaditoInicial[pm.id] = true; });
    setMercaditoSeleccionado(seleccionMercaditoInicial);

    setListaAnticipos(pagos);

    const totalAnticipos = pagos.reduce((acc, p) => acc + Number(p.monto), 0);
    setAnticiposDisponibles(totalAnticipos);

    const bloques = [];
    // La entrega que viene en la respuesta manda sobre la lista cargada al
    // abrir la página: si el admin marcó "En tienda" hace un minuto, el POS
    // del colaborador ya lo sabe sin recargar (y al revés).
    const entregasFrescas = res.entregas || [];
    const entregasIds = [...new Set(historialPedidos.map(p => p.entrega_id))];

    entregasIds.forEach(eId => {
      const datosEntrega = entregasFrescas.find(e => e.id === eId) || todasEntregas.find(e => e.id === eId);
      const pedidosDeEstaEntrega = historialPedidos.filter(p => p.entrega_id === eId);

      if (datosEntrega) {
        const hoy = new Date();
        const fechaE = new Date(datosEntrega.fecha_entrega);
        const diasDiferencia = (hoy - fechaE) / (1000 * 60 * 60 * 24);
        const atrasada = diasDiferencia > 7;

        bloques.push({
          entrega: datosEntrega,
          pedidos: pedidosDeEstaEntrega,
          atrasada,
          bloqueada: datosEntrega.estado !== 'en_tienda',
        });
      }
    });

    bloques.sort((a, b) => new Date(a.entrega.fecha_entrega) - new Date(b.entrega.fecha_entrega));

    setBloquesEntregas(bloques);

    // Lo que todavía no está en tienda arranca sin palomear y no se puede
    // palomear: no debe poder entrar a un cobro ni por descuido.
    const entregasBloqueadas = new Set(bloques.filter(b => b.bloqueada).map(b => b.entrega.id));
    const seleccionInicial = {};
    historialPedidos.forEach(p => { seleccionInicial[p.id] = !entregasBloqueadas.has(p.entrega_id); });
    setProductosSeleccionados(seleccionInicial);
  };

  // La pistola del mostrador escribe como teclado. Con el QR del estado de
  // cuenta se elige al cliente solo, esté donde esté el cursor.
  useLectorCliente({
    clientes: todosClientes,
    texto: busquedaCliente,
    activo: turnoEstado === 'activo' && !mostrarModalCobro && !loading && modo !== 'modo3',
    onCliente: (cliente) => {
      if (modo === 'modo2') { setClienteTienda(cliente); return; }
      // Volver a escanear al mismo cliente no debe borrar lo que ya lleva.
      if (cliente.id !== clienteSeleccionado?.id) seleccionarClienteEncargo(cliente);
    },
  });

  let desgloseTicketEncargos = [];
  let sumaEncargosTotalNeto = 0;

  bloquesEntregas.forEach((b, idx) => {
    let subtotalArticulos = 0;
    b.pedidos.forEach(p => {
      if (productosSeleccionados[p.id]) {
        subtotalArticulos += Number(p.precio_venta) || 0;
      }
    });

    // Cuenta de la entrega completa (lo ya entregado y lo ya pagado), igual
    // que el servidor y el POS del colaborador: ver lib/pos/cuentaEntrega.js.
    const generales = (!b.bloqueada && idx === indicePrimerBloqueCobrable(bloquesEntregas))
      ? listaAnticipos.filter(ant => !ant.entrega_id).reduce((acc, a) => acc + Number(a.monto), 0)
      : 0;
    const cuenta = calcularCuentaEntrega({ entrega: b.entrega, subtotalArticulos, generales });
    const subtotalNetoEntrega = cuenta.neto;

    if (subtotalArticulos > 0 || cuenta.descuentoAhora > 0) {
      desgloseTicketEncargos.push({
        fecha: b.entrega.fecha_entrega,
        montoNeto: subtotalNetoEntrega
      });
      sumaEncargosTotalNeto += subtotalNetoEntrega;
    }
  });

  const sumaMercaditoSeleccionado = pedidosMercaditoCliente
    .filter((pm) => mercaditoSeleccionado[pm.id])
    .reduce((s, pm) => s + pm.saldo, 0);

  const totalesEncargoTienda = calcularTotalesCarrito(carritoEncargoTienda, { tipo: null, valor: 0 });
  const totalesVentaTienda = calcularTotalesCarrito(carritoVentaTienda, descuentoVentaTienda);
  const subtotalTienda = modo === 'modo1' ? totalesEncargoTienda.total : modo === 'modo2' ? totalesVentaTienda.total : 0;
  const descuentoInfo = modo === 'modo1'
    ? evaluarDescuento(carritoEncargoTienda, { tipo: null, valor: 0 })
    : evaluarDescuento(carritoVentaTienda, descuentoVentaTienda);
  const totalGeneral = modo === 'modo1' ? (sumaEncargosTotalNeto + sumaMercaditoSeleccionado + subtotalTienda) : subtotalTienda;

  const procesarCobroFinal = async ({ metodo1: m1, monto1, metodo2: m2, monto2 }) => {
    setLoading(true);
    setMensaje({ tipo: '', texto: '' });

    let textoArticulos = '';
    if (modo === 'modo1') {
      bloquesEntregas.forEach(b => {
        b.pedidos.forEach(p => {
          if (productosSeleccionados[p.id]) textoArticulos += `• ${p.descripcion}\n`;
        });
      });
      carritoEncargoTienda.forEach(linea => {
        textoArticulos += `• ${linea.nombre} (x${linea.cantidad})\n`;
      });
    }
    if (modo === 'modo2') {
      carritoVentaTienda.forEach(linea => {
        textoArticulos += `• ${linea.nombre} (x${linea.cantidad})\n`;
      });
    }

    const infoTicket = {
      // Para el ticket de entrega: cuando el anticipo lo cubre todo no hay
      // cobro ni transacción, pero el cliente igual necesita su evidencia.
      clienteId: clienteSeleccionado?.id ?? null,
      modo,
      telefono: clienteSeleccionado?.telefono || '',
      mensajeWhatsapp: `¡Hola! Tu entrega de *Denog USA Compras* ha sido registrada con éxito. ✅\n\n*Artículos entregados:*\n${textoArticulos}\n*Total cobrado:* $${totalGeneral.toLocaleString('es-MX')} MXN\n\n¡Muchas gracias por tu preferencia! 📦✨`
    };

    try {
      const bloquesOrdenados = [...bloquesEntregas]
        .filter(bloque => !bloque.bloqueada)
        .sort((a, b) => new Date(a.entrega.fecha_entrega) - new Date(b.entrega.fecha_entrega))
        .map(bloque => ({
          entregaId: bloque.entrega.id,
          pedidoIds: bloque.pedidos.filter(p => productosSeleccionados[p.id]).map(p => p.id),
          totalPedidosBloque: bloque.pedidos
            .filter(p => productosSeleccionados[p.id])
            .reduce((s, p) => s + (Number(p.precio_venta) || 0), 0),
          anticiposDeEstaEntrega: listaAnticipos
            .filter(a => a.entrega_id === bloque.entrega.id)
            .sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en)),
        }));

      const anticiposGenerales = listaAnticipos
        .filter(a => !a.entrega_id)
        .sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en));

      const mercaditoPayload = pedidosMercaditoCliente
        .filter(pm => mercaditoSeleccionado[pm.id])
        .sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en))
        .map(pm => ({ id: pm.id, saldo: pm.saldo }));

      const res = await fetch('/api/punto-venta/cobrar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modo,
          clienteId: clienteSeleccionado?.id ?? null,
          metodo1: m1 || 'Transferencia',
          monto1,
          metodo2: m2 || null,
          monto2,
          bloquesOrdenados,
          anticiposGenerales,
          mercadito: mercaditoPayload,
          carritoEncargoTienda,
          totalEncargoTienda: totalesEncargoTienda.total,
          carritoVentaTienda,
          descuentoVentaTienda,
          clienteTiendaId: clienteTienda?.id ?? null,
          autorizadoDescuentoPor,
        }),
      });

      const resultado = await res.json();
      if (!resultado.ok) throw new Error(resultado.mensaje || 'Error al cobrar');

      setMensaje({ tipo: 'exito', texto: totalGeneral === 0 ? '¡Pedido entregado! Cubierto con anticipos' : '¡Cobro registrado con éxito en caja!' });
      // ¿Se entregó mercancía de encargos en este cobro? Solo entonces aplica
      // el ticket de entrega (el que no depende de una transacción).
      const entregoPedidos = modo === 'modo1' && bloquesOrdenados.some(b => b.pedidoIds.length > 0);
      setTicketListo({
        ...infoTicket,
        transaccionId: resultado.transaccion_id || null,
        // Sin transacción (todo cubierto con anticipos) pero con pedidos
        // entregados: se manda el ticket de entrega. Con transacción, el
        // ticket normal ya es la evidencia.
        ticketDeEntrega: !resultado.transaccion_id && entregoPedidos && !!infoTicket.clienteId,
      });
      setEnvioTicketEstado(null);

      const prRes = await fetch('/api/productos?stock=true').then(r => r.json());
      setTodosProductos(prRes.productos || []);

      // Reset all customer and cart state
      setClienteSeleccionado(null);
      setBusquedaCliente('');
      setBloquesEntregas([]);
      setProductosSeleccionados({});
      setPedidosMercaditoCliente([]);
      setMercaditoSeleccionado({});
      setListaAnticipos([]);
      setAnticiposDisponibles(0);
      setCarritoEncargoTienda([]);
      setCarritoVentaTienda([]);
      setDescuentoVentaTienda({ tipo: null, valor: 0 });
      setAutorizadoDescuentoPor('');
      setClienteTienda(null);
      setMostrarModalCobro(false);
      setModalMonto1('');
      setModalRecibido('');
      setModalRecibidoSplit('');
      setModalDosMetodos(false);
      setModalMetodo1('Efectivo');
      setModalMetodo2('Transferencia');
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err?.message || 'Error de conexión.' });
    } finally {
      setLoading(false);
    }
  };

  // El ticket real (folio + imagen con lo que se llevó y lo que pagó) se manda
  // solo, sin que nadie tenga que darle click a nada: igual que en el punto de
  // venta de los colaboradores. Manda la imagen como mensaje libre si el
  // cliente escribió hoy, o con la plantilla aprobada si no.
  const enviarTicketReal = async (ticket) => {
    setEnvioTicketEstado('enviando');
    try {
      // Con transacción: el ticket normal. Sin transacción pero con pedidos
      // entregados (los cubrió el anticipo): el ticket de entrega, para que el
      // cliente siempre tenga evidencia de que se le entregó.
      const res = ticket.transaccionId
        ? await fetch('/api/whatsapp/enviar-ticket', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transaccion_id: ticket.transaccionId }),
          })
        : await fetch('/api/whatsapp/enviar-ticket-entrega', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cliente_id: ticket.clienteId }),
          });
      const data = await res.json();
      setEnvioTicketEstado(data.ok ? 'ok' : 'error');
      if (!data.ok) console.error('[ticket whatsapp]', data.mensaje);
    } catch (err) {
      setEnvioTicketEstado('error');
    }
  };

  useEffect(() => {
    if ((ticketListo?.transaccionId || ticketListo?.ticketDeEntrega) && envioTicketEstado === null) {
      enviarTicketReal(ticketListo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketListo]);

  // Solo se usa si por algo no hay ticket automático (p. ej. una venta sin
  // cliente) o para reintentar a mano si el envío automático falló.
  const enviarWhatsApp = () => {
    if (!ticketListo) return;
    if (ticketListo.transaccionId || ticketListo.ticketDeEntrega) {
      enviarTicketReal(ticketListo);
      return;
    }
    const normalizarTelefono = (tel) => {
      const n = tel.replace(/\D/g, '')
      if (n.length === 12 && n.startsWith('52')) return n
      if (n.length === 10) return '52' + n
      if (n.length === 11 && n.startsWith('1')) return '52' + n.slice(1)
      if (n.length === 11 && !n.startsWith('52')) return '52' + n.slice(1)
      if (n.length === 13 && n.startsWith('521')) return '52' + n.slice(3)
      return n
    }
    const numFinal = normalizarTelefono(ticketListo.telefono);
    console.log('numero original:', ticketListo.telefono, 'numero final:', numFinal);
    const url = `https://api.whatsapp.com/send?phone=${numFinal || ''}&text=${encodeURIComponent(ticketListo.mensajeWhatsapp)}`;
    window.open(url, '_blank');
  };

  const clientesFiltrados = busquedaCliente ? todosClientes.filter(c => {
    const n = c.nombre?.toLowerCase().includes(busquedaCliente.toLowerCase());
    const t = c.telefono ? c.telefono.includes(busquedaCliente) : false;
    return n || t;
  }) : [];

  const renderModalCobroPOS = () => {
    if (!mostrarModalCobro) return null
    const tipoLabel = modo === 'modo1' ? 'Encargo' : 'Tienda'
    const nombreCliente = modo === 'modo1' ? clienteSeleccionado?.nombre : 'Tienda'
    const fmtP = (n) => `$${(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 0 })}`
    return (
      <div onClick={e => { if (e.target === e.currentTarget) setMostrarModalCobro(false) }}
        style={{ position: 'fixed', inset: 0, background: 'var(--w80)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ background: 'var(--sup)', border: '1px solid var(--w10)', borderRadius: 20, padding: 24, width: '100%', maxWidth: 420, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 30px 70px var(--w70)' }}>

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
            <div>
              <div style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 4 }}>Cobro · {tipoLabel}</div>
              <div style={{ color: 'var(--tinta)', fontSize: 18, fontWeight: 800 }}>{nombreCliente}</div>
              <div style={{ color: 'var(--tinta)', fontSize: 44, fontWeight: 900, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1, marginTop: 6 }}>{fmtP(totalGeneral)}</div>
            </div>
            <button onClick={() => setMostrarModalCobro(false)}
              style={{ background: 'var(--w06)', border: '1px solid var(--w10)', borderRadius: 10, width: 36, height: 36, color: 'var(--w50)', fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 4 }}>
              ✕
            </button>
          </div>

          {/* Toggle un pago / dividido */}
          <div className="grid grid-cols-2 gap-1.5 bg-gray-950 p-1.5 rounded-2xl border border-gray-800 mb-5">
            <button type="button" onClick={() => setModalDosMetodos(false)}
              className={`py-3 rounded-xl text-sm font-bold transition-all ${!modalDosMetodos ? 'sobre-color' : 'text-gray-400'}`} style={!modalDosMetodos ? { background: 'var(--verde)' } : undefined}>💳 Un solo pago</button>
            <button type="button" onClick={() => setModalDosMetodos(true)}
              className={`py-3 rounded-xl text-sm font-bold transition-all ${modalDosMetodos ? 'sobre-color' : 'text-gray-400'}`} style={modalDosMetodos ? { background: 'var(--verde)' } : undefined}>✂️ Pago dividido</button>
          </div>

          {/* ===== UN SOLO PAGO ===== */}
          {!modalDosMetodos && (
            <div className="flex flex-col gap-4">
              <span className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">¿Con qué paga?</span>
              <div className="grid grid-cols-3 gap-2.5">
                {['Efectivo','Transferencia','Terminal'].map((m) => (
                  <button key={m} type="button" onClick={() => setModalMetodo1(m)}
                    className={`flex flex-col items-center gap-1.5 py-4 rounded-2xl border-2 transition-all ${modalMetodo1 === m ? METODOS[m].ring : 'border-gray-700 bg-gray-900'}`}>
                    <span className="text-2xl">{METODOS[m].icon}</span>
                    <span className={`text-[13px] font-bold ${modalMetodo1 === m ? 'text-white' : 'text-gray-400'}`}>{m}</span>
                  </button>
                ))}
              </div>

              {modalMetodo1 === 'Efectivo' ? (
                <div className="flex flex-col gap-3">
                  <span className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">¿Con cuánto paga?</span>
                  <div className="flex items-center gap-3 h-15 px-4 rounded-2xl bg-gray-950 border-2 border-green-500 ring-4 ring-green-500/10">
                    <span className="text-xl font-bold text-green-500">$</span>
                    <input type="text" inputMode="numeric" value={modalRecibido}
                      onChange={(e) => setModalRecibido(e.target.value.replace(/[^0-9]/g,''))}
                      placeholder="0" className="flex-1 bg-transparent outline-none text-white text-2xl font-bold" />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {chipsDe(total).map((v, i) => (
                      <button key={v} type="button" onClick={() => setModalRecibido(String(v))}
                        className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${Number(modalRecibido) === v ? 'border-green-500 bg-green-500/10 text-green-400' : 'border-gray-700 bg-gray-950 text-gray-400'}`}>
                        {i === 0 ? 'Exacto' : money(v)}
                      </button>
                    ))}
                  </div>
                  <div className={`flex flex-col gap-0.5 px-5 py-4 rounded-2xl border ${recibido === 0 ? 'border-dashed border-gray-700 bg-gray-950' : cambio >= 0 ? 'border-green-500 bg-green-500/10' : 'border-red-500 bg-red-500/10'}`}>
                    <span className={`text-[11px] font-bold tracking-widest uppercase ${cambio >= 0 ? 'text-green-400/80' : 'text-red-400/90'}`}>{recibido === 0 ? 'Cambio a entregar' : cambio >= 0 ? 'Cambio a entregar' : 'Falta dinero'}</span>
                    <span className={`text-3xl font-extrabold ${recibido === 0 ? 'text-gray-600' : cambio >= 0 ? 'text-green-400' : 'text-red-400'}`}>{recibido === 0 ? '—' : money(Math.abs(cambio))}</span>
                  </div>
                </div>
              ) : (
                <div className={`flex items-center gap-3 px-4 py-4 rounded-2xl border ${METODOS[modalMetodo1].ring}`}>
                  <span className="text-xl">{METODOS[modalMetodo1].icon}</span>
                  <span className="text-sm text-gray-200">Se cobra <b className="text-white">{money(total)}</b> por {modalMetodo1}. No hay cambio.</span>
                </div>
              )}
            </div>
          )}

          {/* ===== PAGO DIVIDIDO ===== */}
          {modalDosMetodos && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">1 · Primer método — escribe cuánto</span>
                <div className="grid grid-cols-3 gap-2">
                  {['Efectivo','Transferencia','Terminal'].map((m) => (
                    <button key={m} type="button" onClick={() => { setModalMetodo1(m); if (modalMetodo2 === m) setModalMetodo2(['Efectivo','Transferencia','Terminal'].find(x => x !== m)); }}
                      className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 text-xs font-bold transition-all ${modalMetodo1 === m ? METODOS[m].ring + ' text-white' : 'border-gray-700 bg-gray-900 text-gray-400'}`}>
                      <span className="text-base">{METODOS[m].icon}</span>{m}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2.5 h-13 px-4 rounded-xl bg-gray-950 border-2 border-gray-600">
                  <span className="text-lg font-bold text-gray-300">$</span>
                  <input type="text" inputMode="numeric" value={modalMonto1}
                    onChange={(e) => setModalMonto1(e.target.value.replace(/[^0-9]/g,''))}
                    placeholder="0" className="flex-1 bg-transparent outline-none text-white text-xl font-bold" />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">2 · Segundo método — se completa solo</span>
                <div className="grid grid-cols-3 gap-2">
                  {['Efectivo','Transferencia','Terminal'].filter(m => m !== modalMetodo1).map((m) => (
                    <button key={m} type="button" onClick={() => setModalMetodo2(m)}
                      className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 text-xs font-bold transition-all ${modalMetodo2 === m ? METODOS[m].ring + ' text-white' : 'border-gray-700 bg-gray-900 text-gray-400'}`}>
                      <span className="text-base">{METODOS[m].icon}</span>{m}
                    </button>
                  ))}
                </div>
                <div className={`flex items-center justify-between px-4 py-3.5 rounded-xl border ${METODOS[modalMetodo2]?.ring || 'border-gray-700'}`}>
                  <span className="text-sm text-gray-200">Va en {modalMetodo2}:</span>
                  <span className={`text-xl font-bold ${METODOS[modalMetodo2]?.text || 'text-gray-300'}`}>{money(resto)}</span>
                </div>
              </div>

              {/* Efectivo dentro del dividido → cambio de esa parte */}
              {efectivoEnSplit !== null && (
                <div className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-green-500/5 border border-green-500/30">
                  <span className="text-[11px] font-bold tracking-wider text-green-300 uppercase">💵 Efectivo · su parte es {money(efectivoEnSplit)}</span>
                  <div className="flex items-center gap-2.5 h-13 px-4 rounded-xl bg-gray-950 border-2 border-green-500">
                    <span className="text-lg font-bold text-green-500">$</span>
                    <input type="text" inputMode="numeric" value={modalRecibidoSplit}
                      onChange={(e) => setModalRecibidoSplit(e.target.value.replace(/[^0-9]/g,''))}
                      placeholder="¿con cuánto paga?" className="flex-1 bg-transparent outline-none text-white text-xl font-bold" />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {chipsDe(efectivoEnSplit).map((v, i) => (
                      <button key={v} type="button" onClick={() => setModalRecibidoSplit(String(v))}
                        className={`py-2 rounded-lg text-xs font-bold border transition-all ${Number(modalRecibidoSplit) === v ? 'border-green-500 bg-green-500/10 text-green-400' : 'border-gray-700 bg-gray-950 text-gray-400'}`}>
                        {i === 0 ? 'Exacto' : money(v)}
                      </button>
                    ))}
                  </div>
                  <div className={`flex flex-col px-4 py-3 rounded-xl border ${recSplit === 0 ? 'border-dashed border-gray-700 bg-gray-950' : cambioSplit >= 0 ? 'border-green-500 bg-green-500/10' : 'border-red-500 bg-red-500/10'}`}>
                    <span className={`text-[10px] font-bold tracking-wider uppercase ${cambioSplit >= 0 ? 'text-green-400/80' : 'text-red-400/90'}`}>{cambioSplit >= 0 ? 'Cambio a entregar' : 'Falta en efectivo'}</span>
                    <span className={`text-2xl font-extrabold ${recSplit === 0 ? 'text-gray-600' : cambioSplit >= 0 ? 'text-green-400' : 'text-red-400'}`}>{recSplit === 0 ? '—' : money(Math.abs(cambioSplit))}</span>
                  </div>
                </div>
              )}

              {/* Barra de cuadre */}
              <div className="flex flex-col gap-2">
                <div className="h-3 rounded-full bg-gray-950 border border-gray-800 overflow-hidden flex">
                  <div style={{ width: `${Math.max(0, Math.min(100, (monto1/total)*100))}%` }} className="bg-green-500 transition-all" />
                  <div className="flex-1 bg-[#c1553a] transition-all" />
                </div>
                <span className={`text-xs font-bold ${puedeConfirmar ? 'text-green-400' : 'text-gray-400'}`}>{puedeConfirmar ? `✓ Suma exacta ${money(total)}` : `Escribe un monto menor a ${money(total)}`}</span>
              </div>
            </div>
          )}

          {/* Descuento grande: pide quién autoriza, no bloquea el resto del
              cobro — solo hace falta el nombre para poder confirmar. */}
          {descuentoInfo.esGrande && (
            <div className="flex flex-col gap-2 mt-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30">
              <span className="text-[11px] font-bold tracking-wider text-amber-300 uppercase">
                ⚠ Descuento grande ({Math.round(descuentoInfo.descuentoPct * 100)}% · {money(descuentoInfo.descuentoTotal)}) — ¿quién lo autoriza?
              </span>
              <input type="text" value={autorizadoDescuentoPor}
                onChange={e => setAutorizadoDescuentoPor(e.target.value)}
                placeholder="Nombre de quien autoriza"
                className="h-11 px-3.5 rounded-xl bg-gray-950 border-2 border-amber-500/50 outline-none text-white text-sm" />
            </div>
          )}

          {/* Resumen + confirmar */}
          <div className="flex flex-col gap-2.5 mt-5">
            <div className={`px-4 py-2.5 rounded-xl text-center text-[13px] font-semibold border ${puedeConfirmar ? 'bg-green-500/10 text-green-300 border-green-500/30' : 'bg-red-500/5 text-red-300 border-red-500/30'}`}>
              {puedeConfirmar
                ? (!modalDosMetodos
                    ? (modalMetodo1 === 'Efectivo' ? `Recibes ${money(recibido)} · devuelves ${money(cambio)} de cambio.` : `Cobras ${money(total)} por ${modalMetodo1}.`)
                    : `${money(monto1)} ${modalMetodo1} + ${money(resto)} ${modalMetodo2}${efectivoEnSplit !== null && cambioSplit > 0 ? ` · cambio ${money(cambioSplit)}` : ''}.`)
                : (motivo || 'Completa los datos para cobrar.')}
            </div>
            <button type="button" disabled={!puedeConfirmar || loading}
              onClick={async () => {
                await procesarCobroFinal({
                  metodo1: modalMetodo1,
                  monto1: modalDosMetodos ? monto1 : total,
                  metodo2: modalDosMetodos ? modalMetodo2 : null,
                  monto2: modalDosMetodos ? resto : 0
                })
                setMostrarModalCobro(false)
              }}
              className={`h-15 rounded-2xl font-extrabold text-lg flex items-center justify-center gap-2.5 transition-all ${puedeConfirmar && !loading ? 'bg-gradient-to-b from-green-500 to-green-600 sobre-color shadow-lg shadow-green-500/30' : 'bg-gray-800 text-gray-500 cursor-not-allowed'}`}>
              {loading ? 'Procesando...' : `✅ ${puedeConfirmar ? `Confirmar cobro · ${money(total)}` : 'Confirmar cobro'}`}
            </button>
          </div>

        </div>
      </div>
    )
  }

  const MODOS = {
    modo1: { nombre: 'Encargos',  icono: '📦', desc: 'Entrega de compras que llegaron de USA',
             activo: 'bg-[#c1553a] sobre-color shadow-lg shadow-[#c1553a]/40',  banner: 'bg-[#c1553a]',  borde: 'border-[#c1553a] ring-4 ring-[#c1553a]/15',  texto: 'text-[#dd8a6c]' },
    modo2: { nombre: 'Tienda',    icono: '🏬', desc: 'Venta directa en el mostrador de la tienda',
             activo: 'bg-emerald-600 sobre-color shadow-lg shadow-emerald-600/40', banner: 'bg-emerald-600', borde: 'border-emerald-600 ring-4 ring-emerald-600/15', texto: 'text-emerald-400' },
    modo3: { nombre: 'Domicilio', icono: '🚚', desc: 'Pedido para enviar a domicilio del cliente',
             activo: 'bg-amber-500 sobre-color shadow-lg shadow-amber-500/40',    banner: 'bg-amber-500',   borde: 'border-amber-500 ring-4 ring-amber-500/15',   texto: 'text-amber-400' },
  };

  const METODOS = {
    Efectivo:      { icon:'💵', ring:'border-green-500 bg-green-500/10 shadow-lg shadow-green-500/30',    text:'text-green-400' },
    Transferencia: { icon:'🏦', ring:'border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/30', text:'text-indigo-400' },
    Terminal:      { icon:'💳', ring:'border-purple-500 bg-purple-500/10 shadow-lg shadow-purple-500/30', text:'text-purple-400' },
  };
  const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const chipsDe = (base) => { const c = Math.ceil(base/500)*500; return [...new Set([base, c, c+500, c+1000])].slice(0,4); };

  const total   = totalGeneral;
  const recibido = Number(modalRecibido) || 0;
  const cambio   = recibido - total;

  const monto1  = Math.min(Number(modalMonto1) || 0, total);
  const resto   = total - monto1;
  const efectivoEnSplit = modalMetodo1 === 'Efectivo' ? monto1 : (modalMetodo2 === 'Efectivo' ? resto : null);
  const recSplit = Number(modalRecibidoSplit) || 0;
  const cambioSplit = recSplit - (efectivoEnSplit || 0);

  let puedeConfirmar, motivo = '';
  if (!modalDosMetodos) {
    if (modalMetodo1 === 'Efectivo') { puedeConfirmar = recibido >= total; if (!puedeConfirmar) motivo = 'El efectivo no alcanza (mínimo ' + money(total) + ').'; }
    else puedeConfirmar = true;
  } else {
    puedeConfirmar = monto1 > 0 && monto1 < total && modalMetodo1 !== modalMetodo2;
    if (monto1 <= 0) motivo = 'Escribe el monto del primer método.';
    else if (monto1 >= total) motivo = 'El primer monto debe ser menor al total.';
    else if (efectivoEnSplit !== null && recSplit < efectivoEnSplit) { puedeConfirmar = false; motivo = 'El efectivo no alcanza para su parte.'; }
  }
  // Descuento grande: no se puede confirmar sin decir quién lo autoriza.
  if (puedeConfirmar && descuentoInfo.esGrande && !autorizadoDescuentoPor.trim()) {
    puedeConfirmar = false;
    motivo = 'Este descuento es grande — escribe quién lo autoriza.';
  }

  return (
    <>
      {turnoEstado === 'cargando' && (
        <div style={{ minHeight: '100vh', background: 'var(--fondo)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ color: 'var(--w40)', fontSize: 14 }}>Cargando...</div>
        </div>
      )}
      {turnoEstado === 'sin_turno' && (
        <div style={{ minHeight: '100vh', background: 'var(--fondo)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ maxWidth: 440, width: '100%', textAlign: 'center' }}>
            <div style={{ fontSize: 50, marginBottom: 16 }}>💰</div>
            <div style={{ color: 'var(--tinta)', fontSize: 18, fontWeight: 700, marginBottom: 8 }}>No hay turno activo</div>
            <div style={{ color: 'var(--w40)', fontSize: 13, marginBottom: 24 }}>Abre un turno en caja antes de cobrar.</div>
            <a href="/pos/caja" style={{ display: 'inline-block', background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 12, padding: '11px 24px', color: 'var(--ambar)', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>Abrir turno →</a>
          </div>
        </div>
      )}
      {turnoEstado === 'caja_ocupada' && (
        <div style={{ minHeight: '100vh', background: 'var(--fondo)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ maxWidth: 440, width: '100%', textAlign: 'center' }}>
            <div style={{ fontSize: 50, marginBottom: 16 }}>🔒</div>
            <div style={{ color: 'var(--tinta)', fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Caja ocupada</div>
            <div style={{ color: 'var(--w50)', fontSize: 14, marginBottom: 24 }}>
              <span style={{ color: 'var(--ambar)', fontWeight: 600 }}>{turnoOcupado?.nombre}</span> tiene un turno activo.<br />
              Espera a que cierre su turno para poder cobrar.
            </div>
            <button onClick={() => verificarTurno(colaborador?.id)}
              style={{ background: 'var(--w05)', border: '1px solid var(--w08)', borderRadius: 12, padding: '11px 24px', color: 'var(--w50)', fontSize: 13, cursor: 'pointer' }}>
              Verificar de nuevo
            </button>
          </div>
        </div>
      )}
      {turnoEstado === 'activo' && (
    <div className="min-h-screen bg-gray-950 text-white p-6">

      {/* SECCIÓN DE CABECERA UNIFICADA */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        
        {/* POS header */}
        <div className="flex items-center gap-3.5">
          <div style={{ flex: 'none', width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg,var(--marca-t),var(--marca))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>🛍️</div>
          <div>
            {/* Misma tipografía que el resto del panel (25 / 800 / -0.6). El
                título anterior iba a 0.3em de espaciado y se partía en dos
                renglones, empujando las pestañas fuera de sitio. */}
            <h1 style={{ fontSize: 25, fontWeight: 800, letterSpacing: -0.6, color: 'var(--tinta)', lineHeight: 1.1 }}>Punto de venta</h1>
            <div style={{ fontSize: 12.5, color: 'var(--w40)', marginTop: 3 }}>Admin · {getDiaSemana()} {getMesActual()}</div>
          </div>
        </div>
        <button onClick={() => window.location.href = '/pos/caja'}
          style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 8, padding: '6px 14px', color: 'var(--ambar)', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
          💰 Caja
        </button>
        {/* ========================================================= */}

        {/* CONTROLES DE PESTAÑAS */}
        <div className="grid grid-cols-2 gap-1 rounded-xl w-full sm:w-80 h-fit" style={{ background: 'var(--w05)', border: '1px solid var(--w08)', padding: 4 }}>
          {['modo1', 'modo2'].map((m) => (
            <button key={m} type="button" onClick={() => cambiarDeModoLimpiandoTodo(m)}
              className={`flex items-center justify-center gap-1.5 py-3 text-[13.5px] font-bold rounded-lg transition-all ${modo === m ? MODOS[m].activo : 'text-gray-400 hover:text-white'}`}>
              {MODOS[m].icono} {MODOS[m].nombre}
            </button>
          ))}
        </div>
      </div>

      {mensaje.texto && <div className="max-w-4xl mx-auto p-4 rounded-xl mb-6 text-sm font-semibold text-center bg-green-900/40 text-green-400 border border-green-800">{mensaje.texto}</div>}

      {ticketListo && (
        <div className="max-w-4xl mx-auto p-4 bg-[#4a1b0c]/40 border border-[#6d2a19] rounded-2xl mb-6 flex flex-col sm:flex-row justify-between items-center gap-3">
          <span className="text-xs text-[#dd8a6c] font-medium">
            {envioTicketEstado === 'ok' ? '✅ Ticket enviado por WhatsApp automáticamente.'
              : envioTicketEstado === 'error' ? '⚠️ No se pudo enviar el ticket solo. Puedes intentar de nuevo.'
              : envioTicketEstado === 'enviando' ? 'Enviando el ticket por WhatsApp…'
              : (ticketListo.transaccionId || ticketListo.ticketDeEntrega) ? 'El cobro cerró de forma exitosa.'
              : 'El cobro cerró de forma exitosa. ¿Quieres enviarle el comprobante digital al cliente?'}
          </span>
          {envioTicketEstado !== 'ok' && (envioTicketEstado === 'error' || (!ticketListo.transaccionId && !ticketListo.ticketDeEntrega)) && (
            <button onClick={enviarWhatsApp} disabled={envioTicketEstado === 'enviando'} className="bg-green-700 hover:bg-green-800 sobre-color px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-md transition-all disabled:opacity-60">
              {envioTicketEstado === 'enviando' ? 'Enviando…' : envioTicketEstado === 'error' ? '💬 Reintentar' : '💬 Enviar Ticket por WhatsApp'}
            </button>
          )}
        </div>
      )}

      <div className={(modo === 'modo1' || modo === 'modo2') ? 'max-w-6xl mx-auto grid grid-cols-1 gap-6' : 'max-w-4xl mx-auto grid grid-cols-1 gap-6'}>
        {/* BANNER: EN QUÉ SECCIÓN ESTOY */}
        <div className={`flex items-center gap-3 rounded-xl px-4 py-3 mb-6 ${MODOS[modo].banner}`}>
          <span className="text-2xl">{MODOS[modo].icono}</span>
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] font-bold tracking-widest sobre-color-suave uppercase">Estás en</span>
            <span className="text-lg font-extrabold sobre-color">{MODOS[modo].nombre}</span>
          </div>
          <span className="ml-auto text-xs font-medium sobre-color-suave text-right max-w-[240px]">{MODOS[modo].desc}</span>
        </div>

        {/* Transferencias que el cliente ya mandó y no se han aplicado. Solo
            el dueño las ve (lo decide el servidor). Al aplicar una se vuelve
            a cargar el cliente y el anticipo ya sale descontado. */}
        {modo === 'modo1' && clienteSeleccionado && (
          <TransferenciasPorAplicar
            clienteId={clienteSeleccionado.id}
            nombreCliente={clienteSeleccionado.nombre}
            entregas={bloquesEntregas.filter(b => !b.bloqueada).map(b => {
              const subtotal = b.pedidos.reduce((acc, p) => acc + (Number(p.precio_venta) || 0), 0);
              const anticipos = listaAnticipos.filter(a => a.entrega_id === b.entrega.id).reduce((acc, a) => acc + Number(a.monto || 0), 0);
              const f = b.entrega.fecha_entrega ? new Date(b.entrega.fecha_entrega + 'T12:00:00') : null;
              return {
                id: b.entrega.id,
                etiqueta: f ? `del ${f.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}` : '',
                pendiente: Math.max(0, subtotal - anticipos),
              };
            })}
            onAplicado={() => seleccionarClienteEncargo(clienteSeleccionado)}
          />
        )}

        {modo === 'modo1' && (
          <EncargosEntrega
            clienteSeleccionado={clienteSeleccionado}
            onCambiarCliente={limpiarClienteEncargo}
            busquedaCliente={busquedaCliente}
            setBusquedaCliente={setBusquedaCliente}
            clientesFiltrados={clientesFiltrados}
            onSeleccionarCliente={seleccionarClienteEncargo}
            bloquesEntregas={bloquesEntregas}
            productosSeleccionados={productosSeleccionados}
            setProductosSeleccionados={setProductosSeleccionados}
            listaAnticipos={listaAnticipos}
            productos={todosProductos}
            cart={carritoEncargoTienda}
            setCart={setCarritoEncargoTienda}
            sumaEncargosTotalNeto={sumaEncargosTotalNeto}
            desgloseTicketEncargos={desgloseTicketEncargos}
            pedidosMercadito={pedidosMercaditoCliente}
            mercaditoSeleccionado={mercaditoSeleccionado}
            setMercaditoSeleccionado={setMercaditoSeleccionado}
            sumaMercaditoSeleccionado={sumaMercaditoSeleccionado}
            loading={loading}
            onCobrar={() => {
              if (!clienteSeleccionado) return;
              if (totalGeneral === 0 && !descuentoInfo.esGrande) {
                procesarCobroFinal({ metodo1: null, monto1: 0, metodo2: null, monto2: 0 });
                return;
              }
              setModalRecibido('');
              setModalMonto1('');
              setModalDosMetodos(false);
              setMostrarModalCobro(true);
            }}
          />
        )}

        {modo === 'modo2' && (
          <TiendaTienda
            productos={todosProductos}
            cart={carritoVentaTienda}
            setCart={setCarritoVentaTienda}
            descuentoVenta={descuentoVentaTienda}
            setDescuentoVenta={setDescuentoVentaTienda}
            vendedorTienda={colaborador}
            setVendedorTienda={() => {}}
            vendedores={[]}
            colaborador={colaborador}
            todosClientes={todosClientes}
            clienteTienda={clienteTienda}
            setClienteTienda={setClienteTienda}
            loading={loading}
            onCobrar={() => {
              if (carritoVentaTienda.length === 0) return;
              if (totalesVentaTienda.total === 0 && !descuentoInfo.esGrande) {
                procesarCobroFinal({ metodo1: null, monto1: 0, metodo2: null, monto2: 0 });
                return;
              }
              setModalRecibido('');
              setModalMonto1('');
              setModalDosMetodos(false);
              setMostrarModalCobro(true);
            }}
          />
        )}

      </div>
    </div>
      )}
    {renderModalCobroPOS()}
    {turnoEstado === 'activo' && (
      <PantallaClienteEnlace
        estado={armarEstadoPantalla({
          modo, clienteSeleccionado, clienteTienda, bloquesEntregas, productosSeleccionados, listaAnticipos,
          pedidosMercaditoCliente, mercaditoSeleccionado, carritoEncargoTienda, carritoVentaTienda, descuentoVentaTienda,
          totalGeneral,
          cobrando: mostrarModalCobro,
          recibido: (mostrarModalCobro && !modalDosMetodos && modalMetodo1 === 'Efectivo') ? (Number(modalRecibido) || 0) : 0,
          gracias: mensaje.tipo === 'exito',
        })}
      />
    )}
    </>
  );
}
// rebuild viernes, 29 de mayo de 2026, 23:49:57 MST
