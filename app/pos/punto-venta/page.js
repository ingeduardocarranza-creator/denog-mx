'use client';

import { useState, useEffect } from 'react';
import TiendaTienda from '../../components/pos/TiendaTienda';
import EncargosEntrega from '../../components/pos/EncargosEntrega';
import VentanaCobro from '../../components/pos/VentanaCobro';
import CobroListo, { armarCobroListo } from '../../components/pos/CobroListo';
import { prepararSonido } from '../../../lib/pos/sonidoCobro';
import EncabezadoPos, { AvisosPos, SeccionPos } from '../../components/pos/EncabezadoPos';
import { calcularCuentaEntrega, indicePrimerBloqueCobrable } from '../../../lib/pos/cuentaEntrega';
import { calcularTotalesCarrito, evaluarDescuento } from '../../../lib/pos/tiendaUtils';
import { AvisoPedidos, useReservas, VentanaReserva } from '../../components/pos/Reservas';
import AvisoRetiro from '../../components/caja/AvisoRetiro';
import PantallaClienteEnlace from '../../components/pos/PantallaClienteEnlace';
import { armarEstadoPantalla } from '../../../lib/pantallaCliente/estado';
import { useLectorCliente } from '../../../lib/pos/lectorCliente';
import PorRecoger, { AvisoRecogida, YaPreparado } from '../../components/pos/PorRecoger';
import { pedir, useRecogidas } from '../../../lib/recogidas/useRecogidas';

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

  const [turnoEstado, setTurnoEstado] = useState('cargando')
  const [turnoInfo, setTurnoInfo] = useState(null)
  const [turnoOcupado, setTurnoOcupado] = useState(null)
  const [colaborador, setColaborador] = useState(null)
  const [horaActual, setHoraActual] = useState('')
  const [vendedorTienda, setVendedorTienda] = useState(null)
  const [vendedores, setVendedores] = useState([])
  const [ventaPropia, setVentaPropia] = useState(false)

  const [modo, setModo] = useState('modo1');
  const [loading, setLoading] = useState(false);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
  const [ticketListo, setTicketListo] = useState(null);
  const [cobroListo, setCobroListo] = useState(null);
  const [envioTicketEstado, setEnvioTicketEstado] = useState(null); // null | 'enviando' | 'ok' | 'error'
  const [todosClientes, setTodosClientes] = useState([]);
  const [todosProductos, setTodosProductos] = useState([]);
  const reservas = useReservas(todosProductos);
  const [todasEntregas, setTodasEntregas] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  // Id del cliente que mostró su código; si se buscó por nombre no coincide.
  const [clienteConCodigo, setClienteConCodigo] = useState(null);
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
  const [recibidoCobro, setRecibidoCobro] = useState(0);

  useEffect(() => {
    const datos = localStorage.getItem('cliente')
    if (datos) {
      const c = JSON.parse(datos)
      setColaborador(c)
      setVendedorTienda(c)
      verificarTurno(c.id)
    } else {
      setTurnoEstado('sin_turno')
    }
    const intervalo = setInterval(() => {
      setHoraActual(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true }))
    }, 1000)
    setHoraActual(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true }))
    return () => clearInterval(intervalo)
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
        setTurnoInfo(mov)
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

  const getTiempoTurno = () => {
    if (!turnoInfo?.creado_en) return ''
    const minutos = Math.floor((new Date() - new Date(turnoInfo.creado_en)) / 60000)
    const horas = Math.floor(minutos / 60)
    const mins = minutos % 60
    return horas > 0 ? `${horas}h ${mins}m` : `${mins}m`
  }

  const iniciales = colaborador?.nombre?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'CO'

  useEffect(() => {
    Promise.all([
      fetch('/api/clientes/listar').then(r => r.json()),
      fetch('/api/productos?stock=true').then(r => r.json()),
      fetch('/api/entregas').then(r => r.json()),
    ]).then(([clRes, prRes, enRes]) => {
      const clientes = clRes.clientes || [];
      setTodosClientes(clientes);
      setTodosProductos(prRes.productos || []);
      setTodasEntregas(enRes.entregas || []);
      setVendedores(clientes.filter(c => c.rol === 'admin' || c.rol === 'vendedor'));
    });
  }, []);

  // Clientes que avisaron que vienen por su pedido (pestaña "Por recoger").
  const recogidas = useRecogidas(turnoEstado === 'activo');
  const [verRecogida, setVerRecogida] = useState(null);
  const [clienteConPermiso, setClienteConPermiso] = useState(null);
  const [noEncontradas, setNoEncontradas] = useState([]);
  const recogidaCliente = clienteSeleccionado ? recogidas.lista.find((r) => r.cliente_id === clienteSeleccionado.id) : null;
  const irAPreparar = (id) => { cambiarDeModoLimpiandoTodo('modo3'); setVerRecogida(id); };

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
    setMensaje({ tipo: '', texto: '' });
    setTicketListo(null);
  };

  const limpiarClienteEncargo = () => {
    setClienteConCodigo(null);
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
    // Lo que no apareció al preparar entra sin seleccionar: no se cobra.
    const noAparecio = recogidas.lista.find((r) => r.cliente_id === cliente.id)?.noEncontrados || [];
    setNoEncontradas(noAparecio);
    setClienteSeleccionado(cliente);
    setBusquedaCliente('');
    setCarritoEncargoTienda([]);
    setTicketListo(null);

    const res = await fetch(`/api/punto-venta/cliente?cliente_id=${cliente.id}`).then(r => r.json());
    const historialPedidos = res.pedidos || [];
    const pedidosMercaditoConSaldo = res.mercadito || [];
    const pagos = res.anticipos || [];

    setListaAnticipos(pagos);
    const totalAnticipos = pagos.reduce((acc, p) => acc + Number(p.monto), 0);
    setAnticiposDisponibles(totalAnticipos);

    setPedidosMercaditoCliente(pedidosMercaditoConSaldo);
    const seleccionMercaditoInicial = {};
    pedidosMercaditoConSaldo.forEach((pm) => { seleccionMercaditoInicial[pm.id] = !noAparecio.includes(pm.id); });
    setMercaditoSeleccionado(seleccionMercaditoInicial);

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
        bloques.push({ entrega: datosEntrega, pedidos: pedidosDeEstaEntrega, atrasada, bloqueada: datosEntrega.estado !== 'en_tienda' });
      }
    });

    bloques.sort((a, b) => new Date(a.entrega.fecha_entrega) - new Date(b.entrega.fecha_entrega));
    setBloquesEntregas(bloques);
    // Lo que todavía no está en tienda arranca sin palomear y no se puede
    // palomear: no debe poder entrar a un cobro ni por descuido.
    const entregasBloqueadas = new Set(bloques.filter(b => b.bloqueada).map(b => b.entrega.id));
    const seleccionInicial = {};
    historialPedidos.forEach(p => { seleccionInicial[p.id] = !entregasBloqueadas.has(p.entrega_id) && !noAparecio.includes(p.id); });
    setProductosSeleccionados(seleccionInicial);
  };

  // La pistola del mostrador escribe como teclado. Con el QR del estado de
  // cuenta se elige al cliente solo, esté donde esté el cursor.
  useLectorCliente({
    clientes: todosClientes,
    texto: busquedaCliente,
    activo: turnoEstado === 'activo' && !mostrarModalCobro && !loading,
    onCliente: (cliente) => {
      // Escanear al siguiente cliente también cierra la pantalla de cobro listo.
      if (cobroListo) siguienteCliente();
      const avisoQueVenia = recogidas.lista.some((r) => r.cliente_id === cliente.id);
      if (modo === 'modo2' && !(avisoQueVenia && carritoVentaTienda.length === 0)) { setClienteTienda(cliente); return; }
      if (modo !== 'modo1') cambiarDeModoLimpiandoTodo('modo1');
      setClienteConPermiso(null);
      setClienteConCodigo(cliente.id);
      // Volver a escanear al mismo cliente no debe borrar lo que ya lleva.
      if (cliente.id !== clienteSeleccionado?.id) seleccionarClienteEncargo(cliente);
    },
    onPase: async (codigo) => {
      setBusquedaCliente('');
      const d = await pedir(`/api/recogidas?pase=${codigo}`);
      const cliente = d.ok && todosClientes.find((c) => c.id === d.cliente_id);
      if (!cliente) { setMensaje({ tipo: 'error', texto: d.mensaje || 'Ese permiso no se pudo leer. Vuelve a escanearlo.' }); return; }
      if (cobroListo) siguienteCliente();
      if (modo !== 'modo1') cambiarDeModoLimpiandoTodo('modo1');
      setMensaje({ tipo: '', texto: '' });
      setClienteConCodigo(cliente.id);
      setClienteConPermiso(cliente.id);
      if (cliente.id !== clienteSeleccionado?.id || modo !== 'modo1') seleccionarClienteEncargo(cliente);
    },
  });

  // Desde Pedidos del Mercadito se llega con el cliente ya elegido (?cliente=id).
  useEffect(() => {
    if (turnoEstado !== 'activo' || !todosClientes.length) return;
    const id = new URLSearchParams(window.location.search).get('cliente');
    if (!id) return;
    window.history.replaceState(null, '', window.location.pathname);
    const cliente = todosClientes.find((c) => c.id === id);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cliente) seleccionarClienteEncargo(cliente);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnoEstado, todosClientes]);

  let desgloseTicketEncargos = [];
  let sumaEncargosTotalNeto = 0;

  // Lo que falta por cobrar de una entrega es la cuenta COMPLETA de esa
  // entrega, no solo lo que se esta entregando en este momento:
  //
  //   (lo que ya se llevo + lo que se lleva ahora) - todo lo que ya abono
  //
  // `ya_entregado` y `pagado` vienen de /api/punto-venta/cliente y son la misma
  // cuenta que hace el servidor al cobrar. Si aqui se restaran los anticipos
  // por separado, una entrega cobrada en dos vueltas los descontaria dos veces.
  bloquesEntregas.forEach((b, idx) => {
    let subtotalArticulos = 0;
    b.pedidos.forEach(p => { if (productosSeleccionados[p.id]) subtotalArticulos += Number(p.precio_venta) || 0; });
    // Los anticipos sin entrega se ofrecen al primer bloque cobrable, igual que en el servidor.
    const generales = (!b.bloqueada && idx === indicePrimerBloqueCobrable(bloquesEntregas))
      ? listaAnticipos.filter(a => !a.entrega_id).reduce((acc, a) => acc + Number(a.monto), 0)
      : 0;
    const cuenta = calcularCuentaEntrega({ entrega: b.entrega, subtotalArticulos, generales });
    const subtotalNetoEntrega = cuenta.neto;
    const descuento = cuenta.descuentoAhora;
    if (subtotalArticulos > 0 || descuento > 0) {
      desgloseTicketEncargos.push({ fecha: b.entrega.fecha_entrega, montoNeto: subtotalNetoEntrega });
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
  const procesarCobroFinal = async (pago) => {
    const { metodo1: m1, monto1, metodo2: m2, monto2 } = pago;
    prepararSonido();
    setLoading(true);
    setMensaje({ tipo: '', texto: '' });

    let textoArticulos = '';
    if (modo === 'modo1') {
      bloquesEntregas.forEach(b => {
        b.pedidos.forEach(p => { if (productosSeleccionados[p.id]) textoArticulos += `• ${p.descripcion}\n`; });
      });
      carritoEncargoTienda.forEach(linea => { textoArticulos += `• ${linea.nombre} (x${linea.cantidad})\n`; });
    }
    if (modo === 'modo2') {
      carritoVentaTienda.forEach(linea => { textoArticulos += `• ${linea.nombre} (x${linea.cantidad})\n`; });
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
          vendedorTiendaId: vendedorTienda?.id ?? null,
          autorizadoDescuentoPor,
          noEncontradas,
          ventaPropia,
        }),
      });

      const resultado = await res.json();
      // Entre que se armó la venta y se cobró, alguien pidió la pieza en línea.
      if (resultado.reserva) {
        const { producto_id, producto, tipo } = resultado.reserva;
        const ceder = (c) => c.map((l) => (String(l.productoId) === String(producto_id) ? { ...l, cede: true } : l));
        reservas.preguntar({
          reserva: resultado.reserva,
          producto: reservas.productos.find((p) => String(p.id) === String(producto_id)) || { id: producto_id, nombre: producto },
          seguir: () => { if (tipo === 'pedido') { setCarritoEncargoTienda(ceder); setCarritoVentaTienda(ceder); } },
        });
        setMensaje({ tipo: 'error', texto: 'Todavía no se cobra: decide primero la pieza pedida en línea.' });
        return;
      }
      if (!resultado.ok) throw new Error(resultado.mensaje || 'Error al cobrar');
      setVentaPropia(false);
      setVendedorTienda(colaborador);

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
      setCobroListo(armarCobroListo({
        modo,
        cliente: modo === 'modo1' ? clienteSeleccionado : clienteTienda,
        total: totalGeneral,
        pago,
        bloques: bloquesEntregas,
        seleccionados: productosSeleccionados,
        mercadito: pedidosMercaditoCliente,
        mercaditoSeleccionado,
        carrito: modo === 'modo1' ? carritoEncargoTienda : carritoVentaTienda,
      }));

      // En segundo plano: si falla, el cobro ya quedó y la venta sí se limpia.
      fetch('/api/productos?stock=true').then(r => r.json())
        .then(prRes => { if (prRes.productos) setTodosProductos(prRes.productos); reservas.leer(); })
        .catch(() => {});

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
      recogidas.cargar();
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err?.message || 'Error de conexión.' });
    } finally {
      setLoading(false);
    }
  };

  const siguienteCliente = () => {
    // Si el ticket falló o sigue en camino, el aviso se queda en la pantalla.
    if (envioTicketEstado === 'ok' || !cobroListo?.nombre) setTicketListo(null);
    setCobroListo(null);
    setMensaje({ tipo: '', texto: '' });
  };

  // El ticket real (folio + imagen con lo que se llevó y lo que pagó) se manda
  // solo, sin que el cajero tenga que darle click a nada: sube el PNG y lo
  // manda como mensaje libre si el cliente escribió hoy, o con la plantilla
  // aprobada si no. El efecto de abajo lo dispara en cuanto el cobro cierra.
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
  const enviarWhatsApp = async () => {
    if (!ticketListo) return;

    if (!ticketListo.transaccionId && !ticketListo.ticketDeEntrega) {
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
      const url = `https://api.whatsapp.com/send?phone=${numFinal || ''}&text=${encodeURIComponent(ticketListo.mensajeWhatsapp)}`;
      window.open(url, '_blank');
      return;
    }

    await enviarTicketReal(ticketListo);
  };

  const clientesFiltrados = busquedaCliente ? todosClientes.filter(c => {
    const n = c.nombre?.toLowerCase().includes(busquedaCliente.toLowerCase());
    const t = c.telefono ? c.telefono.includes(busquedaCliente) : false;
    return n || t;
  }) : [];

  const renderModalCobroPOS = () => mostrarModalCobro && (
    <VentanaCobro
      sobre={modo === 'modo1' ? 'Cobro de encargo' : 'Cobro de tienda'}
      nombre={(modo === 'modo1' ? clienteSeleccionado : clienteTienda)?.nombre || 'Venta de tienda'}
      total={totalGeneral}
      descuento={descuentoInfo}
      autoriza={autorizadoDescuentoPor}
      setAutoriza={setAutorizadoDescuentoPor}
      loading={loading}
      onRecibido={setRecibidoCobro}
      onCerrar={() => setMostrarModalCobro(false)}
      onConfirmar={async (pago) => { await procesarCobroFinal(pago); setMostrarModalCobro(false); }}
    />
  );

  return (
    <>
    <div className="min-h-screen bg-gray-950 text-white">

      {turnoEstado === 'cargando' && (
        <div className="pv pv-centro">
          <div style={{ color: 'var(--w40)', fontSize: 14 }}>Cargando...</div>
        </div>
      )}

      {turnoEstado === 'sin_turno' && (
        <div className="pv pv-centro">
          <div className="pv-vidrio" style={{ maxWidth: 440, width: '100%', padding: 24 }}>
            <div style={{ background: 'var(--w03)', border: '1px solid var(--w07)', borderRadius: 18, padding: '20px 24px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(193,85,58,0.2)', border: '2px solid rgba(193,85,58,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, color: 'var(--marca)', fontWeight: 700, flexShrink: 0 }}>{iniciales}</div>
              <div>
                <div style={{ color: 'var(--w40)', fontSize: 11 }}>Bienvenido 👋</div>
                <div style={{ color: 'var(--tinta)', fontSize: 17, fontWeight: 700 }}>{colaborador?.nombre}</div>
                <div style={{ color: 'var(--w30)', fontSize: 10, marginTop: 2 }}>{getDiaSemana()} {getMesActual()} · {horaActual}</div>
              </div>
            </div>
            <div style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)', borderRadius: 14, padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ color: 'var(--ambar-t)', fontSize: 14, fontWeight: 600, marginBottom: 4 }}>💰 No has abierto tu turno</div>
                <div style={{ color: 'rgba(245,158,11,0.5)', fontSize: 12 }}>Abre la caja antes de empezar a cobrar</div>
              </div>
              <button onClick={() => window.location.href = '/pos/caja'}
                style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 10, padding: '10px 16px', color: 'var(--ambar-t)', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                Abrir turno →
              </button>
            </div>
            <div style={{ textAlign: 'center' }}>
              <button
                onClick={() => { localStorage.removeItem('colaborador'); window.location.href = '/' }}
                style={{ background: 'transparent', border: 'none', color: 'var(--w35)', fontSize: '13px', padding: '8px', cursor: 'pointer', marginTop: '12px' }}
              >
                🚪 Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}

      {turnoEstado === 'cerrado' && (
  <div className="pv pv-centro">
    <div className="pv-vidrio" style={{ maxWidth: 440, width: '100%', textAlign: 'center', padding: 32 }}>
      <div style={{ fontSize: 50, marginBottom: 16 }}>✅</div>
      <div style={{ color: 'var(--tinta)', fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Turno cerrado</div>
      <div style={{ color: 'var(--w40)', fontSize: 13, marginBottom: 24 }}>Hasta luego, {colaborador?.nombre?.split(' ')[0]}</div>
      <button onClick={() => { localStorage.removeItem('cliente'); window.location.href = '/' }}
        style={{ width: '100%', background: 'var(--w05)', border: '1px solid var(--w08)', borderRadius: 12, padding: '11px 24px', color: 'var(--w50)', fontSize: 13, cursor: 'pointer', marginBottom: 8 }}>
        Cerrar sesión
      </button>
      <button onClick={() => window.location.href = '/pos/caja?nuevo=true'}
        style={{ width: '100%', background: 'rgba(193,85,58,0.08)', border: '1px solid rgba(193,85,58,0.15)', borderRadius: 12, padding: '11px 24px', color: 'var(--marca)', fontSize: 13, cursor: 'pointer' }}>
        🔓 Abrir nuevo turno
      </button>
    </div>
  </div>
)}

      {turnoEstado === 'caja_ocupada' && (
        <div className="pv pv-centro">
          <div className="pv-vidrio" style={{ maxWidth: 440, width: '100%', textAlign: 'center', padding: 32 }}>
            <div style={{ fontSize: 50, marginBottom: 16 }}>🔒</div>
            <div style={{ color: 'var(--tinta)', fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Caja ocupada</div>
            <div style={{ color: 'var(--w50)', fontSize: 14, marginBottom: 24 }}>
              <span style={{ color: 'var(--ambar-t)', fontWeight: 600 }}>{turnoOcupado?.nombre}</span> tiene un turno activo.<br />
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
        <div className="pv">
          <div className="pv-marco">
            <EncabezadoPos modo={modo} modos={['modo1', 'modo2', 'modo3']} porRecoger={recogidas.pendientes} onModo={cambiarDeModoLimpiandoTodo}
              quien={colaborador?.nombre?.split(' ')[0] || 'Colaborador'}
              detalle={`Turno abierto ${getTiempoTurno()}`}
              onSalir={async () => { await fetch('/api/auth/logout', { method: 'POST' }); localStorage.removeItem('cliente'); window.location.href = '/' }} />

            <AvisoRetiro ocupado={mostrarModalCobro || !!cobroListo} />
            <AvisoPedidos pendientes={reservas.pendientes} />

            {recogidas.nuevo && modo !== 'modo3' && !clienteSeleccionado && !cobroListo && <AvisoRecogida r={recogidas.nuevo} onPreparar={() => irAPreparar(recogidas.nuevo.id)} />}
            {!cobroListo && <AvisosPos mensaje={mensaje} ticketListo={ticketListo} envio={envioTicketEstado} onEnviar={enviarWhatsApp} />}

            <SeccionPos modo={modo}>
            {modo === 'modo1' && (
              <EncargosEntrega
                clienteSeleccionado={clienteSeleccionado}
                onCambiarCliente={limpiarClienteEncargo}
                conCodigo={!!clienteSeleccionado && clienteConCodigo === clienteSeleccionado.id}
                busquedaCliente={busquedaCliente}
                setBusquedaCliente={setBusquedaCliente}
                clientesFiltrados={clientesFiltrados}
                onSeleccionarCliente={(c) => { setClienteConCodigo(null); setClienteConPermiso(null); seleccionarClienteEncargo(c); }}
                bloquesEntregas={bloquesEntregas}
                productosSeleccionados={productosSeleccionados}
                setProductosSeleccionados={setProductosSeleccionados}
                listaAnticipos={listaAnticipos}
                productos={reservas.productos}
                onReserva={reservas.preguntar}
                cart={carritoEncargoTienda}
                setCart={setCarritoEncargoTienda}
                sumaEncargosTotalNeto={sumaEncargosTotalNeto}
                    pedidosMercadito={pedidosMercaditoCliente}
                mercaditoSeleccionado={mercaditoSeleccionado}
                setMercaditoSeleccionado={setMercaditoSeleccionado}
                sumaMercaditoSeleccionado={sumaMercaditoSeleccionado}
                loading={loading}
                conPermiso={!!clienteSeleccionado && clienteConPermiso === clienteSeleccionado.id}
                avisoPreparado={clienteSeleccionado && <YaPreparado key={clienteSeleccionado.id} r={recogidaCliente} clienteId={clienteSeleccionado.id} onVer={() => irAPreparar(recogidaCliente.id)} />}
                noEncontradas={noEncontradas}
                setNoEncontradas={setNoEncontradas}
                onCobrar={() => {
                  if (!clienteSeleccionado) return;
                  if (totalGeneral === 0 && !descuentoInfo.esGrande) {
                    procesarCobroFinal({ metodo1: null, monto1: 0, metodo2: null, monto2: 0 });
                    return;
                  }
                  setMostrarModalCobro(true);
                }}
              />
            )}

            {modo === 'modo3' && <PorRecoger lista={recogidas.lista} cargar={recogidas.cargar} clientes={todosClientes} elegida={verRecogida} onElegir={setVerRecogida} />}

            {modo === 'modo2' && (
              <TiendaTienda
                productos={reservas.productos}
                onReserva={reservas.preguntar}
                cart={carritoVentaTienda}
                setCart={setCarritoVentaTienda}
                descuentoVenta={descuentoVentaTienda}
                setDescuentoVenta={setDescuentoVentaTienda}
                vendedorTienda={vendedorTienda}
                setVendedorTienda={setVendedorTienda}
                vendedores={vendedores}
                ventaPropia={ventaPropia}
                setVentaPropia={setVentaPropia}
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
                  setMostrarModalCobro(true);
                }}
              />
            )}

            </SeccionPos>
          </div>
        </div>
      )}
    </div>

    {renderModalCobroPOS()}
    <VentanaReserva reservas={reservas} esAdmin={colaborador?.rol === 'admin'} />
    {cobroListo && (
      <CobroListo venta={cobroListo} envio={envioTicketEstado} puedeEnviar={!!ticketListo} onEnviar={enviarWhatsApp} onSiguiente={siguienteCliente} />
    )}
    {turnoEstado === 'activo' && (
      <PantallaClienteEnlace
        estado={armarEstadoPantalla({
          modo: modo === 'modo3' ? 'modo1' : modo, clienteSeleccionado, clienteTienda, bloquesEntregas, productosSeleccionados, listaAnticipos,
          pedidosMercaditoCliente, mercaditoSeleccionado, carritoEncargoTienda, carritoVentaTienda, descuentoVentaTienda,
          totalGeneral,
          cobrando: mostrarModalCobro,
          recibido: mostrarModalCobro ? recibidoCobro : 0,
          gracias: mensaje.tipo === 'exito',
        })}
      />
    )}
    </>
  );
}