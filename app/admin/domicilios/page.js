'use client'
import { useState, useEffect, useRef } from 'react'
import SelectorCliente from '../../components/domicilios/SelectorCliente'
import EntregaCard from '../../components/domicilios/EntregaCard'
import ListaPreparacion from '../../components/domicilios/ListaPreparacion'
import PrepararDomicilio from '../../components/domicilios/PrepararDomicilio'
import ResumenDomicilio from '../../components/domicilios/ResumenDomicilio'
import CamposRutaDomicilio from '../../components/domicilios/CamposRutaDomicilio'
import TransferenciasPorAplicar from '../../components/cobro/TransferenciasPorAplicar'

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

export default function Domicilios() {
  const [domicilios, setDomicilios] = useState([])
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0])
  const [cargando, setCargando] = useState(true)
  const [prep, setPrep] = useState({})   // { [domicilio_id]: { items, preparado } }
  const [cobrando, setCobrando] = useState(null)
  // Ubicación en vivo del repartidor (la ve el cliente en su link de seguimiento)
  const [compartiendo, setCompartiendo] = useState(null)
  const watchRef = useRef(null)
  const ultimoEnvioRef = useRef(0)

  const detenerUbicacion = () => {
    if (watchRef.current != null && typeof navigator !== 'undefined') navigator.geolocation.clearWatch(watchRef.current)
    watchRef.current = null
    setCompartiendo(null)
  }

  const iniciarUbicacion = (id) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { alert('Este celular no permite compartir ubicación.'); return }
    detenerUbicacion()
    setCompartiendo(id)
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const ahora = Date.now()
        if (ahora - ultimoEnvioRef.current < 8000) return
        ultimoEnvioRef.current = ahora
        fetch('/api/domicilios/ubicacion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, lat: pos.coords.latitude, lng: pos.coords.longitude }),
        }).catch(() => {})
      },
      () => { alert('No pudimos leer tu ubicación. Activa el permiso de ubicación del navegador.'); detenerUbicacion() },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    )
  }

  useEffect(() => () => {
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current)
  }, [])
  const [modalMetodo1, setModalMetodo1] = useState('Efectivo')
  const [modalMonto1, setModalMonto1] = useState('')
  const [modalRecibido, setModalRecibido] = useState('')
  const [modalDosMetodos, setModalDosMetodos] = useState(false)
  const [modalMetodo2, setModalMetodo2] = useState('Transferencia')
  const [mostrarNuevo, setMostrarNuevo] = useState(false)
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [pedidosCliente, setPedidosCliente] = useState([])
  const [anticiposCliente, setAnticiposCliente] = useState([])
  const [entregasSeleccionadas, setEntregasSeleccionadas] = useState([])
  // Apartados de tienda del cliente (sección Apartados) y cuáles se van en
  // este domicilio. Por defecto van todos.
  const [apartadosCliente, setApartadosCliente] = useState([])
  const [apartadosSel, setApartadosSel] = useState({})
  // Direcciones guardadas del cliente elegido en "Nuevo domicilio" -- mismo
  // origen (tabla direcciones_clientes) que ya usa /cliente/domicilio, para
  // no repetir la dirección a mano cada vez. 'nueva' = capturando una
  // dirección que todavía no está guardada.
  const [direccionesCliente, setDireccionesCliente] = useState([])
  const [direccionSeleccionadaId, setDireccionSeleccionadaId] = useState(null)
  const [formNuevo, setFormNuevo] = useState({
    cliente_id: '', direccion: '', colonia: '',
    referencias: '', celular_contacto: '', celular_contacto_adicional: '',
    fecha_preferida: '', horario: '', notas: '',
    entre_calles: '', recibe_nombre: '', instrucciones_acceso: '', hora_exacta: '', direccion_id: '', lat: '', lng: '', lat_ok: ''
  })
  const [guardando, setGuardando] = useState(false)
  const [ticketListoDomicilio, setTicketListoDomicilio] = useState(null) // { clave, transaccionId, clienteId, domicilioId, nombre, desde, enServidor }
  const [envioTicketDomicilioEstado, setEnvioTicketDomicilioEstado] = useState(null) // null | 'enviando' | 'ok' | 'error'
  const [envioTicketDomicilioError, setEnvioTicketDomicilioError] = useState(null)
  const ticketActualRef = useRef(null)
  const cobroEnCursoRef = useRef(false)

  // El ticket lo manda el SERVIDOR en cuanto se cierra la entrega (no depende
  // de que Safari siga abierto). Aquí solo se pregunta si de verdad salió: la
  // palomita aparece únicamente cuando whatsapp_envios lo confirma. El 21 dic
  // 2026 la pantalla decía "enviado" para Mónica Ortiz y Yatzel Vejar sin que
  // se mandara nada: el estado del ticket anterior ('ok') se quedaba pegado y
  // el siguiente ya no se intentaba.
  const confirmarTicketDomicilio = async (ticket) => {
    const params = ticket.transaccionId
      ? `transaccion_id=${encodeURIComponent(ticket.transaccionId)}`
      : `cliente_id=${encodeURIComponent(ticket.clienteId)}&desde=${encodeURIComponent(ticket.desde || '')}`
    for (let i = 0; i < 24; i++) {
      await new Promise(r => setTimeout(r, 2500))
      if (ticketActualRef.current !== ticket.clave) return
      try {
        const data = await fetch(`/api/whatsapp/estado-ticket?${params}`).then(r => r.json())
        if (ticketActualRef.current !== ticket.clave) return
        if (data?.estado === 'ok') { setEnvioTicketDomicilioEstado('ok'); setEnvioTicketDomicilioError(null); cargar(); return }
        if (data?.estado === 'error') { setEnvioTicketDomicilioEstado('error'); setEnvioTicketDomicilioError(data.error || null); cargar(); return }
      } catch { /* sin señal: se vuelve a preguntar */ }
    }
    if (ticketActualRef.current !== ticket.clave) return
    setEnvioTicketDomicilioEstado('error')
    setEnvioTicketDomicilioError('No se confirmó el envío.')
    cargar()
  }

  // Mandarlo a mano (botón Reintentar / Reenviar). La respuesta llega hasta que
  // Meta aceptó o rechazó el mensaje, así que es confirmación real.
  const reenviarTicketDomicilio = async (ticket) => {
    if (!ticket?.transaccionId && !ticket?.clienteId) return
    setEnvioTicketDomicilioEstado('enviando')
    setEnvioTicketDomicilioError(null)
    try {
      const res = ticket.transaccionId
        ? await fetch('/api/whatsapp/enviar-ticket', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transaccion_id: ticket.transaccionId }),
          })
        : await fetch('/api/whatsapp/enviar-ticket-entrega', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cliente_id: ticket.clienteId, domicilio_id: ticket.domicilioId || null }),
          })
      const data = await res.json().catch(() => null)
      if (ticketActualRef.current !== ticket.clave) { cargar(); return }
      setEnvioTicketDomicilioEstado(data?.ok ? 'ok' : 'error')
      setEnvioTicketDomicilioError(data?.ok ? null : (data?.mensaje || 'No se pudo enviar.'))
    } catch {
      if (ticketActualRef.current === ticket.clave) { setEnvioTicketDomicilioEstado('error'); setEnvioTicketDomicilioError('Sin conexión.') }
    }
    cargar()
  }

  // Cada entrega nueva empieza de cero (ya no se arrastra el estado de la
  // anterior).
  const mostrarTicketDomicilio = (ticket) => {
    const conClave = { ...ticket, clave: `${Date.now()}-${Math.random()}` }
    ticketActualRef.current = conClave.clave
    setEnvioTicketDomicilioError(null)
    setEnvioTicketDomicilioEstado('enviando')
    setTicketListoDomicilio(conClave)
    if (conClave.enServidor) confirmarTicketDomicilio(conClave)
    else reenviarTicketDomicilio(conClave)
  }

  const cerrarAvisoTicket = () => {
    ticketActualRef.current = null
    setTicketListoDomicilio(null)
    setEnvioTicketDomicilioEstado(null)
    setEnvioTicketDomicilioError(null)
  }

  const [domicilioAgendadoListo, setDomicilioAgendadoListo] = useState(null) // { domicilioId, nombre }
  const [envioDomicilioAgendadoEstado, setEnvioDomicilioAgendadoEstado] = useState(null) // null | 'enviando' | 'ok' | 'error'

  const enviarDomicilioAgendado = async (domicilioId) => {
    if (!domicilioId) return
    setEnvioDomicilioAgendadoEstado('enviando')
    try {
      const res = await fetch('/api/whatsapp/enviar-domicilio-agendado', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domicilio_id: domicilioId }),
      })
      const data = await res.json()
      setEnvioDomicilioAgendadoEstado(data.ok ? 'ok' : 'error')
      if (!data.ok) console.error('[whatsapp domicilio agendado]', data.mensaje)
    } catch {
      setEnvioDomicilioAgendadoEstado('error')
    }
  }

  // Se manda solo en cuanto se confirma el costo de envío, sin copiar/pegar
  // nada a mano.
  useEffect(() => {
    if (domicilioAgendadoListo?.domicilioId && envioDomicilioAgendadoEstado === null) {
      enviarDomicilioAgendado(domicilioAgendadoListo.domicilioId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domicilioAgendadoListo])

  const HORARIOS_SEMANA = ['10:00am - 1:30pm', '3:00pm - 7:00pm']
  const HORARIOS_SABADO = ['10:00am - 1:00pm', '2:00pm - 5:00pm']

  useEffect(() => {
    cargar()
    fetch('/api/clientes/listar').then(r => r.json()).then(d => {
      if (d.ok) setClientes(d.clientes.filter(c => c.rol !== 'admin'))
    })
    fetch('/api/entregas').then(r => r.json()).then(d => {
      // Más reciente primero, igual que en el resto del panel.
      if (d.ok) setEntregas([...(d.entregas || [])].sort((a, b) => (b.fecha_entrega || '').localeCompare(a.fecha_entrega || '')))
    })
  }, [fecha])

  // Orden de la ruta (id -> número de parada), solo de los domicilios que faltan
  const [ordenRuta, setOrdenRuta] = useState({})
  const [verTerminados, setVerTerminados] = useState(false)

  // Mientras haya domicilios en camino se refresca solo cada 15 s, y suena si
  // un cliente toca "Ya salgo" en el aviso de WhatsApp.
  const salidosAvisadosRef = useRef(new Set())
  useEffect(() => {
    const enCamino = domicilios.filter(d => d.estado === 'en_camino')
    const sale = enCamino.filter(d => d.cliente_sale_at)
    const nuevos = sale.filter(d => !salidosAvisadosRef.current.has(d.id))
    if (nuevos.length) {
      nuevos.forEach(d => salidosAvisadosRef.current.add(d.id))
      try { navigator.vibrate?.([300, 150, 300]) } catch {}
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)()
        ;[880, 1175].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain()
          o.frequency.value = f; o.connect(g); g.connect(ctx.destination)
          g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.25)
          g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.25 + 0.22)
          o.start(ctx.currentTime + i * 0.25); o.stop(ctx.currentTime + i * 0.25 + 0.25)
        })
      } catch {}
    }
    if (!enCamino.length) return
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/domicilios/listar?fecha=${fecha}`).then(r => r.json())
        if (r.ok) setDomicilios(r.domicilios)
      } catch {}
    }, 15000)
    return () => clearInterval(t)
  }, [domicilios, fecha])

  const avisarLlegada = async (id) => {
    const r = await fetch('/api/domicilios/avisar-llegada', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
    }).then(r => r.json()).catch(() => ({ ok: false, mensaje: 'Sin conexión' }))
    if (!r.ok) alert(r.mensaje || 'No se pudo mandar el aviso')
    cargar()
  }

  const cargar = async () => {
    setCargando(true)
    const res = await fetch(`/api/domicilios/listar?fecha=${fecha}`)
    const data = await res.json()
    if (data.ok) setDomicilios(data.domicilios)
    setCargando(false)
    try {
      const c = await fetch(`/api/domicilios/carga?fecha=${fecha}`).then(r => r.json())
      if (c.ok) setPrep(Object.fromEntries(c.domicilios.map(x => [x.id, { items: x.items, preparado: x.preparado }])))
    } catch {}
    try {
      const r = await fetch(`/api/domicilios/ruta?fecha=${fecha}`).then(r => r.json())
      if (r.ok) setOrdenRuta(Object.fromEntries((r.paradas || []).map(p => [p.id, p.orden])))
    } catch {}
  }

  const marcarPreparado = async (id, valor) => {
    setPrep(p => ({ ...p, [id]: { ...p[id], preparado: valor } }))
    const r = await fetch('/api/domicilios/carga', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domicilio_id: id, preparado: valor }),
    }).then(r => r.json()).catch(() => ({ ok: false }))
    if (!r.ok) setPrep(p => ({ ...p, [id]: { ...p[id], preparado: !valor } }))
  }

  const cargarDireccionesCliente = async (cliente_id) => {
    if (!cliente_id) { setDireccionesCliente([]); return }
    const res = await fetch(`/api/clientes/direcciones?cliente_id=${cliente_id}`).then(r => r.json())
    const dirs = res.ok ? (res.direcciones || []) : []
    setDireccionesCliente(dirs)
    // La más reciente (ya viene ordenada así) se preselecciona -- lo normal
    // es que sea la misma de la última vez. "Otra dirección" sigue ahí para
    // cuando no lo sea.
    if (dirs.length > 0) elegirDireccionGuardada(dirs[0])
    else elegirDireccionNueva()
  }

  const elegirDireccionGuardada = (d) => {
    setDireccionSeleccionadaId(d.id)
    setFormNuevo(f => ({
      ...f,
      direccion: d.direccion || '',
      colonia: d.colonia || '',
      referencias: d.referencias || '',
      celular_contacto: d.celular_contacto || f.celular_contacto,
      entre_calles: d.entre_calles || '', recibe_nombre: d.recibe_nombre || '', instrucciones_acceso: d.instrucciones_acceso || '',
      direccion_id: d.id,
      lat: d.lat ?? '', lng: d.lng ?? '', lat_ok: d.lat != null ? `${d.direccion || ''}|${d.colonia || ''}` : '', codigo_postal: d.codigo_postal || '',
    }))
  }

  const elegirDireccionNueva = () => {
    setDireccionSeleccionadaId('nueva')
    setFormNuevo(f => ({ ...f, direccion: '', colonia: '', referencias: '', entre_calles: '', recibe_nombre: '', instrucciones_acceso: '', direccion_id: '', lat: '', lng: '', lat_ok: '', codigo_postal: '' }))
  }

  const cargarPedidosCliente = async (cliente_id) => {
    if (!cliente_id) { setPedidosCliente([]); setAnticiposCliente([]); setApartadosCliente([]); setApartadosSel({}); return }
    const [pedidosRes, anticiposRes, apartadosRes] = await Promise.all([
      fetch(`/api/cliente/pedidos?cliente_id=${cliente_id}`).then(r => r.json()),
      fetch(`/api/anticipos?cliente_id=${cliente_id}`).then(r => r.json()),
      fetch(`/api/apartados?cliente_id=${cliente_id}`).then(r => r.json()).catch(() => ({}))
    ])
    const aps = apartadosRes?.ok ? (apartadosRes.apartados || []) : []
    setApartadosCliente(aps)
    setApartadosSel(Object.fromEntries(aps.map(a => [a.id, true])))
    if (pedidosRes.ok) setPedidosCliente(pedidosRes.pedidos.filter(p => p.estado?.toLowerCase() !== 'entregado'))
    if (anticiposRes.ok) setAnticiposCliente(anticiposRes.anticipos || [])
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
    const f = new Date(fecha)
    return `${f.getDate()} ${meses[f.getMonth()]} ${f.getFullYear()}`
  }

  const getTotalAnticipos = (d) => {
    return (d.anticipos_detalle || []).reduce((s, a) => s + (a.monto || 0), 0)
  }

  const getTotalAPagar = (d) => {
    if (d.es_externo) return Math.max(0, (d.total || 0) - (d.pago_anticipado_ext || 0))
    return Math.max(0, (d.total || 0) - getTotalAnticipos(d))
  }

  const getNombreCliente = (d) => d.es_externo ? d.nombre_externo : d.clientes?.nombre

  const entregasCliente = Object.values(
    pedidosCliente.reduce((acc, p) => {
      const fecha = p.entregas?.fecha_entrega
      if (!fecha) return acc
      if (!acc[fecha]) acc[fecha] = { fecha, entrega_id: p.entrega_id, productos: [], total: 0 }
      acc[fecha].productos.push(p)
      acc[fecha].total += p.precio_venta || 0
      return acc
    }, {})
  ).sort((a, b) => new Date(a.fecha) - new Date(b.fecha))

  const apartadosElegidos = apartadosCliente.filter(a => apartadosSel[a.id])
  // Para el resumen (distancia, envío, por pagar): cada apartado cuenta como
  // una "entrega" más, con lo que ya dejó de anticipo.
  const resumenEntregas = [...entregasSeleccionadas, ...apartadosElegidos.map(a => ({ entrega_id: 'ap:' + a.id, total: a.total || 0 }))]
  const resumenAnticipos = [...anticiposCliente, ...apartadosElegidos.map(a => ({ entrega_id: 'ap:' + a.id, monto: a.anticipado || 0 }))]

  const toggleEntregaNuevo = (entrega, index) => {
    const yaSeleccionada = entregasSeleccionadas.find(e => e.fecha === entrega.fecha)
    if (yaSeleccionada) {
      setEntregasSeleccionadas(entregasSeleccionadas.filter(e => e.fecha !== entrega.fecha))
    } else {
      const primeraNoSeleccionada = entregasCliente.findIndex(
        e => !entregasSeleccionadas.find(s => s.fecha === e.fecha)
      )
      if (index > primeraNoSeleccionada) return
      setEntregasSeleccionadas([...entregasSeleccionadas, entrega])
    }
  }

const horariosDelDia = (fecha) => {
    if (!fecha) return []
    const dia = new Date(fecha + 'T12:00:00').getDay()
    if (dia === 0) return []
    if (dia === 6) return ['10:00am - 1:00pm', '2:00pm - 5:00pm']
    return ['10:00am - 1:30pm', '3:00pm - 7:00pm']
  }

  const esDomingo = (fecha) => fecha && new Date(fecha + 'T12:00:00').getDay() === 0

  const confirmarCosto = async (d, costo_envio) => {
    const subtotal = d.subtotal || 0
    const total = subtotal + costo_envio

    const res = await fetch('/api/domicilios/actualizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id, estado: 'confirmado', costo_envio, total })
    }).then(r => r.json())

    // Antes aquí se armaba el mensaje de confirmación (desglose + total) y
    // se copiaba al portapapeles para pegarlo a mano en WhatsApp. Ahora se
    // manda solo por WhatsApp con la plantilla "Domicilio agendado" (ver
    // enviarDomicilioAgendado más abajo, disparado por el useEffect).
    if (res.ok) {
      setEnvioDomicilioAgendadoEstado(null)
      setDomicilioAgendadoListo({ domicilioId: d.id, nombre: d.clientes?.nombre || d.nombre_externo || 'el cliente' })
    } else {
      alert('No se pudo confirmar el costo: ' + (res.mensaje || 'intenta de nuevo'))
    }
    cargar()
  }

  const cambiarEstado = async (id, estado) => {
    if (estado === 'en_camino') iniciarUbicacion(id)
    else if (compartiendo === id) detenerUbicacion()
    const pos = estado === 'en_camino' ? await posicionRapida() : null
    await fetch('/api/domicilios/actualizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, estado, ...(pos || {}) })
    })
    cargar()
  }

  const cancelarDomicilio = async (d) => {
    if (!confirm('¿Cancelar este domicilio?')) return
    const res = await fetch('/api/domicilios/actualizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id, estado: 'cancelado' })
    }).then(r => r.json())
    if (!res.ok) { alert('Error al cancelar: ' + (res.mensaje || 'intenta de nuevo')); return }

    const nombre = getNombreCliente(d)
    const fechaStr = d.fecha_preferida ? formatearFecha(d.fecha_preferida) : null
    const msg = [
      `Hola ${nombre} 👋`,
      ``,
      `Te informamos que tu domicilio${fechaStr ? ` agendado para el ${fechaStr}` : ''} ha sido cancelado. 😔`,
      ``,
      `Por favor comunícate con nosotros para volver a reagendar tu entrega en la fecha que más te convenga — con gusto te ayudamos a encontrar el mejor horario. 📅`,
      ``,
      `¡Gracias por tu comprensión y seguimos en contacto!`,
      `— Denog USA Compras 📦`,
    ].join('\n')

    try {
      await navigator.clipboard.writeText(msg)
      alert('✅ Domicilio cancelado. Mensaje copiado — ve a WhatsApp y pégalo.')
    } catch {
      prompt('Copia este mensaje y envíalo por WhatsApp:', msg)
    }
    cargar()
  }

  // Marca entregado un apartado de tienda ya pagado. Devuelve el texto del
  // problema si no se pudo (igual que marcarEntregaEntregada).
  // Antes de cobrar o entregar un apartado, lo que le sobre a las entregas
  // del domicilio (anticipos de más) se le aplica. Devuelve lo que todavía
  // falta por cobrar del apartado.
  const aplicarAnticiposApartado = async (a, d) => {
    const r = await fetch('/api/apartados', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'aplicar_anticipos', apartado_id: a.id, entrega_ids: d.entrega_ids || [] }),
    }).then(r => r.json()).catch(() => null)
    return r?.ok ? Number(r.saldo) || 0 : (a.saldo || 0)
  }

  const entregarApartado = async (a) => {
    const r = await fetch('/api/apartados', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'entregar', apartado_id: a.id }),
    }).then(r => r.json()).catch(() => null)
    return r?.ok ? null : (r?.mensaje || `No se pudo entregar el apartado "${a.nombre}".`)
  }

  // Un toque doble en "Confirmar cobro" registraba el cobro dos veces (21 dic
  // 2026, Mónica Ortiz: D-38 y D-39 con 1.6 s de diferencia). Mientras uno
  // está en curso, el segundo toque no hace nada.
  const registrarPago = async (d, montos) => {
    if (cobroEnCursoRef.current) return
    cobroEnCursoRef.current = true
    try { await registrarPagoUnaVez(d, montos) }
    finally { cobroEnCursoRef.current = false }
  }

  const registrarPagoUnaVez = async (d, { metodo1: m1, monto1, metodo2: m2, monto2 }) => {
    const totalAPagar = getTotalAPagar(d)

    // External domicilio: simple path — record payment info and mark as entregado
    if (d.es_externo) {
      const montoTotal = monto1 + (monto2 || 0)
      const metodoLabel = monto2 > 0 ? `${m1} + ${m2}` : m1
      await fetch('/api/domicilios/actualizar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: d.id, estado: 'entregado', monto_cobrado_ext: montoTotal, metodo_cobrado_ext: metodoLabel })
      })
      setCobrando(null)
      setModalMonto1(''); setModalDosMetodos(false); setModalMetodo1('Efectivo'); setModalRecibido(''); setModalMetodo2('Transferencia')
      cargar()
      return
    }

    if (totalAPagar === 0) {
      const fallas = []
      for (const entrega_id of (d.entrega_ids || [])) {
        const falla = await marcarEntregaEntregada(d.cliente_id, entrega_id)
        if (falla) fallas.push(falla)
      }
      for (const a of (d.apartados_detalle || []).filter(x => x.estado === 'apartado')) {
        await aplicarAnticiposApartado(a, d)
        const falla = await entregarApartado(a)
        if (falla) fallas.push(falla)
      }
      // Si algo no se pudo marcar, NO se cierra el domicilio ni se manda un
      // ticket incompleto: se avisa para revisarlo.
      if (fallas.length > 0) {
        alert('⚠️ No se cerró el domicilio: ' + fallas.join(' '))
        cargar()
        return
      }
      const desdeTicket = new Date(Date.now() - 10000).toISOString()
      const resCierre = await fetch('/api/domicilios/actualizar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // Ya estaba pagado: sin cobro no hay transacción, pero el cliente
        // necesita su evidencia de entrega. La manda el servidor.
        body: JSON.stringify({ id: d.id, estado: 'entregado', enviar_ticket_entrega: !!d.cliente_id })
      }).then(r => r.json()).catch(() => null)
      if (d.cliente_id) {
        mostrarTicketDomicilio({ transaccionId: null, clienteId: d.cliente_id, domicilioId: d.id, nombre: getNombreCliente(d), desde: desdeTicket, enServidor: !!resCierre?.ticket_en_servidor })
      }
      setCobrando(null)
      setModalMonto1(''); setModalDosMetodos(false); setModalMetodo1('Efectivo'); setModalRecibido(''); setModalMetodo2('Transferencia')
      cargar()
      return
    }

    if (monto1 <= 0) return

    const totalPago = monto1 + monto2
    let restante = totalPago
    const entregasOrdenadas = [...(d.entrega_ids || [])]
    const prop = totalPago > 0 ? monto1 / totalPago : 1

    // Todos los renglones que genere este cobro, para amarrarlos a su
    // transacción al final y darle un folio D-xxx.
    const pagosCreados = []
    const anotar = async (res) => {
      const d = await res.json().catch(() => null)
      for (const id of (d?.pagos_ids || [])) pagosCreados.push(id)
    }

    // Un solo lugar para partir el cobro entre los dos métodos de pago.
    const cobrar = async (monto, extra) => {
      if (monto <= 0) return
      const montoM1 = Math.round(monto * prop)
      const montoM2 = monto - montoM1
      if (montoM1 > 0) await anotar(await fetch('/api/punto-venta/pagar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...extra, pagos: [{ monto: montoM1, metodo: m1 }] }),
      }))
      if (monto2 > 0 && m2 && montoM2 > 0) await anotar(await fetch('/api/punto-venta/pagar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...extra, pagos: [{ monto: montoM2, metodo: m2 }] }),
      }))
    }

    // El envío va en su PROPIO renglón, con tipo 'Envío' y ligado al
    // domicilio. Antes se sumaba al pago de la mercancía y la entrega recibía
    // más dinero del que valía: el cliente quedaba marcado "a favor" por el
    // monto exacto del envío, y no había forma de saber cuánto se llevaba
    // cobrado de domicilios.
    const envio = Number(d.costo_envio || 0)
    if (envio > 0 && restante > 0) {
      const aplicarEnvio = Math.min(restante, envio)
      await cobrar(aplicarEnvio, {
        cliente_id: d.cliente_id,
        entrega_id: entregasOrdenadas[0] || null,
        tipo: 'Envío',
        domicilio_id: d.id,
      })
      restante -= aplicarEnvio
    }

    const fallasEntrega = []
    for (let i = 0; i < entregasOrdenadas.length; i++) {
      const entrega_id = entregasOrdenadas[i]
      const productosEntrega = (d.productos_detalle || []).filter(p => p.entrega_id === entrega_id)
      const anticiposEntrega = (d.anticipos_detalle || []).filter(a => a.entrega_id === entrega_id)
      const subtotalEntrega = productosEntrega.reduce((s, p) => s + (p.precio_venta || 0), 0)
      const totalAnticiposEntrega = anticiposEntrega.reduce((s, a) => s + (a.monto || 0), 0)
      // Lo que falta de esta entrega contra TODO lo que ya pagó de ella, no
      // solo contra sus anticipos.
      const yaPagadoEntrega = Number((d.pagado_por_entrega || {})[entrega_id] || totalAnticiposEntrega)
      const porPagarEntrega = Math.max(0, subtotalEntrega - yaPagadoEntrega)

      const montoAplicar = Math.min(restante, porPagarEntrega)
      restante -= montoAplicar

      // Se cobra solo si falta algo, pero la mercancía SE ENTREGA SIEMPRE.
      // Antes había un `continue` aquí: si el anticipo ya cubría la entrega,
      // el bloque se saltaba entero y sus pedidos nunca pasaban a Entregado.
      // Le pasó a Yulissa Gutiérrez el 7 de septiembre.
      if (montoAplicar > 0) await cobrar(montoAplicar, { cliente_id: d.cliente_id, entrega_id })
      const falla = await marcarEntregaEntregada(d.cliente_id, entrega_id)
      if (falla) fallasEntrega.push(falla)
    }
    // Apartados de tienda que van en este domicilio: se cobra lo que falte de
    // cada uno (ligado al apartado) y se marca entregado.
    for (const a of (d.apartados_detalle || []).filter(x => x.estado === 'apartado')) {
      const saldoAp = await aplicarAnticiposApartado(a, d)
      const montoAplicar = Math.min(restante, saldoAp)
      restante -= montoAplicar
      if (montoAplicar > 0) await cobrar(montoAplicar, { cliente_id: d.cliente_id, entrega_id: null, apartado_id: a.id })
      const falla = await entregarApartado(a)
      if (falla) fallasEntrega.push(falla)
    }
    if (fallasEntrega.length > 0) {
      alert('⚠️ El cobro quedó, pero no se pudo marcar todo como entregado: ' + fallasEntrega.join(' '))
    }

    // El folio se pide hasta aquí: cuando el cobro ya quedó. Si algo tronó a
    // medias, no se gasta un número y la numeración no queda con huecos.
    if (pagosCreados.length > 0) {
      const recibido = Number(modalRecibido) || null
      const resTx = await fetch('/api/transacciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          canal: 'domicilio',
          cliente_id: d.cliente_id,
          entrega_id: entregasOrdenadas[0] || null,
          domicilio_id: d.id,
          total: totalPago,
          efectivo_recibido: recibido,
          cambio: recibido && recibido > totalPago ? Math.round((recibido - totalPago) * 100) / 100 : null,
          pagos_ids: pagosCreados,
          enviar_ticket: true,
        }),
      })
      const datosTx = await resTx.json().catch(() => null)
      if (datosTx?.ok && datosTx.id) {
        mostrarTicketDomicilio({ transaccionId: datosTx.id, clienteId: d.cliente_id, nombre: getNombreCliente(d), enServidor: !!datosTx.ticket_en_servidor })
      }
    }

    await fetch('/api/domicilios/actualizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id, estado: 'entregado' })
    })

    setCobrando(null)
    setModalMonto1(''); setModalDosMetodos(false); setModalMetodo1('Efectivo'); setModalRecibido(''); setModalMetodo2('Transferencia')
    cargar()
  }

  const crearDomicilio = async () => {
    if (!formNuevo.cliente_id || (entregasSeleccionadas.length === 0 && apartadosElegidos.length === 0) || !formNuevo.direccion || !formNuevo.colonia || !formNuevo.fecha_preferida || !formNuevo.horario) {
      alert('Llena todos los campos obligatorios'); return
    }
    if (formNuevo.lat_ok !== `${formNuevo.direccion}|${formNuevo.colonia}` || formNuevo.lat === '' || formNuevo.lng === '') {
      alert('Confirma el punto exacto en el mapa (mueve el mapa hasta la casa y toca Confirmar este punto)'); return
    }
    setGuardando(true)
    const subtotal = entregasSeleccionadas.reduce((s, e) => s + e.total, 0) + apartadosElegidos.reduce((s, a) => s + (a.total || 0), 0)
    await fetch('/api/domicilios/crear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cliente_id: formNuevo.cliente_id,
        entrega_ids: entregasSeleccionadas.map(e => e.entrega_id),
        apartado_ids: apartadosElegidos.map(a => a.id),
        direccion: formNuevo.direccion,
        colonia: formNuevo.colonia,
        referencias: formNuevo.referencias,
        celular_contacto: formNuevo.celular_contacto,
        celular_contacto_adicional: formNuevo.celular_contacto_adicional,
        fecha_preferida: formNuevo.fecha_preferida,
        horario: formNuevo.horario,
        hora_exacta: formNuevo.hora_exacta || null,
        entre_calles: formNuevo.entre_calles, recibe_nombre: formNuevo.recibe_nombre, instrucciones_acceso: formNuevo.instrucciones_acceso,
        direccion_id: formNuevo.direccion_id || null,
        lat: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lat !== '' ? Number(formNuevo.lat) : null,
        lng: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lng !== '' ? Number(formNuevo.lng) : null,
        notas: formNuevo.notas,
        distancia_km: null,
        costo_envio: null,
        subtotal,
        total: null,
        estado: 'pendiente'
      })
    })
    fetch('/api/clientes/actualizar-direccion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente_id: formNuevo.cliente_id, direccion: formNuevo.direccion, colonia: formNuevo.colonia, referencias: formNuevo.referencias, celular_contacto: formNuevo.celular_contacto }) })
    // Si es una dirección nueva (no una ya guardada) la guardamos en
    // direcciones_clientes para la próxima vez -- así se van acumulando las
    // 2-3 direcciones del cliente sin que nadie tenga que ir a capturarlas
    // aparte. No duplica si ya existe una guardada igual.
    const yaExiste = direccionesCliente.some(d =>
      d.direccion.trim().toLowerCase() === formNuevo.direccion.trim().toLowerCase() &&
      d.colonia.trim().toLowerCase() === formNuevo.colonia.trim().toLowerCase()
    )
    if (direccionSeleccionadaId === 'nueva' && !yaExiste) {
      fetch('/api/clientes/direcciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_id: formNuevo.cliente_id,
          direccion: formNuevo.direccion,
          colonia: formNuevo.colonia,
          referencias: formNuevo.referencias,
          celular_contacto: formNuevo.celular_contacto,
          entre_calles: formNuevo.entre_calles, recibe_nombre: formNuevo.recibe_nombre, instrucciones_acceso: formNuevo.instrucciones_acceso,
          lat: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lat !== '' ? Number(formNuevo.lat) : null,
          lng: formNuevo.lat_ok === `${formNuevo.direccion}|${formNuevo.colonia}` && formNuevo.lng !== '' ? Number(formNuevo.lng) : null,
          codigo_postal: formNuevo.codigo_postal || null,
        })
      })
    }
    setGuardando(false)
    setMostrarNuevo(false)
    setEntregasSeleccionadas([])
    setApartadosCliente([])
    setApartadosSel({})
    setFormNuevo({ cliente_id: '', direccion: '', colonia: '', referencias: '', celular_contacto: '', celular_contacto_adicional: '', fecha_preferida: '', horario: '', notas: '', entre_calles: '', recibe_nombre: '', instrucciones_acceso: '', hora_exacta: '', direccion_id: '', lat: '', lng: '', lat_ok: '', codigo_postal: '' })
    setPedidosCliente([])
    setAnticiposCliente([])
    setDireccionesCliente([])
    setDireccionSeleccionadaId(null)
    cargar()
  }

  const fmt = (n) => `$${(n || 0).toLocaleString('es-MX')}`
  // Lo que falta, en el orden de la ruta; lo ya terminado va aparte.
  const terminados = domicilios.filter(d => d.estado === 'entregado' || d.estado === 'cancelado')
  const activos = domicilios
    .filter(d => d.estado !== 'entregado' && d.estado !== 'cancelado')
    .sort((a, b) => (ordenRuta[a.id] ?? 999) - (ordenRuta[b.id] ?? 999))
  const totalRepartidor = domicilios.filter(d => d.costo_envio && d.estado !== 'cancelado').reduce((s, d) => s + (d.costo_envio || 0), 0)
  const pendientes = domicilios.filter(d => d.estado === 'pendiente').length
  const activosPrep = domicilios.filter(d => ['pendiente', 'confirmado', 'en_camino'].includes(d.estado) && prep[d.id])
  const preparados = activosPrep.filter(d => prep[d.id].preparado).length
  const porPreparar = activosPrep.length - preparados
  const metodos = ['Efectivo', 'Transferencia', 'Terminal']
  const subtotalSeleccionado = entregasSeleccionadas.reduce((s, e) => s + e.total, 0) + apartadosElegidos.reduce((s, a) => s + (a.total || 0), 0)

  const renderModalCobro = () => {
    if (!cobrando) return null
    const d = domicilios.find(dom => dom.id === cobrando)
    if (!d) return null
    const totalAPagar = getTotalAPagar(d)
    const montoM1 = parseFloat(modalMonto1) || (modalDosMetodos ? 0 : totalAPagar)
    const restoM2 = Math.max(0, totalAPagar - montoM1)
    const recibido = parseFloat(modalRecibido) || 0
    const cambio = modalMetodo1 === 'Efectivo' ? recibido - (modalDosMetodos ? montoM1 : totalAPagar) : 0
    const confirmarDeshabilitado = modalDosMetodos && (montoM1 <= 0 || montoM1 > totalAPagar)
    return (
      <div onClick={e => { if (e.target === e.currentTarget) setCobrando(null) }}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.78)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ background: 'var(--sup)', border: '1px solid var(--w10)', borderRadius: 20, padding: 24, width: '100%', maxWidth: 420, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 30px 70px rgba(0,0,0,0.7)' }}>

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
            <div>
              <div style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 4 }}>Cobro · Domicilio</div>
              <div style={{ color: 'var(--tinta)', fontSize: 18, fontWeight: 800 }}>{getNombreCliente(d)}</div>
              <div style={{ color: 'var(--tinta)', fontSize: 44, fontWeight: 900, fontFamily: 'monospace', lineHeight: 1.1, marginTop: 6 }}>{fmt(totalAPagar)}</div>
            </div>
            <button onClick={() => setCobrando(null)}
              style={{ background: 'var(--w06)', border: '1px solid var(--w10)', borderRadius: 10, width: 36, height: 36, color: 'var(--w50)', fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 4 }}>
              ✕
            </button>
          </div>

          {/* Qué se entrega y cómo sale la cuenta */}
          {(() => {
            const piezas = d.es_externo
              ? (d.items_tienda || []).map(it => ({ nombre: it.nombre, cantidad: it.cantidad || 1 }))
              : (prep[d.id]?.items || []).map(it => ({ nombre: it.nombre, cantidad: it.cantidad || 1, fragil: it.fragil }))
            const envio = d.costo_envio || 0
            const articulos = Math.max(0, (d.total || 0) - envio)
            const anticipos = d.es_externo ? (d.pago_anticipado_ext || 0) : getTotalAnticipos(d)
            const fila = { display: 'flex', justifyContent: 'space-between', fontSize: 16, padding: '3px 0', color: 'var(--tinta)' }
            return (
              <div style={{ background: 'var(--w04)', border: '1px solid var(--w10)', borderRadius: 14, padding: '10px 14px', marginBottom: 14 }}>
                {piezas.length > 0 && (
                  <div style={{ paddingBottom: 8, marginBottom: 8, borderBottom: '1px solid var(--w08)' }}>
                    {piezas.map((it, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 15, padding: '4px 0', alignItems: 'center', color: 'var(--tinta)' }}>
                        <span>{it.fragil ? '⚠ ' : ''}{it.nombre}</span>
                        <b style={{ flex: 'none', minWidth: 40, textAlign: 'center', fontSize: 17, fontWeight: 900, padding: '3px 9px', borderRadius: 8,
                          background: it.cantidad > 1 ? 'var(--marca)' : 'var(--azul-suave)', color: it.cantidad > 1 ? 'white' : 'var(--azul-t)', border: it.cantidad > 1 ? '2px solid var(--marca)' : '2px solid var(--azul-borde)' }}>×{it.cantidad}</b>
                      </div>
                    ))}
                  </div>
                )}
                <div style={fila}><span>Artículos</span><b>{fmt(articulos)}</b></div>
                {envio > 0 && <div style={fila}><span>Envío</span><b>{fmt(envio)}</b></div>}
                {anticipos > 0 && <div style={{ ...fila, color: 'var(--verde)' }}><span>Anticipos</span><b>−{fmt(anticipos)}</b></div>}
              </div>
            )
          })()}

          {/* Transferencias que ya mandó y no se han aplicado. Solo el dueño
              las ve (lo decide el servidor). Al aplicar una, se recarga y el
              total de arriba baja solo. */}
          {!d.es_externo && d.cliente_id && totalAPagar > 0 && (
            <TransferenciasPorAplicar
              clienteId={d.cliente_id}
              nombreCliente={getNombreCliente(d)}
              entregas={(d.entrega_ids || []).map(eid => {
                const prods = (d.productos_detalle || []).filter(p => p.entrega_id === eid)
                const fecha = prods.find(p => p.entregas?.fecha_entrega)?.entregas?.fecha_entrega
                const subtotal = prods.reduce((s, p) => s + Number(p.precio_venta || 0), 0)
                const pagado = Number((d.pagado_por_entrega || {})[eid] || 0)
                return { id: eid, etiqueta: fecha ? `del ${formatearFechaCorta(fecha + 'T12:00:00')}` : '', pendiente: Math.max(0, subtotal - pagado) }
              })}
              onAplicado={() => { setModalMonto1(''); setModalRecibido(''); cargar() }}
            />
          )}

          {totalAPagar === 0 ? (
            <div style={{ background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.25)', borderRadius: 14, padding: 16, marginBottom: 20, textAlign: 'center' }}>
              <div style={{ color: 'var(--verde)', fontSize: 15, fontWeight: 700 }}>✅ Pagado con anticipos</div>
              <div style={{ color: 'rgba(74,222,128,0.6)', fontSize: 12, marginTop: 4 }}>Sin cobro adicional — solo se registrará la entrega</div>
            </div>
          ) : (
            <>
              {/* Modo simple */}
              {!modalDosMetodos ? (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                    {['Efectivo', 'Transferencia', 'Terminal'].map(m => (
                      <button key={m} onClick={() => { setModalMetodo1(m); setModalRecibido('') }}
                        style={{ flex: 1, padding: '22px 6px', borderRadius: 16, border: `2px solid ${modalMetodo1 === m ? 'rgba(74,222,128,0.5)' : 'var(--w08)'}`, background: modalMetodo1 === m ? 'rgba(74,222,128,0.12)' : 'var(--w03)', color: modalMetodo1 === m ? 'var(--verde)' : 'var(--w40)', fontSize: 17, fontWeight: modalMetodo1 === m ? 800 : 500, cursor: 'pointer' }}>
                        {m}
                      </button>
                    ))}
                  </div>
                  {modalMetodo1 === 'Efectivo' && (
                    <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 10 }}>
                      <button onClick={() => setModalRecibido(String(totalAPagar))}
                        style={{ padding: '16px 4px', borderRadius: 14, border: '2px solid rgba(74,222,128,0.5)', background: 'rgba(74,222,128,0.12)', color: 'var(--verde)', fontSize: 15, fontWeight: 800, cursor: 'pointer' }}>Exacto</button>
                      {[200, 500, 1000].map(v => (
                        <button key={v} onClick={() => setModalRecibido(String(v))}
                          style={{ padding: '16px 4px', borderRadius: 14, border: '2px solid var(--w10)', background: 'var(--w03)', color: 'var(--tinta)', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>${v}</button>
                      ))}
                    </div>
                    <input type="number" inputMode="decimal" value={modalRecibido} onChange={e => setModalRecibido(e.target.value)}
                      placeholder="Con cuánto pagó"
                      style={{ width: '100%', background: 'var(--w06)', border: '1px solid var(--w12)', borderRadius: 14, padding: '16px 18px', color: 'var(--tinta)', fontSize: 26, fontWeight: 800, outline: 'none', boxSizing: 'border-box', fontFamily: 'monospace', marginBottom: 10 }} />
                    </>
                  )}
                  {modalMetodo1 === 'Efectivo' && modalRecibido && cambio !== 0 && (
                    <div style={{ background: cambio > 0 ? 'rgba(74,222,128,0.15)' : 'rgba(239,68,68,0.1)', border: `2px solid ${cambio > 0 ? 'rgba(74,222,128,0.5)' : 'rgba(239,68,68,0.4)'}`, borderRadius: 14, padding: 16, marginBottom: 14, textAlign: 'center' }}>
                      {cambio > 0
                        ? <><div style={{ color: 'rgba(74,222,128,0.8)', fontSize: 11, fontWeight: 600, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>💵 Dar de cambio al cliente</div><div style={{ color: 'var(--verde)', fontSize: 40, fontWeight: 900, fontFamily: 'monospace', lineHeight: 1 }}>{fmt(cambio)}</div></>
                        : <><div style={{ color: 'rgba(248,113,113,0.8)', fontSize: 11, fontWeight: 600, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>⚠️ Falta cobrar</div><div style={{ color: 'var(--rojo-t)', fontSize: 36, fontWeight: 900, fontFamily: 'monospace', lineHeight: 1 }}>{fmt(Math.abs(cambio))}</div></>
                      }
                    </div>
                  )}
                </div>
              ) : (
                /* Modo dos métodos */
                <div style={{ marginBottom: 14 }}>
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ color: 'var(--w40)', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Primer método</div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                      {['Efectivo', 'Transferencia', 'Terminal'].map(m => (
                        <button key={m} onClick={() => { setModalMetodo1(m); setModalRecibido('') }}
                          style={{ flex: 1, padding: '10px 6px', borderRadius: 12, border: `2px solid ${modalMetodo1 === m ? 'rgba(74,222,128,0.5)' : 'var(--w08)'}`, background: modalMetodo1 === m ? 'rgba(74,222,128,0.12)' : 'var(--w03)', color: modalMetodo1 === m ? 'var(--verde)' : 'var(--w40)', fontSize: 12, fontWeight: modalMetodo1 === m ? 700 : 400, cursor: 'pointer' }}>
                          {m}
                        </button>
                      ))}
                    </div>
                    <input type="number" value={modalMonto1} onChange={e => setModalMonto1(e.target.value)}
                      placeholder="Monto del primer método"
                      style={{ width: '100%', background: 'var(--w06)', border: '1px solid var(--w12)', borderRadius: 12, padding: '12px 16px', color: 'var(--tinta)', fontSize: 15, outline: 'none', boxSizing: 'border-box', fontFamily: 'monospace' }} />
                    {modalMetodo1 === 'Efectivo' && (
                      <input type="number" value={modalRecibido} onChange={e => setModalRecibido(e.target.value)}
                        placeholder="Con cuánto pagó"
                        style={{ width: '100%', background: 'var(--w04)', border: '1px solid var(--w07)', borderRadius: 12, padding: '12px 16px', color: 'var(--tinta)', fontSize: 14, outline: 'none', boxSizing: 'border-box', marginTop: 8, fontFamily: 'monospace' }} />
                    )}
                    {modalMetodo1 === 'Efectivo' && modalRecibido && cambio !== 0 && (
                      <div style={{ background: cambio > 0 ? 'rgba(74,222,128,0.15)' : 'rgba(239,68,68,0.1)', border: `2px solid ${cambio > 0 ? 'rgba(74,222,128,0.5)' : 'rgba(239,68,68,0.4)'}`, borderRadius: 14, padding: 14, marginTop: 8, textAlign: 'center' }}>
                        {cambio > 0
                          ? <><div style={{ color: 'rgba(74,222,128,0.8)', fontSize: 11, fontWeight: 600, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>💵 Cambio parcial</div><div style={{ color: 'var(--verde)', fontSize: 36, fontWeight: 900, fontFamily: 'monospace', lineHeight: 1 }}>{fmt(cambio)}</div></>
                          : <><div style={{ color: 'rgba(248,113,113,0.8)', fontSize: 11, fontWeight: 600, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>⚠️ Falta</div><div style={{ color: 'var(--rojo-t)', fontSize: 32, fontWeight: 900, fontFamily: 'monospace', lineHeight: 1 }}>{fmt(Math.abs(cambio))}</div></>
                        }
                      </div>
                    )}
                  </div>
                  <div>
                    <div style={{ color: 'var(--w40)', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Segundo método</div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                      {['Transferencia', 'Terminal'].map(m => (
                        <button key={m} onClick={() => setModalMetodo2(m)}
                          style={{ flex: 1, padding: '10px 6px', borderRadius: 12, border: `2px solid ${modalMetodo2 === m ? 'rgba(193,85,58,0.5)' : 'var(--w08)'}`, background: modalMetodo2 === m ? 'rgba(193,85,58,0.12)' : 'var(--w03)', color: modalMetodo2 === m ? 'var(--marca-t)' : 'var(--w40)', fontSize: 12, fontWeight: modalMetodo2 === m ? 700 : 400, cursor: 'pointer' }}>
                          {m}
                        </button>
                      ))}
                    </div>
                    <div style={{ background: 'rgba(193,85,58,0.08)', border: '1px solid rgba(193,85,58,0.15)', borderRadius: 12, padding: '12px 16px', color: restoM2 > 0 ? 'var(--marca-t)' : 'var(--w20)', fontSize: 16, fontWeight: 700, fontFamily: 'monospace' }}>
                      {fmt(restoM2)} en {modalMetodo2}
                    </div>
                  </div>
                </div>
              )}

              {/* Botón dividir */}
              <button onClick={() => { setModalDosMetodos(!modalDosMetodos); setModalMonto1(''); setModalRecibido('') }}
                style={{ width: '100%', background: 'transparent', border: '1px dashed var(--w15)', borderRadius: 12, padding: '10px', color: 'var(--w35)', fontSize: 12, cursor: 'pointer', marginBottom: 12 }}>
                {modalDosMetodos ? '− Un solo método' : '+ Dividir en dos métodos'}
              </button>
            </>
          )}

          {/* Botón confirmar */}
          <button
            onClick={() => registrarPago(d, {
              metodo1: modalMetodo1,
              monto1: modalDosMetodos ? montoM1 : totalAPagar,
              metodo2: modalDosMetodos ? modalMetodo2 : null,
              monto2: modalDosMetodos ? restoM2 : 0
            })}
            disabled={confirmarDeshabilitado}
            style={{ width: '100%', background: confirmarDeshabilitado ? 'var(--w05)' : '#14532d', border: `1px solid ${confirmarDeshabilitado ? 'var(--w10)' : 'rgba(74,222,128,0.35)'}`, borderRadius: 16, padding: '22px', color: confirmarDeshabilitado ? 'var(--w30)' : 'var(--verde)', fontSize: 20, fontWeight: 800, cursor: confirmarDeshabilitado ? 'not-allowed' : 'pointer' }}>
            {totalAPagar === 0 ? '✅ Confirmar entrega' : '✅ Confirmar cobro'}
          </button>

        </div>
      </div>
    )
  }

  return (
    <>
    <div style={{ minHeight: '100vh', background: 'var(--fondo)', color: 'var(--tinta)', fontFamily: "system-ui,-apple-system,'Segoe UI',sans-serif", padding: '28px 24px 64px' }}>
      <div className="max-w-4xl mx-auto">

        {/* Barra superior, igual que Empacado */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 13, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--w50)', fontWeight: 600, marginBottom: 6 }}>Panel Admin · Denog USA Compras</div>
            <h1 style={{ margin: 0, fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em' }}>Domicilios</h1>
          </div>
          {totalRepartidor > 0 && (
            <div style={{ background: 'var(--sup)', border: '1px solid var(--w10)', borderRadius: 14, padding: '8px 16px', textAlign: 'right' }}>
              <div style={{ color: 'var(--w50)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Pagar repartidor</div>
              <div style={{ color: 'var(--tinta)', fontSize: 24, fontWeight: 800 }}>{fmt(totalRepartidor)}</div>
            </div>
          )}
        </div>

        {/* Resumen del día en etiquetas */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          {pendientes > 0 && <span style={{ fontSize: 14, fontWeight: 700, padding: '5px 12px', borderRadius: 999, background: 'var(--ambar-suave)', color: 'var(--ambar-t)' }}>{pendientes} por confirmar</span>}
          {porPreparar > 0 && <span style={{ fontSize: 14, fontWeight: 700, padding: '5px 12px', borderRadius: 999, background: 'var(--ambar-suave)', color: 'var(--ambar-t)' }}>{porPreparar} por preparar</span>}
          {preparados > 0 && <span style={{ fontSize: 14, fontWeight: 700, padding: '5px 12px', borderRadius: 999, background: 'var(--verde-suave)', color: 'var(--verde-t)' }}>{preparados} preparado{preparados !== 1 ? 's' : ''}</span>}
          <span style={{ fontSize: 14, fontWeight: 700, padding: '5px 12px', borderRadius: 999, background: 'var(--w05)', color: 'var(--w60)' }}>{domicilios.length} domicilio{domicilios.length !== 1 ? 's' : ''} este día</span>
        </div>

        {ticketListoDomicilio && envioTicketDomicilioEstado !== 'ok' && (
          <div style={{ background: envioTicketDomicilioEstado === 'error' ? 'rgba(248,113,113,0.12)' : 'var(--verdeFondo, #e8f4ef)', border: `1px solid ${envioTicketDomicilioEstado === 'error' ? 'var(--rojo-t, #b91c1c)' : 'var(--verde, #0f8a63)'}`, borderRadius: 14, padding: '10px 14px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, color: 'var(--tinta)', fontWeight: envioTicketDomicilioEstado === 'error' ? 700 : 400 }}>
              {envioTicketDomicilioEstado === 'error'
                ? `⚠️ El ticket de ${ticketListoDomicilio.nombre} NO le llegó por WhatsApp.${envioTicketDomicilioError ? ` (${envioTicketDomicilioError})` : ''}`
                : `Entrega registrada. Confirmando que le llegue el ticket a ${ticketListoDomicilio.nombre}…`}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              {envioTicketDomicilioEstado === 'error' && (
                <button onClick={() => reenviarTicketDomicilio(ticketListoDomicilio)}
                  style={{ background: 'var(--verde, #0f8a63)', color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                  💬 Reintentar
                </button>
              )}
              <button onClick={cerrarAvisoTicket}
                style={{ background: 'transparent', color: 'var(--w40)', border: 'none', fontSize: 12, cursor: 'pointer' }}>
                Ocultar
              </button>
            </div>
          </div>
        )}
        {ticketListoDomicilio && envioTicketDomicilioEstado === 'ok' && (
          <div style={{ background: 'var(--verdeFondo, #e8f4ef)', border: '1px solid var(--verde, #0f8a63)', borderRadius: 14, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: 'var(--tinta)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <span>✅ WhatsApp confirmó el ticket de {ticketListoDomicilio.nombre}.</span>
            <button onClick={cerrarAvisoTicket} style={{ background: 'transparent', color: 'var(--w40)', border: 'none', fontSize: 12, cursor: 'pointer' }}>✕</button>
          </div>
        )}

        {domicilioAgendadoListo && envioDomicilioAgendadoEstado !== 'ok' && (
          <div style={{ background: 'var(--verdeFondo, #e8f4ef)', border: '1px solid var(--verde, #0f8a63)', borderRadius: 14, padding: '10px 14px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: 'var(--tinta)' }}>
              {envioDomicilioAgendadoEstado === 'error'
                ? `⚠️ No se pudo avisar a ${domicilioAgendadoListo.nombre} solo. Puedes intentar de nuevo.`
                : `Costo confirmado. Avisando a ${domicilioAgendadoListo.nombre} por WhatsApp que su domicilio quedó agendado…`}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              {envioDomicilioAgendadoEstado === 'error' && (
                <button onClick={() => enviarDomicilioAgendado(domicilioAgendadoListo.domicilioId)}
                  style={{ background: 'var(--verde, #0f8a63)', color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  💬 Reintentar
                </button>
              )}
              <button onClick={() => { setDomicilioAgendadoListo(null); setEnvioDomicilioAgendadoEstado(null) }}
                style={{ background: 'transparent', color: 'var(--w40)', border: 'none', fontSize: 12, cursor: 'pointer' }}>
                Omitir
              </button>
            </div>
          </div>
        )}
        {domicilioAgendadoListo && envioDomicilioAgendadoEstado === 'ok' && (
          <div style={{ background: 'var(--verdeFondo, #e8f4ef)', border: '1px solid var(--verde, #0f8a63)', borderRadius: 14, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: 'var(--tinta)' }}>
            ✅ Aviso de domicilio agendado enviado a {domicilioAgendadoListo.nombre} por WhatsApp.
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 180, minHeight: 48, background: 'var(--w05)', border: '1px solid var(--w14)', borderRadius: 12, padding: '0 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 16 }}>📅</span>
            <input type="date" value={fecha} onChange={e => setFecha(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--tinta)', fontSize: 15, fontWeight: 600, outline: 'none', cursor: 'pointer' }} />
          </div>
          <a href="/admin/domicilios/ruta"
            style={{ minHeight: 48, background: 'var(--w05)', border: '1px solid var(--w14)', borderRadius: 12, padding: '0 18px', color: 'var(--tinta)', fontSize: 15, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center' }}>
            🗺️ Ruta del día
          </a>
          <button onClick={() => { setMostrarNuevo(!mostrarNuevo); setEntregasSeleccionadas([]); setPedidosCliente([]); setAnticiposCliente([]); setApartadosCliente([]); setApartadosSel({}); setDireccionesCliente([]); setDireccionSeleccionadaId(null) }}
            style={{ minHeight: 48, background: 'var(--marca)', border: 'none', borderRadius: 12, padding: '0 18px', color: 'white', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
            + Nuevo domicilio
          </button>
        </div>

        {mostrarNuevo && (
          <div style={{ background: 'var(--w03)', border: '1px solid rgba(193,85,58,0.2)', borderRadius: 18, padding: 20, marginBottom: 20 }}>
            <div style={{ color: 'var(--tinta)', fontSize: 14, fontWeight: 600, marginBottom: 16 }}>➕ Nuevo domicilio</div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 5 }}>① Cliente *</label>
              <SelectorCliente clientes={clientes} valor={formNuevo.cliente_id}
                onSelect={(__id) => { const e = { target: { value: __id } };
                  const c = clientes.find(cl => String(cl.id) === e.target.value)
                  setFormNuevo({
                    ...formNuevo,
                    cliente_id: e.target.value,
                    direccion: '', colonia: '', referencias: '',
                    celular_contacto: c?.celular_contacto || c?.telefono || '',
                    celular_contacto_adicional: '',
                  })
                  setEntregasSeleccionadas([])
                  setDireccionSeleccionadaId(null)
                  cargarPedidosCliente(e.target.value)
                  cargarDireccionesCliente(e.target.value)
                }} />
            </div>

            {formNuevo.cliente_id && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 8 }}>② Estados de cuenta — del más antiguo al más nuevo</label>
                {entregasCliente.length === 0 ? (
                  <div style={{ background: 'var(--w02)', border: '1px solid var(--w05)', borderRadius: 12, padding: 20, textAlign: 'center', color: 'var(--w30)', fontSize: 12 }}>
                    {apartadosCliente.length > 0 ? 'No tiene estados de cuenta pendientes, solo apartados de tienda' : 'Este cliente no tiene pedidos pendientes'}
                  </div>
                ) : (
                  entregasCliente.map((entrega, index) => {
                    const seleccionada = !!entregasSeleccionadas.find(e => e.fecha === entrega.fecha)
                    const anteriorSeleccionada = index === 0 || !!entregasSeleccionadas.find(e => e.fecha === entregasCliente[index - 1].fecha)
                    return (
                      <EntregaCard key={entrega.fecha} entrega={entrega} esPrimera={index === 0}
                        seleccionada={seleccionada} bloqueada={!anteriorSeleccionada && !seleccionada}
                        anticipos={anticiposCliente.filter(a => a.entrega_id === entrega.entrega_id)}
                        onToggle={() => toggleEntregaNuevo(entrega, index)} />
                    )
                  })
                )}
                {(entregasSeleccionadas.length > 0 || apartadosElegidos.length > 0) && (
                  <div style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)', borderRadius: 10, padding: '8px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <span style={{ color: 'var(--w50)', fontSize: 11 }}>{entregasSeleccionadas.length} entrega{entregasSeleccionadas.length !== 1 ? 's' : ''} seleccionada{entregasSeleccionadas.length !== 1 ? 's' : ''}{apartadosElegidos.length > 0 ? ` + ${apartadosElegidos.length} apartado${apartadosElegidos.length > 1 ? 's' : ''}` : ''}</span>
                    <span style={{ color: 'var(--ambar)', fontSize: 13, fontWeight: 700 }}>{fmt(subtotalSeleccionado)}</span>
                  </div>
                )}
                <ListaPreparacion productos={entregasSeleccionadas.flatMap(e => e.productos)} />
                {apartadosCliente.length > 0 && (
                  <div style={{ marginTop: 12, border: '2px solid var(--marca)', borderRadius: 14, overflow: 'hidden' }}>
                    <div style={{ background: 'rgba(193,85,58,0.08)', padding: '8px 14px', color: 'var(--marca-t)', fontSize: 12, fontWeight: 800, letterSpacing: 0.5 }}>
                      🛍️ APARTADOS DE TIENDA — toca para quitar o agregar
                    </div>
                    {apartadosCliente.map(a => {
                      const sel = !!apartadosSel[a.id]
                      const saldo = Math.max(0, (a.total || 0) - (a.anticipado || 0))
                      return (
                        <div key={a.id} onClick={() => setApartadosSel(p => ({ ...p, [a.id]: !p[a.id] }))}
                          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: '1px solid var(--w06)', cursor: 'pointer', opacity: sel ? 1 : 0.5 }}>
                          <div style={{ flex: 'none', width: 24, height: 24, borderRadius: 6, border: sel ? 'none' : '2px solid var(--w30)', background: sel ? 'var(--marca)' : 'transparent', color: 'white', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{sel ? '✓' : ''}</div>
                          {a.imagen_url
                            ? <img src={a.imagen_url} alt="" style={{ flex: 'none', width: 56, height: 56, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--w15)' }} />
                            : <div style={{ flex: 'none', width: 56, height: 56, borderRadius: 10, background: 'var(--w05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>📦</div>}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ color: 'var(--tinta)', fontSize: 14, fontWeight: 700, lineHeight: 1.3 }}>{a.nombre_producto}</div>
                            <div style={{ color: 'var(--w50)', fontSize: 11.5, marginTop: 2 }}>
                              {a.cantidad} pza · Total {fmt(a.total)}{a.anticipado > 0 ? ` · Anticipo ${fmt(a.anticipado)}` : ''}
                            </div>
                          </div>
                          <div style={{ flex: 'none', color: sel ? 'var(--ambar)' : 'var(--w40)', fontSize: 14, fontWeight: 800 }}>{fmt(saldo)}</div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {(entregasSeleccionadas.length > 0 || apartadosElegidos.length > 0) && (
              <div>
                <div style={{ height: 1, background: 'var(--w06)', marginBottom: 14 }} />
                <label style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 10 }}>③ Datos de entrega</label>

                {direccionesCliente.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 6 }}>📍 Dirección guardada</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {direccionesCliente.map(d => (
                        <div key={d.id} onClick={() => elegirDireccionGuardada(d)}
                          style={{ cursor: 'pointer', border: `1.5px solid ${direccionSeleccionadaId === d.id ? 'var(--marca)' : 'var(--w10)'}`, background: direccionSeleccionadaId === d.id ? 'rgba(193,85,58,0.08)' : 'var(--w03)', borderRadius: 12, padding: '8px 12px', maxWidth: 260 }}>
                          {d.alias && <div style={{ color: direccionSeleccionadaId === d.id ? 'var(--marca)' : 'var(--w60)', fontSize: 11, fontWeight: 700, marginBottom: 2 }}>{d.alias}</div>}
                          <div style={{ color: 'var(--w60)', fontSize: 11, lineHeight: 1.4 }}>{d.direccion}, {d.colonia}</div>
                        </div>
                      ))}
                      <div onClick={elegirDireccionNueva}
                        style={{ cursor: 'pointer', border: `1.5px dashed ${direccionSeleccionadaId === 'nueva' ? 'var(--marca)' : 'var(--w10)'}`, background: direccionSeleccionadaId === 'nueva' ? 'rgba(193,85,58,0.08)' : 'transparent', borderRadius: 12, padding: '8px 12px', display: 'flex', alignItems: 'center', color: direccionSeleccionadaId === 'nueva' ? 'var(--marca)' : 'var(--w40)', fontSize: 11, fontWeight: 600 }}>
                        + Otra dirección
                      </div>
                    </div>
                  </div>
                )}

                <CamposRutaDomicilio form={formNuevo} onChange={(p) => setFormNuevo(f => ({ ...f, ...p }))} />
<div style={{ position: 'sticky', bottom: 0, zIndex: 5, margin: '12px -4px 0', padding: '10px 4px 12px', background: 'linear-gradient(180deg, rgba(245,236,223,0) 0%, #f5ecdf 20%)', borderTop: '1px solid var(--w06)' }}>
<div style={{ marginBottom: 10 }}><ResumenDomicilio direccion={formNuevo.direccion} colonia={formNuevo.colonia} entregas={resumenEntregas} anticipos={resumenAnticipos}  compacto /></div>
<div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={crearDomicilio} disabled={guardando}
                    style={{ flex: 1, background: 'var(--marca)', border: 'none', borderRadius: 10, padding: '10px', color: 'white', fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: guardando ? 0.6 : 1 }}>
                    {guardando ? 'Guardando...' : '✓ Crear domicilio'}
                  </button>
                  <button onClick={() => { setMostrarNuevo(false); setEntregasSeleccionadas([]); setPedidosCliente([]); setAnticiposCliente([]); setApartadosCliente([]); setApartadosSel({}); setDireccionesCliente([]); setDireccionSeleccionadaId(null) }}
                    style={{ background: 'var(--w05)', border: '1px solid var(--w08)', borderRadius: 10, padding: '10px 16px', color: 'var(--w40)', fontSize: 12, cursor: 'pointer' }}>
                    Cancelar
                  </button>
                </div>
</div>
              </div>
            )}

            {!formNuevo.cliente_id && (
              <div style={{ textAlign: 'center', padding: 20, color: 'var(--w25)', fontSize: 12 }}>
                Selecciona un cliente para ver sus estados de cuenta
              </div>
            )}
          </div>
        )}

        {cargando ? (
          <div style={{ textAlign: 'center', color: 'var(--w30)', padding: 40 }}>Cargando...</div>
        ) : domicilios.length === 0 ? (
          <div style={{ background: 'var(--w02)', border: '1px solid var(--w05)', borderRadius: 16, padding: 48, textAlign: 'center', color: 'var(--w30)', fontSize: 13 }}>
            No hay domicilios para este día
          </div>
        ) : (
          <>
          {activos.length === 0 && (
            <div style={{ background: 'rgba(74,222,128,0.12)', border: '1px solid rgba(74,222,128,0.4)', borderRadius: 14, padding: 18, textAlign: 'center', color: 'var(--verde)', fontSize: 17, fontWeight: 800, marginBottom: 10 }}>
              🎉 Ya no falta ningún domicilio
            </div>
          )}
          {activos.map((d, idx) => (
            <div key={d.id} style={{ background: 'var(--sup)', boxShadow: '0 1px 3px rgba(42,33,24,0.08)', border: `1px solid ${d.estado === 'en_camino' ? 'var(--ambar-borde)' : d.estado === 'confirmado' ? 'var(--verde-borde)' : 'var(--w10)'}`, borderRadius: 18, padding: 14, marginBottom: 10, opacity: d.estado === 'cancelado' ? 0.5 : 1 }}>

              {/* Encabezado: cliente y estado */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
                  {ordenRuta[d.id] && (
                    <span style={{ flex: 'none', width: 38, height: 38, borderRadius: 19, background: idx === 0 ? 'var(--marca)' : 'var(--w10)', color: idx === 0 ? 'white' : 'var(--tinta)', fontSize: 18, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{ordenRuta[d.id]}</span>
                  )}
                  <div style={{ minWidth: 0 }}>
                  {idx === 0 && activos.length > 0 && ordenRuta[d.id] && <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--marca)', letterSpacing: 0.5 }}>👉 SIGUE</div>}
                  <div style={{ color: 'var(--tinta)', fontSize: 18, fontWeight: 800, lineHeight: 1.2 }}>{getNombreCliente(d)}</div>
                  {d.es_externo && (
                    <span style={{ display: 'inline-block', marginTop: 6, background: 'rgba(251,191,36,0.15)', color: 'var(--ambar-t)', fontSize: 13, fontWeight: 700, padding: '3px 10px', borderRadius: 8, border: '1px solid rgba(251,191,36,0.4)' }}>
                      🚲 Cliente externo
                    </span>
                  )}
                  </div>
                </div>
                <span style={{ flexShrink: 0, fontSize: 14, fontWeight: 800, padding: '6px 12px', borderRadius: 999,
                  background: d.estado === 'cancelado' ? 'rgba(248,113,113,0.15)' : d.estado === 'entregado' || d.estado === 'confirmado' ? 'rgba(74,222,128,0.18)' : 'rgba(251,191,36,0.2)',
                  color: d.estado === 'cancelado' ? 'var(--rojo-t)' : d.estado === 'entregado' || d.estado === 'confirmado' ? 'var(--verde)' : 'var(--ambar-t)' }}>
                  {d.estado === 'cancelado' ? '❌ Cancelado' : d.estado === 'entregado' ? '✅ Entregado' : d.estado === 'en_camino' ? '🚚 En camino' : d.estado === 'confirmado' ? '✅ Confirmado' : '⏳ Por confirmar'}
                </span>
              </div>

              {/* Si el ticket de verdad salió (según whatsapp_envios), aunque se
                  haya cerrado la página. */}
              {d.estado === 'entregado' && d.ticket_estado && (
                d.ticket_estado === 'ok' ? (
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--verde)', marginBottom: 8 }}>🧾 Ticket confirmado por WhatsApp</div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.45)', borderRadius: 12, padding: '8px 12px', marginBottom: 8 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--rojo-t)' }}>
                      ⚠️ {d.ticket_estado === 'error' ? 'El ticket no llegó por WhatsApp' : 'No se ha mandado el ticket'}
                    </span>
                    <button onClick={() => mostrarTicketDomicilio({ transaccionId: d.ticket_transaccion_id || null, clienteId: d.cliente_id, domicilioId: d.id, nombre: getNombreCliente(d), enServidor: false })}
                      disabled={envioTicketDomicilioEstado === 'enviando'}
                      style={{ background: 'var(--verde, #0f8a63)', color: '#fff', border: 'none', borderRadius: 10, padding: '7px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      💬 Reenviar ticket
                    </button>
                  </div>
                )
              )}

              {/* Cuándo y dónde: la dirección y el teléfono son botones separados */}
              <div style={{ background: 'var(--sup, #fffaf3)', border: '1px solid var(--w10)', borderRadius: 12, padding: '10px 12px', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <span style={{ fontSize: 16 }}>🕐</span>
                  <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--tinta)' }}>{d.horario || 'Sin horario'}</span>
                  <span style={{ fontSize: 13, color: 'var(--w60)' }}>{formatearFecha(d.fecha_preferida)}</span>
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.lat && d.lng ? `${d.lat},${d.lng}` : `${d.direccion || ''}, ${d.colonia || ''}, Hermosillo, Sonora`)}`} target="_blank" rel="noopener noreferrer"
                    style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '8px 12px', borderRadius: 12, textDecoration: 'none', background: 'rgba(59,130,246,0.1)', border: '1.5px solid rgba(59,130,246,0.45)' }}>
                    <span style={{ fontSize: 22 }}>📍</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: 'var(--tinta)', lineHeight: 1.25 }}>
                      {d.direccion}{d.colonia ? `, Col. ${d.colonia}` : ''}
                      {d.referencias && <span style={{ display: 'block', fontWeight: 500, color: 'var(--w60)', fontSize: 13.5, marginTop: 2 }}>{d.referencias}</span>}
                    </span>
                    <span style={{ flex: 'none', fontSize: 13, fontWeight: 800, color: '#2563eb' }}>Mapa ↗</span>
                  </a>
                  {d.celular_contacto && (
                    <a href={`tel:${String(d.celular_contacto).replace(/[^\d+]/g, '')}`}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '8px 12px', borderRadius: 12, textDecoration: 'none', background: 'rgba(74,222,128,0.12)', border: '1.5px solid rgba(74,222,128,0.5)' }}>
                      <span style={{ fontSize: 22 }}>📱</span>
                      <span style={{ flex: 1, fontSize: 16, fontWeight: 700, color: 'var(--tinta)' }}>{d.celular_contacto}</span>
                      <span style={{ flex: 'none', fontSize: 13, fontWeight: 800, color: 'var(--verde)' }}>Llamar</span>
                    </a>
                  )}
                </div>
                {d.instrucciones_acceso && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10, background: 'rgba(251,191,36,0.12)', border: '1px solid rgba(251,191,36,0.4)', borderRadius: 10, padding: '8px 10px' }}>
                    <span style={{ fontSize: 16 }}>🔑</span>
                    <span style={{ fontSize: 14, color: 'var(--tinta)', lineHeight: 1.3 }}><strong>Acceso:</strong> {d.instrucciones_acceso}</span>
                  </div>
                )}
                {d.recibe_nombre && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10 }}>
                    <span style={{ fontSize: 16 }}>🙋</span>
                    <span style={{ fontSize: 14, color: 'var(--tinta)', lineHeight: 1.3 }}><strong>Recibe:</strong> {d.recibe_nombre}</span>
                  </div>
                )}
                {d.notas && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10 }}>
                    <span style={{ fontSize: 16 }}>📝</span>
                    <span style={{ fontSize: 14, color: 'var(--tinta)', lineHeight: 1.3 }}>{d.notas}</span>
                  </div>
                )}
              </div>

              {d.es_externo && d.items_tienda?.length > 0 && (
                <div style={{ background: 'var(--w03)', border: '1px solid var(--w10)', borderRadius: 12, padding: '6px 12px', marginBottom: 8 }}>
                  {d.items_tienda.map((it, i) => (
                    <div key={i} style={{ fontSize: 14.5, color: 'var(--tinta)', padding: '2px 0' }}>{it.nombre} <b>×{it.cantidad}</b></div>
                  ))}
                </div>
              )}

              {['pendiente', 'confirmado', 'en_camino'].includes(d.estado) && prep[d.id] && (
                <PrepararDomicilio preparado={!!prep[d.id].preparado} items={prep[d.id].items} onMarcar={(v) => marcarPreparado(d.id, v)} />
              )}

              {d.estado === 'pendiente' && (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ color: 'var(--tinta)', fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Elige el costo de envío</div>
                  {(() => {
                    const ant = d.cobro_anterior
                    // Si ya se le había cobrado a esta misma dirección, se
                    // marca ese monto; si no, el sugerido por distancia.
                    const marcado = ant ? ant.costo_envio
                      : d.distancia_km != null && Number(d.distancia_km) <= 5 ? 50
                      : d.distancia_km != null && Number(d.distancia_km) <= 15 ? 70 : null
                    return (
                      <>
                        {ant ? (
                          <div style={{ fontSize: 14.5, marginBottom: 10, padding: '8px 12px', borderRadius: 10, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)', color: 'var(--tinta)' }}>
                            🔁 La vez pasada a esta dirección se cobró <strong>{fmt(ant.costo_envio)}</strong>{ant.fecha ? <> ({formatearFecha(ant.fecha)})</> : null}
                          </div>
                        ) : (
                          <div style={{ fontSize: 13.5, marginBottom: 8, color: 'var(--w60)' }}>Primera vez que se cobra envío a esta dirección.</div>
                        )}
                        {d.distancia_km != null && (
                          <div style={{ fontSize: 14.5, marginBottom: 10, color: Number(d.distancia_km) > 15 ? 'var(--rojo-t)' : 'var(--tinta)' }}>
                            📏 {Number(d.distancia_km)} km desde la tienda · {Number(d.distancia_km) > 15 ? 'fuera de la zona de cobertura' : <>sugerido <strong>{Number(d.distancia_km) <= 5 ? '$50' : '$70'}</strong></>}
                          </div>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                          <button onClick={() => confirmarCosto(d, 50)}
                            style={{ background: 'rgba(16,185,129,0.12)', border: marcado === 50 ? '3px solid var(--verde)' : '1px solid rgba(16,185,129,0.3)', borderRadius: 14, padding: '16px 8px', cursor: 'pointer' }}>
                            <div style={{ color: 'var(--verde)', fontSize: 30, fontWeight: 900 }}>$50</div>
                            <div style={{ color: 'var(--w60)', fontSize: 13, fontWeight: 600 }}>Zona corta · 0-5 km</div>
                          </button>
                          <button onClick={() => confirmarCosto(d, 70)}
                            style={{ background: 'rgba(99,102,241,0.12)', border: marcado === 70 ? '3px solid #818cf8' : '1px solid rgba(99,102,241,0.3)', borderRadius: 14, padding: '16px 8px', cursor: 'pointer' }}>
                            <div style={{ color: '#6366f1', fontSize: 30, fontWeight: 900 }}>$70</div>
                            <div style={{ color: 'var(--w60)', fontSize: 13, fontWeight: 600 }}>Zona larga · 5.1+ km</div>
                          </button>
                        </div>
                        {ant && ant.costo_envio > 0 && ![50, 70].includes(ant.costo_envio) && (
                          <button onClick={() => confirmarCosto(d, ant.costo_envio)}
                            style={{ width: '100%', minHeight: 50, marginBottom: 10, background: 'rgba(16,185,129,0.12)', border: '3px solid var(--verde)', borderRadius: 14, color: 'var(--verde)', fontSize: 17, fontWeight: 800, cursor: 'pointer' }}>
                            🔁 Cobrar {fmt(ant.costo_envio)}, igual que la vez pasada
                          </button>
                        )}
                      </>
                    )
                  })()}
                  <button onClick={() => cancelarDomicilio(d)}
                    style={{ width: '100%', minHeight: 46, background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 12, color: 'var(--rojo-t)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                    ❌ Cancelar domicilio
                  </button>
                </div>
              )}

              {d.estado === 'confirmado' && (
                <div style={{ display: 'flex', gap: 10 }}>
                  <button onClick={() => cambiarEstado(d.id, 'en_camino')}
                    style={{ flex: 1, minHeight: 54, background: 'rgba(251,191,36,0.2)', border: '2px solid var(--ambar)', borderRadius: 12, color: 'var(--ambar-t)', fontSize: 17, fontWeight: 800, cursor: 'pointer' }}>
                    🚚 Marcar en camino
                  </button>
                  <button onClick={() => cancelarDomicilio(d)}
                    style={{ minHeight: 54, background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 12, padding: '0 16px', color: 'var(--rojo-t)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                    ❌
                  </button>
                </div>
              )}

              {d.estado === 'en_camino' && (
                compartiendo === d.id ? (
                  <button onClick={detenerUbicacion}
                    style={{ width: '100%', minHeight: 46, marginBottom: 10, background: 'rgba(74,222,128,0.12)', border: '1px solid rgba(74,222,128,0.5)', borderRadius: 12, color: 'var(--verde)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                    📍 Compartiendo tu ubicación con el cliente · toca para parar
                  </button>
                ) : (
                  <button onClick={() => iniciarUbicacion(d.id)}
                    style={{ width: '100%', minHeight: 46, marginBottom: 10, background: 'rgba(251,191,36,0.15)', border: '1px solid var(--ambar)', borderRadius: 12, color: 'var(--ambar-t)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                    📍 Compartir mi ubicación con el cliente
                  </button>
                )
              )}

              {d.estado === 'en_camino' && (
                d.cliente_sale_at ? (
                  <div style={{ marginBottom: 10, padding: '12px 14px', borderRadius: 12, background: 'rgba(74,222,128,0.15)', border: '1px solid rgba(74,222,128,0.5)', color: 'var(--verde)', fontSize: 15, fontWeight: 700 }}>
                    🚪 {d.clientes?.nombre || d.nombre_externo || 'El cliente'} ya sale
                  </div>
                ) : d.aviso_afuera_at ? (
                  <div style={{ marginBottom: 10, fontSize: 13, color: 'var(--verde)', fontWeight: 600 }}>✅ Aviso «¡Llegamos!» enviado · esperando que salga</div>
                ) : (
                  <button onClick={() => avisarLlegada(d.id)}
                    style={{ width: '100%', minHeight: 46, marginBottom: 10, background: 'rgba(96,165,250,0.15)', border: '1px solid rgba(96,165,250,0.6)', borderRadius: 12, color: '#60a5fa', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                    🚪 Ya llegué · avisar al cliente
                  </button>
                )
              )}

              {d.estado === 'en_camino' && cobrando !== d.id && (
                d.es_externo && d.forma_pago_ext === 'anticipado' ? (
                  <button onClick={() => cambiarEstado(d.id, 'entregado')}
                    style={{ width: '100%', minHeight: 56, background: 'rgba(74,222,128,0.2)', border: '2px solid rgba(74,222,128,0.6)', borderRadius: 12, color: 'var(--verde)', fontSize: 17, fontWeight: 800, cursor: 'pointer' }}>
                    ✅ Marcar como entregado (ya pagó anticipado)
                  </button>
                ) : (
                  <button onClick={() => {
                    setCobrando(d.id)
                    setModalMonto1(''); setModalDosMetodos(false); setModalMetodo1('Efectivo'); setModalRecibido(''); setModalMetodo2('Transferencia')
                  }}
                    style={{ width: '100%', minHeight: 56, background: 'rgba(74,222,128,0.2)', border: '2px solid rgba(74,222,128,0.6)', borderRadius: 12, color: 'var(--verde)', fontSize: 17, fontWeight: 800, cursor: 'pointer' }}>
                    {getTotalAPagar(d) === 0 ? '✅ Marcar como entregado (cubierto por anticipos)' : '💳 Registrar cobro y marcar entregado'}
                  </button>
                )
              )}

            </div>
          ))}

          {/* Ya terminados: aparte para que no se mezclen con la ruta */}
          {terminados.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <button type="button" onClick={() => setVerTerminados(v => !v)}
                style={{ width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 14px', borderRadius: 12, border: '1px solid var(--w10)', background: 'var(--w04)', cursor: 'pointer' }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--tinta)' }}>✅ Terminados · {terminados.length}</span>
                <span style={{ fontSize: 20, color: 'var(--w40)' }}>{verTerminados ? '▴' : '▾'}</span>
              </button>
              {verTerminados && terminados.map(d => (
                <div key={d.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: 'var(--w03)', border: '1px solid var(--w08)', borderRadius: 12, padding: '10px 14px', marginTop: 8, opacity: d.estado === 'cancelado' ? 0.6 : 1 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--tinta)' }}>{getNombreCliente(d)}</div>
                    <div style={{ fontSize: 13, color: 'var(--w60)', marginTop: 2 }}>{d.horario}{d.colonia ? ` · ${d.colonia}` : ''}</div>
                  </div>
                  <span style={{ flex: 'none', fontSize: 14, fontWeight: 800, color: d.estado === 'cancelado' ? 'var(--rojo-t)' : 'var(--verde)' }}>
                    {d.estado === 'cancelado' ? '❌ Cancelado' : '✅ Entregado'}
                  </span>
                </div>
              ))}
            </div>
          )}
          </>
        )}
      </div>
    </div>
    {renderModalCobro()}
    </>
  )
}