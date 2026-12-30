'use client';

import { useState, useEffect } from 'react';
import TiendaTienda from '../../components/pos/TiendaTienda';
import SelectorCliente from '../../components/domicilios/SelectorCliente'
import EntregaCard from '../../components/domicilios/EntregaCard'
import ListaPreparacion from '../../components/domicilios/ListaPreparacion'
import ResumenDomicilio from '../../components/domicilios/ResumenDomicilio'
import CamposRutaDomicilio from '../../components/domicilios/CamposRutaDomicilio';
import EncargosEntrega from '../../components/pos/EncargosEntrega';
import VentanaCobro, { CabezaCobro, Cambio, CampoDinero, Metodos, Ventana } from '../../components/pos/VentanaCobro';
import EncabezadoPos, { AvisosPos, SeccionPos } from '../../components/pos/EncabezadoPos';
import { calcularCuentaEntrega, indicePrimerBloqueCobrable } from '../../../lib/pos/cuentaEntrega';
import { calcularTotalesCarrito, evaluarDescuento } from '../../../lib/pos/tiendaUtils';
import PantallaClienteEnlace from '../../components/pos/PantallaClienteEnlace';
import { armarEstadoPantalla } from '../../../lib/pantallaCliente/estado';
import { useLectorCliente } from '../../../lib/pos/lectorCliente';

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

// Marca como entregado lo de una entrega y AVISA si el servidor se negó.
// Antes la respuesta se ignoraba: si se negaba (p. ej. por saldo), el
// domicilio quedaba "entregado" pero sus pedidos no, y el ticket de entrega
// salía con menos artículos de los que el cliente recibió.
async function marcarEntregaEntregada(cliente_id, entrega_id) {
  try {
    const res = await fetch('/api/pedidos/actualizar-estado', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cliente_id, entrega_id, estado: 'Entregado' })
    })
    const dat = await res.json().catch(() => null)
    return dat?.ok ? null : (dat?.mensaje || 'No se pudo marcar como entregado.')
  } catch {
    return 'No se pudo marcar como entregado (sin conexión).'
  }
}

// Posición actual del celular, rápido (máx. ~4 s). Si no hay permiso o tarda,
// regresa null y el servidor usa una hora aproximada sin ubicación.
const posicionRapida = () => new Promise((resolve) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null)
  navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    () => resolve(null),
    { enableHighAccuracy: true, maximumAge: 60000, timeout: 4000 }
  )
})

export default function PuntoDeVenta() {

  const [turnoEstado, setTurnoEstado] = useState('cargando')
  const [turnoInfo, setTurnoInfo] = useState(null)
  const [turnoOcupado, setTurnoOcupado] = useState(null)
  const [colaborador, setColaborador] = useState(null)
  const [retiroPendiente, setRetiroPendiente] = useState(null)
  const [horaActual, setHoraActual] = useState('')
  const [confirmandoRetiro, setConfirmandoRetiro] = useState(false)
  const [vendedorTienda, setVendedorTienda] = useState(null)
  const [vendedores, setVendedores] = useState([])
  const [ventaPropia, setVentaPropia] = useState(false)

  const [modo, setModo] = useState('modo1');
  const [domicilios, setDomicilios] = useState([])
  const [cargandoDomicilios, setCargandoDomicilios] = useState(false)
  const [cobrandoDomicilio, setCobrandoDomicilio] = useState(null)
  const [pagoDomicilio, setPagoDomicilio] = useState({ metodo1: 'Efectivo', monto1: '', recibido1: '', metodo2: 'Transferencia', mostrar2: false, recibido2: '' })
  const [domiciliosBadge, setDomiciliosBadge] = useState(0)
  const [mostrarFormDom, setMostrarFormDom] = useState(false)
  const [formNuevo, setFormNuevo] = useState({ cliente_id: '', direccion: '', colonia: '', referencias: '', celular_contacto: '', celular_contacto_adicional: '', fecha_preferida: '', horario: '', notas: '', entre_calles: '', recibe_nombre: '', instrucciones_acceso: '', hora_exacta: '', direccion_id: '', lat: '', lng: '', lat_ok: '', codigo_postal: '' })
  // Direcciones guardadas del cliente elegido -- mismo criterio que
  // app/admin/domicilios/page.js, para que las dos pantallas de agendar un
  // domicilio se vean y se comporten igual ("no debe ser diferente").
  const [direccionesClienteDom, setDireccionesClienteDom] = useState([])
  const [direccionSeleccionadaIdDom, setDireccionSeleccionadaIdDom] = useState(null)
  const [entregasSeleccionadasDom, setEntregasSeleccionadasDom] = useState([])
  const [pedidosClienteDom, setPedidosClienteDom] = useState([])
  const [anticiposClienteDom, setAnticiposClienteDom] = useState([])
  const [guardandoDom, setGuardandoDom] = useState(false)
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

  useEffect(() => {
    if (turnoEstado === 'activo') {
      verificarRetiroPendiente()
      const intervalo = setInterval(verificarRetiroPendiente, 10000)
      return () => clearInterval(intervalo)
    }
  }, [turnoEstado])

  useEffect(() => {
    if (turnoEstado === 'activo') {
      cargarDomicilios()
      const intervalo = setInterval(cargarDomicilios, 60000)
      return () => clearInterval(intervalo)
    }
  }, [turnoEstado])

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

  const verificarRetiroPendiente = async () => {
    const res = await fetch('/api/retiros?estado=pendiente')
    const data = await res.json()
    if (data.ok && data.retiros?.length > 0) setRetiroPendiente(data.retiros[0])
    else setRetiroPendiente(null)
  }

  const confirmarRetiro = async () => {
    if (!retiroPendiente) return
    setConfirmandoRetiro(true)
    await fetch('/api/retiros/confirmar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: retiroPendiente.id })
    })
    setConfirmandoRetiro(false)
    setRetiroPendiente(null)
  }

  const HORARIOS_SEMANA = ['10:00am - 1:30pm', '3:00pm - 7:00pm']
  const HORARIOS_SABADO = ['10:00am - 1:00pm', '2:00pm - 5:00pm']
const horariosDelDia = (f) => {
    if (!f) return []
    const dia = new Date(f + 'T12:00:00').getDay()
    if (dia === 0) return []
    if (dia === 6) return ['10:00am - 1:00pm', '2:00pm - 5:00pm']
    return ['10:00am - 1:30pm', '3:00pm - 7:00pm']
  }

  const cargarPedidosClienteDom = async (cliente_id) => {
    if (!cliente_id) { setPedidosClienteDom([]); setAnticiposClienteDom([]); return }
    const [pedsRes, antRes] = await Promise.all([
      fetch(`/api/cliente/pedidos?cliente_id=${cliente_id}`).then(r => r.json()),
      fetch(`/api/anticipos?cliente_id=${cliente_id}`).then(r => r.json())
    ])
    if (pedsRes.ok) setPedidosClienteDom(pedsRes.pedidos.filter(p => p.estado?.toLowerCase() !== 'entregado'))
    if (antRes.ok) setAnticiposClienteDom(antRes.anticipos || [])
  }

  const toggleEntregaDom = (entrega, index, entregasClienteDom) => {
    const yaSelec = entregasSeleccionadasDom.find(e => e.fecha === entrega.fecha)
    if (yaSelec) {
      setEntregasSeleccionadasDom(entregasSeleccionadasDom.filter(e => e.fecha !== entrega.fecha))
    } else {
      const primeraNoSelec = entregasClienteDom.findIndex(e => !entregasSeleccionadasDom.find(s => s.fecha === e.fecha))
      if (index > primeraNoSelec) return
      setEntregasSeleccionadasDom([...entregasSeleccionadasDom, entrega])
    }
  }

  const cargarDireccionesClienteDom = async (cliente_id) => {
    if (!cliente_id) { setDireccionesClienteDom([]); return }
    const res = await fetch(`/api/clientes/direcciones?cliente_id=${cliente_id}`).then(r => r.json())
    const dirs = res.ok ? (res.direcciones || []) : []
    setDireccionesClienteDom(dirs)
    if (dirs.length > 0) elegirDireccionGuardadaDom(dirs[0])
    else elegirDireccionNuevaDom()
  }

  const elegirDireccionGuardadaDom = (d) => {
    setDireccionSeleccionadaIdDom(d.id)
    setFormNuevo(f => ({
      ...f,
      direccion: d.direccion || '', colonia: d.colonia || '', referencias: d.referencias || '',
      celular_contacto: d.celular_contacto || f.celular_contacto,
      entre_calles: d.entre_calles || '', recibe_nombre: d.recibe_nombre || '', instrucciones_acceso: d.instrucciones_acceso || '',
      direccion_id: d.id,
      lat: d.lat ?? '', lng: d.lng ?? '', lat_ok: d.lat != null ? `${d.direccion || ''}|${d.colonia || ''}` : '', codigo_postal: d.codigo_postal || '',
    }))
  }

  const elegirDireccionNuevaDom = () => {
    setDireccionSeleccionadaIdDom('nueva')
    setFormNuevo(f => ({ ...f, direccion: '', colonia: '', referencias: '', entre_calles: '', recibe_nombre: '', instrucciones_acceso: '', direccion_id: '', lat: '', lng: '', lat_ok: '', codigo_postal: '' }))
  }

  const crearDomicilio = async () => {
    if (!formNuevo.cliente_id || entregasSeleccionadasDom.length === 0 || !formNuevo.direccion || !formNuevo.colonia || !formNuevo.fecha_preferida || !formNuevo.horario) {
      alert('Llena todos los campos obligatorios'); return
    }
    if (formNuevo.lat_ok !== `${formNuevo.direccion}|${formNuevo.colonia}` || formNuevo.lat === '' || formNuevo.lng === '') {
      alert('Confirma el punto exacto en el mapa (mueve el mapa hasta la casa y toca Confirmar este punto)'); return
    }
    setGuardandoDom(true)
    const subtotal = entregasSeleccionadasDom.reduce((s, e) => s + e.total, 0)
    await fetch('/api/domicilios/crear', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cliente_id: formNuevo.cliente_id,
        entrega_ids: entregasSeleccionadasDom.map(e => e.entrega_id),
        direccion: formNuevo.direccion, colonia: formNuevo.colonia,
        referencias: formNuevo.referencias, celular_contacto: formNuevo.celular_contacto, celular_contacto_adicional: formNuevo.celular_contacto_adicional,
        fecha_preferida: formNuevo.fecha_preferida, horario: formNuevo.horario,
        hora_exacta: formNuevo.hora_exacta || null,
        entre_calles: formNuevo.entre_calles, recibe_nombre: formNuevo.recibe_nombre, instrucciones_acceso: formNuevo.instrucciones_acceso,
        direccion_id: formNuevo.direccion_id || null,
        lat: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lat !== '' ? Number(formNuevo.lat) : null,
        lng: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lng !== '' ? Number(formNuevo.lng) : null,
        notas: formNuevo.notas, subtotal, total: null, costo_envio: null, estado: 'pendiente'
      })
    })
    fetch('/api/clientes/actualizar-direccion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente_id: formNuevo.cliente_id, direccion: formNuevo.direccion, colonia: formNuevo.colonia, referencias: formNuevo.referencias, celular_contacto: formNuevo.celular_contacto }) })
    const yaExisteDom = direccionesClienteDom.some(d =>
      d.direccion.trim().toLowerCase() === formNuevo.direccion.trim().toLowerCase() &&
      d.colonia.trim().toLowerCase() === formNuevo.colonia.trim().toLowerCase()
    )
    if (direccionSeleccionadaIdDom === 'nueva' && !yaExisteDom) {
      fetch('/api/clientes/direcciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_id: formNuevo.cliente_id, direccion: formNuevo.direccion, colonia: formNuevo.colonia,
          referencias: formNuevo.referencias, celular_contacto: formNuevo.celular_contacto,
          entre_calles: formNuevo.entre_calles, recibe_nombre: formNuevo.recibe_nombre, instrucciones_acceso: formNuevo.instrucciones_acceso,
          lat: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lat !== '' ? Number(formNuevo.lat) : null,
          lng: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lng !== '' ? Number(formNuevo.lng) : null,
          codigo_postal: formNuevo.codigo_postal || null,
        })
      })
    }
    setGuardandoDom(false)
    setMostrarFormDom(false)
    setEntregasSeleccionadasDom([])
    setFormNuevo({ cliente_id: '', direccion: '', colonia: '', referencias: '', celular_contacto: '', celular_contacto_adicional: '', fecha_preferida: '', horario: '', notas: '', entre_calles: '', recibe_nombre: '', instrucciones_acceso: '', hora_exacta: '', direccion_id: '', lat: '', lng: '', lat_ok: '', codigo_postal: '' })
    setPedidosClienteDom([])
    setAnticiposClienteDom([])
    setDireccionesClienteDom([])
    setDireccionSeleccionadaIdDom(null)
    console.log('[Domicilios] Domicilio creado — recargando lista...')
    cargarDomicilios()
  }

  const cargarDomicilios = async () => {
    setCargandoDomicilios(true)
    // Usar fecha LOCAL (no UTC) para evitar desfase horario en México
    const ahora = new Date()
    const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth()+1).padStart(2,'0')}-${String(ahora.getDate()).padStart(2,'0')}`
    console.log('[Domicilios] Cargando para fecha local:', hoy)
    const res = await fetch(`/api/domicilios/listar?fecha=${hoy}`)
    const data = await res.json()
    console.log('[Domicilios] Respuesta API:', data.ok, 'total:', data.domicilios?.length, data.ok ? '' : data.mensaje)
    if (data.ok) {
      setDomicilios(data.domicilios)
      setDomiciliosBadge(data.domicilios.filter(d => ['pendiente', 'confirmado', 'en_camino'].includes(d.estado)).length)
      console.log('[Domicilios] Estados:', data.domicilios.map(d => `${d.clientes?.nombre}: ${d.estado} (${d.fecha_preferida})`))
    } else {
      console.error('[Domicilios] Error:', data.mensaje)
    }
    setCargandoDomicilios(false)
  }

  const confirmarCostoDomicilio = async (d, costo_envio) => {
    await fetch('/api/domicilios/actualizar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id, estado: 'confirmado', costo_envio, total: (d.subtotal || 0) + costo_envio })
    })
    cargarDomicilios()
  }

  const cambiarEstadoDomicilio = async (id, estado) => {
    const pos = estado === 'en_camino' ? await posicionRapida() : null
    await fetch('/api/domicilios/actualizar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, estado, ...(pos || {}) })
    })
    cargarDomicilios()
  }

  const cancelarDomicilio = async (id) => {
    if (!confirm('¿Estás seguro de que quieres cancelar este domicilio?')) return
    await fetch('/api/domicilios/actualizar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, estado: 'cancelado' })
    })
    cargarDomicilios()
  }

  const getTotalAnticiposDom = (d) => (d.anticipos_detalle || []).reduce((s, a) => s + (a.monto || 0), 0)
  const getTotalAPagarDom   = (d) => Math.max(0, (d.total || 0) - getTotalAnticiposDom(d))
  const fmtDom = (n) => `$${(n || 0).toLocaleString('es-MX')}`
  const fmtFechaDom = (f) => {
    if (!f) return ''
    const meses = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC']
    const d = new Date(f + 'T12:00:00')
    return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`
  }
  const fmtFechaShortDom = (f) => {
    if (!f) return ''
    const d = new Date(f)
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })
  }

  const registrarPagoDomicilio = async (d) => {
    const totalAPagar = getTotalAPagarDom(d)

    if (totalAPagar === 0) {
      const fallas = []
      for (const entrega_id of (d.entrega_ids || [])) {
        const falla = await marcarEntregaEntregada(d.cliente_id, entrega_id)
        if (falla) fallas.push(falla)
      }
      // Si algo no se pudo marcar, NO se cierra el domicilio ni se manda un
      // ticket incompleto: se avisa para revisarlo.
      if (fallas.length > 0) {
        alert('⚠️ No se cerró el domicilio: ' + fallas.join(' '))
        cargarDomicilios()
        return
      }
      await fetch('/api/domicilios/actualizar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: d.id, estado: 'entregado' })
      })
      // Ya estaba pagado: no hay cobro ni transacción, pero el cliente
      // necesita su evidencia de entrega. Se manda el ticket de entrega solo.
      if (d.cliente_id) {
        setEnvioTicketEstado(null)
        setTicketListo({ clienteId: d.cliente_id, domicilioId: d.id, modo: 'modo1', telefono: '', mensajeWhatsapp: '', transaccionId: null, ticketDeEntrega: true })
      }
      setCobrandoDomicilio(null)
      setPagoDomicilio({ metodo1: 'Efectivo', monto1: '', recibido1: '', metodo2: 'Transferencia', mostrar2: false, recibido2: '' })
      cargarDomicilios()
      return
    }

    const monto1 = parseFloat(pagoDomicilio.monto1) || 0
    const monto2 = pagoDomicilio.mostrar2 ? totalAPagar - monto1 : 0
    if (monto1 <= 0) return

    const totalPago = monto1 + monto2
    let restante = totalPago
    const prop = totalPago > 0 ? monto1 / totalPago : 1

    // Todos los renglones que genere este cobro, para amarrarlos a su
    // transacción al final y darle un folio. Sin transacción no hay ticket.
    const pagosCreados = []
    const anotar = async (res) => {
      const dat = await res.json().catch(() => null)
      for (const id of (dat?.pagos_ids || [])) pagosCreados.push(id)
    }

    // Un solo lugar para partir el cobro entre los dos métodos de pago.
    const cobrar = async (monto, extra) => {
      if (monto <= 0) return
      const m1 = Math.round(monto * prop)
      const m2 = monto - m1
      if (m1 > 0) await anotar(await fetch('/api/punto-venta/pagar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...extra, vendedor_id: colaborador?.id, pagos: [{ monto: m1, metodo: pagoDomicilio.metodo1 }] })
      }))
      if (pagoDomicilio.mostrar2 && m2 > 0) await anotar(await fetch('/api/punto-venta/pagar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...extra, vendedor_id: colaborador?.id, pagos: [{ monto: m2, metodo: pagoDomicilio.metodo2 }] })
      }))
    }

    // El envío va en su PROPIO renglón, con tipo 'Envío' y ligado al
    // domicilio. Antes se sumaba al pago de la mercancía y la entrega recibía
    // más dinero del que valía: el cliente quedaba marcado "a favor" por el
    // monto exacto del envío.
    const envio = Number(d.costo_envio || 0)
    if (envio > 0 && restante > 0) {
      const aplicarEnvio = Math.min(restante, envio)
      await cobrar(aplicarEnvio, {
        cliente_id: d.cliente_id,
        entrega_id: (d.entrega_ids || [])[0] || null,
        tipo: 'Envío',
        domicilio_id: d.id,
      })
      restante -= aplicarEnvio
    }

    const fallasEntrega = []
    for (let i = 0; i < (d.entrega_ids || []).length; i++) {
      const entrega_id = d.entrega_ids[i]
      const prodsEnt = (d.productos_detalle || []).filter(p => p.entrega_id === entrega_id)
      const antEnt   = (d.anticipos_detalle || []).filter(a => a.entrega_id === entrega_id)
      const subEnt   = prodsEnt.reduce((s, p) => s + (p.precio_venta || 0), 0)
      const antSumEnt = antEnt.reduce((s, a) => s + (a.monto || 0), 0)
      // Contra TODO lo pagado de esa entrega, no solo sus anticipos: si no,
      // una entrega vieja ya liquidada se vuelve a cobrar.
      const yaPagado = Number((d.pagado_por_entrega || {})[entrega_id] ?? antSumEnt)
      const porPagar = Math.max(0, subEnt - yaPagado)
      const aplicar = Math.min(restante, porPagar)
      restante -= aplicar
      // Se cobra si falta algo, pero la mercancía se entrega siempre. El
      // `continue` que había aquí dejaba sin marcar los bloques que el
      // anticipo ya cubría.
      if (aplicar > 0) await cobrar(aplicar, { cliente_id: d.cliente_id, entrega_id })
      const falla = await marcarEntregaEntregada(d.cliente_id, entrega_id)
      if (falla) fallasEntrega.push(falla)
    }
    if (fallasEntrega.length > 0) {
      alert('⚠️ El cobro quedó, pero no se pudo marcar todo como entregado: ' + fallasEntrega.join(' '))
    }

    // El folio se pide hasta aquí: cuando el cobro ya quedó. Si algo tronó a
    // medias, no se gasta un número y la numeración no queda con huecos. Es lo
    // que hace que el cliente reciba su ticket por WhatsApp (igual que en el
    // panel de Domicilios).
    if (pagosCreados.length > 0) {
      const montoEfectivo = pagoDomicilio.mostrar2 ? monto1 : totalPago
      const recibido = pagoDomicilio.metodo1 === 'Efectivo' ? (parseFloat(pagoDomicilio.recibido1) || null) : null
      const resTx = await fetch('/api/transacciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          canal: 'domicilio',
          cliente_id: d.cliente_id,
          entrega_id: (d.entrega_ids || [])[0] || null,
          domicilio_id: d.id,
          vendedor_id: colaborador?.id,
          total: totalPago,
          efectivo_recibido: recibido,
          cambio: recibido && recibido > montoEfectivo ? Math.round((recibido - montoEfectivo) * 100) / 100 : null,
          pagos_ids: pagosCreados,
        }),
      })
      const datosTx = await resTx.json().catch(() => null)
      if (datosTx?.ok && datosTx.id) {
        setEnvioTicketEstado(null)
        setTicketListo({ clienteId: d.cliente_id, modo: 'modo1', telefono: '', mensajeWhatsapp: '', transaccionId: datosTx.id })
      }
    }

    await fetch('/api/domicilios/actualizar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id, estado: 'entregado' })
    })
    setCobrandoDomicilio(null)
    setPagoDomicilio({ metodo1: 'Efectivo', monto1: '', recibido1: '', metodo2: 'Transferencia', mostrar2: false, recibido2: '' })
    cargarDomicilios()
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
    pedidosMercaditoConSaldo.forEach((pm) => { seleccionMercaditoInicial[pm.id] = true; });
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
  const procesarCobroFinal = async ({ metodo1: m1, monto1, metodo2: m2, monto2 }) => {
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
          ventaPropia,
        }),
      });

      const resultado = await res.json();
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

      const prRes = await fetch('/api/productos?stock=true').then(r => r.json());
      setTodosProductos(prRes.productos || []);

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
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err?.message || 'Error de conexión.' });
    } finally {
      setLoading(false);
    }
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
            body: JSON.stringify({ cliente_id: ticket.clienteId, domicilio_id: ticket.domicilioId || null }),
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

  const renglonDom = (a, b, color, key) => (
    <div key={key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14.5, color, fontWeight: color ? 700 : 500 }}>
      <span>{a}</span><span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>{b}</span>
    </div>
  )

  const renderModalCobroDomicilio = () => {
    if (!cobrandoDomicilio) return null
    const d = domicilios.find(dom => dom.id === cobrandoDomicilio)
    if (!d) return null
    const totalAPagar = getTotalAPagarDom(d)
    return (
      <Ventana etiqueta="Cobro a domicilio" ancho={500} onCerrar={() => setCobrandoDomicilio(null)}>
        <CabezaCobro sobre="Cobro a domicilio" nombre={d.clientes?.nombre} detalle={`${formatearFecha(d.fecha_preferida)} · ${d.horario}`} total={fmtDom(totalAPagar)} onCerrar={() => setCobrandoDomicilio(null)} />
        <div className="pv-item" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(d.entrega_ids || []).map((entrega_id, idx) => {
            const prodsEnt = (d.productos_detalle || []).filter(p => p.entrega_id === entrega_id)
            const antEnt   = (d.anticipos_detalle || []).filter(a => a.entrega_id === entrega_id)
            const subEnt   = prodsEnt.reduce((s, p) => s + (p.precio_venta || 0), 0)
            const antSum   = antEnt.reduce((s, a) => s + (a.monto || 0), 0)
            const porPagar = Math.max(0, subEnt - antSum) + (idx === 0 ? (d.costo_envio || 0) : 0)
            const entInfo  = todasEntregas.find(e => e.id === entrega_id)
            const fechaEnt = entInfo ? fmtFechaDom(entInfo.fecha_entrega) : String(entrega_id)
            return (
              <div key={entrega_id} style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: idx ? 10 : 0, borderTop: idx ? '1px solid var(--w10)' : 'none' }}>
                <div style={{ fontSize: 14.5, fontWeight: 800 }}>Entrega {fechaEnt}</div>
                {prodsEnt.map((p, i) => renglonDom(p.descripcion, fmtDom(p.precio_venta), undefined, `p${i}`))}
                {idx === 0 && renglonDom('Envío', fmtDom(d.costo_envio), '#7a4a05', 'envio')}
                {antEnt.map((a, i) => renglonDom(`Anticipo ${fmtFechaShortDom(a.creado_en)}`, `−${fmtDom(a.monto)}`, '#0b6e4f', `a${i}`))}
                {renglonDom('Por pagar', fmtDom(porPagar), '#98391f', 'total')}
              </div>
            )
          })}
        </div>
        {totalAPagar === 0 ? (
          <div className="pv-cambio listo" style={{ fontSize: 15, fontWeight: 700 }}>Pagado con anticipos: solo se registra la entrega.</div>
        ) : (
          <>
            <h3>{pagoDomicilio.mostrar2 ? 'Primer pago' : '¿Con qué paga?'}</h3>
            <Metodos valor={pagoDomicilio.metodo1} onElegir={m => setPagoDomicilio({ ...pagoDomicilio, metodo1: m, recibido1: '' })} />
            <CampoDinero decimal etiqueta={`Monto en ${pagoDomicilio.metodo1}`} placeholder={`Monto en ${pagoDomicilio.metodo1}`} valor={pagoDomicilio.monto1} onCambio={v => setPagoDomicilio({ ...pagoDomicilio, monto1: v })} />
            {pagoDomicilio.metodo1 === 'Efectivo' && (
              <>
                <h3>¿Con cuánto pagó?</h3>
                <CampoDinero decimal etiqueta="Con cuánto pagó" valor={pagoDomicilio.recibido1} onCambio={v => setPagoDomicilio({ ...pagoDomicilio, recibido1: v })} />
              </>
            )}
            {!pagoDomicilio.mostrar2 ? (
              <button type="button" className="pv-claro" onClick={() => setPagoDomicilio({ ...pagoDomicilio, mostrar2: true })}>Agregar otro método de pago</button>
            ) : (
              <>
                <h3>El resto, {fmtDom(totalAPagar - (parseFloat(pagoDomicilio.monto1) || 0))}, en</h3>
                <Metodos opciones={['Efectivo', 'Transferencia', 'Terminal'].filter(m => m !== pagoDomicilio.metodo1)} valor={pagoDomicilio.metodo2} onElegir={m => setPagoDomicilio({ ...pagoDomicilio, metodo2: m, recibido2: '' })} />
                {pagoDomicilio.metodo2 === 'Efectivo' && (
                  <>
                    <h3>¿Con cuánto pagó?</h3>
                    <CampoDinero decimal etiqueta="Con cuánto pagó el segundo pago" valor={pagoDomicilio.recibido2} onCambio={v => setPagoDomicilio({ ...pagoDomicilio, recibido2: v })} />
                  </>
                )}
              </>
            )}
          </>
        )}
        <div className="pv-pie">
          {totalAPagar > 0 && pagoDomicilio.metodo1 === 'Efectivo' && (
            <Cambio formato={fmtDom} recibido={parseFloat(pagoDomicilio.recibido1) || 0} debe={pagoDomicilio.mostrar2 ? (parseFloat(pagoDomicilio.monto1) || 0) : totalAPagar} />
          )}
          {totalAPagar > 0 && pagoDomicilio.mostrar2 && pagoDomicilio.metodo2 === 'Efectivo' && (
            <Cambio formato={fmtDom} recibido={parseFloat(pagoDomicilio.recibido2) || 0} debe={totalAPagar - (parseFloat(pagoDomicilio.monto1) || 0)} />
          )}
          <button type="button" className="pv-btn pv-cobrar" onClick={() => registrarPagoDomicilio(d)}>{totalAPagar === 0 ? 'Confirmar entrega' : `Confirmar cobro de ${fmtDom(totalAPagar)}`}</button>
        </div>
      </Ventana>
    )
  }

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
            <EncabezadoPos modo={modo} modos={['modo1', 'modo2', 'modo3']} onModo={cambiarDeModoLimpiandoTodo}
              badges={{ modo3: domiciliosBadge }}
              quien={`${colaborador?.nombre?.split(' ')[0] || 'Colaborador'} · ${horaActual}`}
              detalle={`Turno abierto ${getTiempoTurno()}`}
              onSalir={async () => { await fetch('/api/auth/logout', { method: 'POST' }); localStorage.removeItem('cliente'); window.location.href = '/' }} />

          {/* Retiro pendiente */}
          {retiroPendiente && (
            <div className="pv-vidrio" style={{ padding: '12px 20px', display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 16 }}>📤</span>
                <div>
                  <div style={{ color: '#98391f', fontSize: 15, fontWeight: 600 }}>Retiro pendiente de confirmar</div>
                  <div style={{ color: 'var(--pv-suave)', fontSize: 13.5 }}>El admin solicitó retirar ${retiroPendiente.monto?.toLocaleString('es-MX')} · {retiroPendiente.motivo}</div>
                </div>
              </div>
              <button onClick={confirmarRetiro} disabled={confirmandoRetiro}
                className="pv-btn">
                {confirmandoRetiro ? 'Confirmando...' : 'Confirmar retiro →'}
              </button>
            </div>
          )}

            <AvisosPos mensaje={mensaje} ticketListo={ticketListo} envio={envioTicketEstado} onEnviar={enviarWhatsApp} />

            <SeccionPos modo={modo}>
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

            {/* En Domicilio no hay un "resumen final": cada domicilio se cobra
                en su propia tarjeta, abajo. Aquí vivía un encabezado con
                "Total a cobrar $0.00" y un botón grande de MARCAR COMO
                ENTREGADO que no podían hacer nada — el desglose que mostraban
                estaba condicionado a modo1, imposible dentro de este bloque.
                Un botón así de visible que no hace nada es una trampa en la
                pantalla del colaborador. */}
            {modo === 'modo3' && (
            <div className="space-y-4">

            {/* ─── MODO 3: DOMICILIOS ─────────────────────────────── */}
            {modo === 'modo3' && (
              <section className="pv-vidrio" style={{ padding: 20 }}>
                {/* Header + acciones */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <div style={{ color: 'var(--tinta)', fontSize: 17, fontWeight: 700 }}>Domicilios del día</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => { setMostrarFormDom(f => !f); setEntregasSeleccionadasDom([]); setPedidosClienteDom([]); setAnticiposClienteDom([]); setDireccionesClienteDom([]); setDireccionSeleccionadaIdDom(null) }}
                      className="pv-claro">
                      {mostrarFormDom ? 'Cancelar' : '+ Nuevo'}
                    </button>
                    <button onClick={cargarDomicilios} className="pv-claro" aria-label="Actualizar">↻</button>
                  </div>
                </div>

                {/* Formulario nuevo domicilio */}
                {mostrarFormDom && (() => {
                  const clientesFiltradosDom = todosClientes.filter(c => c.rol !== 'admin').sort((a,b) => a.nombre.localeCompare(b.nombre, 'es'))
                  const clienteTieneDom = domicilios.some(d => String(d.cliente_id) === String(formNuevo.cliente_id) && ['pendiente','confirmado','en_camino'].includes(d.estado))
                  const entregasClienteDom = Object.values(
                    pedidosClienteDom.reduce((acc, p) => {
                      const f = p.entregas?.fecha_entrega
                      if (!f) return acc
                      if (!acc[f]) acc[f] = { fecha: f, entrega_id: p.entrega_id, productos: [], total: 0 }
                      acc[f].productos.push(p)
                      acc[f].total += p.precio_venta || 0
                      return acc
                    }, {})
                  ).sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
                  const subtotalSel = entregasSeleccionadasDom.reduce((s, e) => s + e.total, 0)
                  const fmtF = (f) => {
                    if (!f) return ''
                    const m = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC']
                    const d = new Date(f + 'T12:00:00')
                    return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear()}`
                  }
                  const fmtFS = (f) => { if (!f) return ''; const d = new Date(f); return d.toLocaleDateString('es-MX',{day:'2-digit',month:'short'}) }
                  const iStyle = { width:'100%', background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius:10, padding:'8px 12px', color: 'var(--tinta)', fontSize: 14, outline: 'none', boxSizing:'border-box' }
                  const lStyle = { color: 'var(--w40)', fontSize: 12.5, textTransform:'uppercase', letterSpacing:1, display:'block', marginBottom:5 }
                  return (
                    <div style={{ background: 'rgba(193,85,58,0.04)', border: '1px solid rgba(193,85,58,0.15)', borderRadius:14, padding:16, marginBottom:16 }}>
                      <div style={{ color: 'var(--tinta)', fontSize: 15, fontWeight:600, marginBottom:14 }}>➕ Nuevo domicilio</div>

                      {/* ① Cliente */}
                      <div style={{ marginBottom:12 }}>
                        <label style={lStyle}>① Cliente *</label>
                        <SelectorCliente clientes={clientesFiltradosDom} valor={formNuevo.cliente_id}
                onSelect={(__id) => { const e = { target: { value: __id } };
                            const c = todosClientes.find(cl => String(cl.id) === e.target.value)
                            setFormNuevo({ ...formNuevo, cliente_id: e.target.value, direccion: '', colonia: '', referencias: '', celular_contacto: c?.celular_contacto || c?.telefono || '', celular_contacto_adicional: '' })
                            setEntregasSeleccionadasDom([])
                            setDireccionSeleccionadaIdDom(null)
                            cargarPedidosClienteDom(e.target.value)
                            cargarDireccionesClienteDom(e.target.value)
                          }} />
                        {clienteTieneDom && (
                          <div style={{ marginTop:6, color: 'var(--rojo-t)', fontSize: 13.5, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.15)', borderRadius:8, padding:'6px 10px' }}>
                            ⚠️ Este cliente ya tiene un domicilio activo
                          </div>
                        )}
                      </div>

                      {/* ② Entregas */}
                      {formNuevo.cliente_id && !clienteTieneDom && (
                        <div style={{ marginBottom:12 }}>
                          <label style={lStyle}>② Entregas pendientes — selecciona en orden</label>
                          {entregasClienteDom.length === 0 ? (
                            <div style={{ padding:16, textAlign:'center', color: 'var(--w30)', fontSize: 14, background: 'var(--w02)', borderRadius:10 }}>Sin pedidos pendientes</div>
                          ) : entregasClienteDom.map((entrega, index) => {
                            const selec = !!entregasSeleccionadasDom.find(e => e.fecha === entrega.fecha)
                            const anteriorSelec = index === 0 || !!entregasSeleccionadasDom.find(e => e.fecha === entregasClienteDom[index-1].fecha)
                            return (
                              <EntregaCard key={entrega.fecha} entrega={entrega} esPrimera={index === 0}
                                seleccionada={selec} bloqueada={!anteriorSelec && !selec}
                                anticipos={anticiposClienteDom.filter(a => a.entrega_id === entrega.entrega_id)}
                                onToggle={() => toggleEntregaDom(entrega, index, entregasClienteDom)} />
                            )
                          })}
                          {entregasSeleccionadasDom.length > 0 && (
                            <div style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)', borderRadius:8, padding:'7px 12px', display:'flex', justifyContent:'space-between', marginTop:4 }}>
                              <span style={{ color: 'var(--w50)', fontSize: 13.5 }}>{entregasSeleccionadasDom.length} entrega{entregasSeleccionadasDom.length > 1 ? 's' : ''} seleccionada{entregasSeleccionadasDom.length > 1 ? 's' : ''}</span>
                              <span style={{ color: 'var(--ambar-t)', fontSize: 15, fontWeight:700 }}>{fmtDom(subtotalSel)}</span>
                            </div>
                          )}
                <ListaPreparacion productos={entregasSeleccionadasDom.flatMap(e => e.productos)} />
                        </div>
                      )}

                      {/* ③ Datos de entrega */}
                      {entregasSeleccionadasDom.length > 0 && !clienteTieneDom && (
                        <div>
                          <div style={{ height:1, background: 'var(--w06)', marginBottom:12 }} />
                          <label style={lStyle}>③ Datos de entrega</label>

                          {direccionesClienteDom.length > 0 && (
                            <div style={{ marginBottom:12 }}>
                              <label style={lStyle}>📍 Dirección guardada</label>
                              <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
                                {direccionesClienteDom.map(d => (
                                  <div key={d.id} onClick={() => elegirDireccionGuardadaDom(d)}
                                    style={{ cursor:'pointer', border: `1.5px solid ${direccionSeleccionadaIdDom === d.id ? 'var(--marca)' : 'var(--w10)'}`, background: direccionSeleccionadaIdDom === d.id ? 'rgba(193,85,58,0.08)' : 'var(--w03)', borderRadius:12, padding:'8px 12px', maxWidth:260 }}>
                                    {d.alias && <div style={{ color: direccionSeleccionadaIdDom === d.id ? 'var(--marca)' : 'var(--w60)', fontSize: 13.5, fontWeight:700, marginBottom:2 }}>{d.alias}</div>}
                                    <div style={{ color: 'var(--w60)', fontSize: 13.5, lineHeight:1.4 }}>{d.direccion}, {d.colonia}</div>
                                  </div>
                                ))}
                                <div onClick={elegirDireccionNuevaDom}
                                  style={{ cursor:'pointer', border: `1.5px dashed ${direccionSeleccionadaIdDom === 'nueva' ? 'var(--marca)' : 'var(--w10)'}`, background: direccionSeleccionadaIdDom === 'nueva' ? 'rgba(193,85,58,0.08)' : 'transparent', borderRadius:12, padding:'8px 12px', display:'flex', alignItems:'center', color: direccionSeleccionadaIdDom === 'nueva' ? 'var(--marca)' : 'var(--w40)', fontSize: 13.5, fontWeight:600 }}>
                                  + Otra dirección
                                </div>
                              </div>
                            </div>
                          )}

                          <CamposRutaDomicilio form={formNuevo} onChange={(p) => setFormNuevo(f => ({ ...f, ...p }))} />
<div style={{ position: 'sticky', bottom: 0, zIndex: 5, margin: '12px -4px 0', padding: '10px 4px 12px', background: 'linear-gradient(180deg, rgba(245,236,223,0) 0%, #f5ecdf 20%)', borderTop: '1px solid var(--w06)' }}>
<div style={{ marginBottom: 10 }}><ResumenDomicilio direccion={formNuevo.direccion} colonia={formNuevo.colonia} entregas={entregasSeleccionadasDom} anticipos={anticiposClienteDom}  compacto /></div>
<div style={{ display:'flex', gap:8 }}>
                            <button onClick={crearDomicilio} disabled={guardandoDom}
                              style={{ flex:1, background: 'rgba(193,85,58,0.2)', border: '1px solid rgba(193,85,58,0.3)', borderRadius:10, padding:'10px', color: 'var(--marca)', fontSize: 15, fontWeight:600, cursor:'pointer', opacity: guardandoDom ? 0.6 : 1 }}>
                              {guardandoDom ? 'Guardando...' : '✓ Crear domicilio'}
                            </button>
                            <button onClick={() => { setMostrarFormDom(false); setEntregasSeleccionadasDom([]); setPedidosClienteDom([]); setAnticiposClienteDom([]); setDireccionesClienteDom([]); setDireccionSeleccionadaIdDom(null) }}
                              style={{ background: 'var(--w04)', border: '1px solid var(--w08)', borderRadius:10, padding:'10px 14px', color: 'var(--w40)', fontSize: 14, cursor:'pointer' }}>
                              Cancelar
                            </button>
                          </div>
</div>
                        </div>
                      )}

                      {!formNuevo.cliente_id && (
                        <div style={{ textAlign:'center', padding:16, color: 'var(--w25)', fontSize: 14 }}>
                          Selecciona un cliente para ver sus entregas pendientes
                        </div>
                      )}
                    </div>
                  )
                })()}

                {cargandoDomicilios ? (
                  <div style={{ textAlign: 'center', color: 'var(--w30)', padding: 32, fontSize: 15 }}>Cargando...</div>
                ) : domicilios.length === 0 ? (
                  <div style={{ textAlign: 'center', color: 'var(--w25)', padding: 32, fontSize: 15 }}>No hay domicilios para hoy</div>
                ) : (
                  domicilios.map(d => {
                    const colorBorde = d.estado === 'cancelado' ? 'rgba(248,113,113,0.15)' : d.estado === 'entregado' ? 'rgba(74,222,128,0.15)' : d.estado === 'en_camino' ? 'rgba(251,191,36,0.15)' : d.estado === 'confirmado' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)'
                    const colorEstado = d.estado === 'cancelado' ? 'var(--rojo-t)' : d.estado === 'entregado' ? 'var(--verde)' : d.estado === 'en_camino' ? 'var(--ambar-t)' : d.estado === 'confirmado' ? 'var(--verde)' : 'var(--ambar-t)'
                    const etiquetaEstado = d.estado === 'cancelado' ? '❌ Cancelado' : d.estado === 'entregado' ? '✅ Entregado' : d.estado === 'en_camino' ? '🚚 En camino' : d.estado === 'confirmado' ? '✅ Confirmado' : '⏳ Por confirmar'
                    const totalAPagar = getTotalAPagarDom(d)
                    const cobrando = cobrandoDomicilio === d.id

                    return (
                      <div key={d.id} style={{ background: 'rgba(255,255,255,0.62)', border: `1px solid ${colorBorde}`, borderRadius: 20, padding: 14, marginBottom: 10, opacity: d.estado === 'cancelado' ? 0.5 : 1 }}>

                        {/* Info principal */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                          <div>
                            <div style={{ color: 'var(--tinta)', fontSize: 15, fontWeight: 600 }}>{d.clientes?.nombre}</div>
                            <div style={{ color: 'var(--w40)', fontSize: 13.5, marginTop: 2 }}>📍 {d.direccion}, Col. {d.colonia}</div>
                            {d.referencias && <div style={{ color: 'var(--w30)', fontSize: 12.5 }}>📝 {d.referencias}</div>}
                            <div style={{ color: 'var(--w30)', fontSize: 12.5 }}>📱 {d.celular_contacto} · 📅 {fmtFechaDom(d.fecha_preferida)} {d.horario}</div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 10 }}>
                            <div style={{ color: colorEstado, fontSize: 13.5, fontWeight: 600, marginBottom: 4 }}>{etiquetaEstado}</div>
                            {d.costo_envio > 0 && <div style={{ color: 'var(--ambar-t)', fontSize: 13.5 }}>{fmtDom(d.costo_envio)} envío</div>}
                            {d.total > 0 && <div style={{ color: 'var(--tinta)', fontSize: 17, fontWeight: 800 }}>{fmtDom(totalAPagar)}</div>}
                          </div>
                        </div>

                        {/* Pendiente: elegir costo envío */}
                        {d.estado === 'pendiente' && (
                          <div>
                            <div style={{ color: 'var(--w40)', fontSize: 12.5, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Elige el costo de envío</div>
                            {d.cobro_anterior && (
                              <div style={{ color: 'var(--tinta)', fontSize: 14, marginBottom: 8, padding: '6px 10px', borderRadius: 8, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)' }}>
                                🔁 La vez pasada a esta dirección se cobró <strong>{fmtDom(d.cobro_anterior.costo_envio)}</strong>{d.cobro_anterior.fecha ? ` (${fmtFechaDom(d.cobro_anterior.fecha)})` : ''}
                              </div>
                            )}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                              {[{ monto: 50, label: 'Zona corta · 0-5 km', color: 'var(--verde)', bg: 'rgba(16,185,129,0.1)', border: 'rgba(16,185,129,0.2)' },
                                { monto: 70, label: 'Zona larga · 5.1+ km', color: '#818cf8', bg: 'rgba(99,102,241,0.1)', border: 'rgba(99,102,241,0.2)' },
                                ...(d.cobro_anterior && d.cobro_anterior.costo_envio > 0 && ![50, 70].includes(d.cobro_anterior.costo_envio)
                                  ? [{ monto: d.cobro_anterior.costo_envio, label: 'Igual que la vez pasada', color: 'var(--verde)', bg: 'rgba(16,185,129,0.1)', border: 'rgba(16,185,129,0.2)' }] : [])].map(op => (
                                <button key={op.monto} onClick={() => confirmarCostoDomicilio(d, op.monto)}
                                  style={{ background: op.bg, border: d.cobro_anterior?.costo_envio === op.monto ? `2px solid ${op.color}` : `1px solid ${op.border}`, borderRadius: 10, padding: 12, cursor: 'pointer' }}>
                                  <div style={{ color: op.color, fontSize: 20, fontWeight: 800 }}>${op.monto}</div>
                                  <div style={{ color: 'var(--w40)', fontSize: 12.5 }}>{op.label}</div>
                                </button>
                              ))}
                            </div>
                            <button onClick={() => cancelarDomicilio(d.id)}
                              style={{ width: '100%', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.15)', borderRadius: 14, padding: '11px', color: 'var(--rojo-t)', fontSize: 13.5, cursor: 'pointer' }}>
                              ❌ Cancelar domicilio
                            </button>
                          </div>
                        )}

                        {/* Confirmado: marcar en camino */}
                        {d.estado === 'confirmado' && (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button onClick={() => cambiarEstadoDomicilio(d.id, 'en_camino')}
                              style={{ flex: 1, background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 14, padding: '12px', color: 'var(--ambar-t)', fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}>
                              🚚 Marcar en camino
                            </button>
                            <button onClick={() => cancelarDomicilio(d.id)}
                              style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.15)', borderRadius: 14, padding: '12px', color: 'var(--rojo-t)', fontSize: 13.5, cursor: 'pointer' }}>
                              ❌ Cancelar
                            </button>
                          </div>
                        )}

                        {/* En camino: registrar cobro */}
                        {d.estado === 'en_camino' && !cobrando && (
                          turnoEstado === 'activo' ? (
                            <button onClick={() => { setCobrandoDomicilio(d.id); setPagoDomicilio({ metodo1: 'Efectivo', monto1: totalAPagar > 0 ? String(totalAPagar) : '', recibido1: '', metodo2: 'Transferencia', mostrar2: false, recibido2: '' }) }}
                              style={{ width: '100%', background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 14, padding: '14px', color: 'var(--verde)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                              {totalAPagar === 0 ? '✅ Marcar como entregado (cubierto por anticipos)' : '💳 Registrar cobro y marcar entregado'}
                            </button>
                          ) : (
                            <div style={{ textAlign: 'center', color: 'var(--w30)', fontSize: 13.5, padding: '10px', background: 'var(--w03)', borderRadius: 8, border: '1px solid var(--w06)' }}>
                              🔒 Abre tu turno para cobrar
                            </div>
                          )
                        )}

                      </div>
                    )
                  })
                )}
              </section>
            )}
            </div>
            )}
            </SeccionPos>
          </div>
        </div>
      )}
    </div>

    {renderModalCobroPOS()}
    {turnoEstado === 'activo' && (
      <PantallaClienteEnlace
        estado={armarEstadoPantalla({
          modo, clienteSeleccionado, clienteTienda, bloquesEntregas, productosSeleccionados, listaAnticipos,
          pedidosMercaditoCliente, mercaditoSeleccionado, carritoEncargoTienda, carritoVentaTienda, descuentoVentaTienda,
          totalGeneral,
          cobrando: mostrarModalCobro,
          recibido: mostrarModalCobro ? recibidoCobro : 0,
          gracias: mensaje.tipo === 'exito',
        })}
      />
    )}
    {renderModalCobroDomicilio()}
    </>
  );
}