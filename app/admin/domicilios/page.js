'use client'
// Domicilios: el que sigue en grande, los demás en el orden de la ruta, lo que
// falta preparar y agendar uno nuevo. Aquí viven los datos y el registro del
// cobro; lo que se ve está en app/components/domicilios/.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowUpDown, Copy, Plus, RefreshCw, X } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { hoyLocal, useAvisos } from '@/app/components/pedidos/Piezas'
import { Fecha, diaCorto, pesos } from '@/app/components/caja/Piezas'
import Reparto, { Viejos } from '@/app/components/domicilios/Reparto'
import Preparar from '@/app/components/domicilios/Preparar'
import OrdenRuta from '@/app/components/domicilios/OrdenRuta'
import CobrarEntregar from '@/app/components/domicilios/CobrarEntregar'
import Entregado from '@/app/components/domicilios/Entregado'
import Agendar from '@/app/components/domicilios/Agendar'
import { Caja, Entregas } from '@/app/components/domicilios/Partes'
import { proximosDias } from '@/app/components/domicilios/FechaHorario'
import { MARCA_PAGO, abierto, esperaPago, nombreDe, pagoAnticipado, primerNombre, totalAPagar } from '@/lib/domicilios/cuentas'
import { prepararSonido } from '@/lib/pos/sonidoCobro'

const pedir = (url, cuerpo) => fetch(url, cuerpo && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(r => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta de nuevo.' }))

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

// Posición actual del celular. Si no hay permiso o tarda, regresa null y el
// servidor usa la tienda o una hora aproximada.
const posicion = (timeout, maximumAge) => new Promise(resolve => {
  if (!navigator.geolocation) return resolve(null)
  navigator.geolocation.getCurrentPosition(
    p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
    () => resolve(null),
    { enableHighAccuracy: true, maximumAge, timeout }
  )
})

const nuevaClave = () => `${Date.now()}-${Math.random()}`
const haceDiezSegundos = () => new Date(Date.now() - 10000).toISOString()

// Dos notas cortas: el cliente tocó "Ya salgo" en el aviso de WhatsApp.
const sonarYaSale = () => {
  try { navigator.vibrate?.([300, 150, 300]) } catch {}
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    ;[880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.25
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination)
      g.gain.setValueAtTime(0.25, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
      o.start(t); o.stop(t + 0.25)
    })
  } catch {}
}

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']
const mensajeCancelado = d => {
  const [a, m, dia] = (d.fecha_preferida || '').split('-').map(Number)
  return [
    `Hola ${nombreDe(d)} 👋`, '',
    `Te informamos que tu domicilio${dia ? ` agendado para el ${dia} ${MESES[m - 1]} ${a}` : ''} ha sido cancelado. 😔`, '',
    'Por favor comunícate con nosotros para volver a reagendar tu entrega en la fecha que más te convenga — con gusto te ayudamos a encontrar el mejor horario. 📅', '',
    '¡Gracias por tu comprensión y seguimos en contacto!',
    '— Denog USA Compras 📦',
  ].join('\n')
}

// Se arma hasta estar en el navegador: el servidor no sabe qué día es aquí.
const nada = () => () => {}
export default function AdminDomicilios() {
  const listo = useSyncExternalStore(nada, () => true, () => false)
  return listo ? <Domicilios /> : <main className="pv ct cj dm" />
}

function Domicilios() {
  const [tab, setTab] = useState('rep')
  const [hoy, setHoy] = useState(hoyLocal)
  const [fecha, setFecha] = useState(hoyLocal)
  const [datos, setDatos] = useState(null)   // { fecha, domicilios, paradas, enlaces, sin_ubicar } o { fecha, error }
  const [prep, setPrep] = useState({})       // { [domicilio_id]: { items, preparado } }
  const [panel, setPanel] = useState(null)   // { fecha, cobrado, abiertos }
  const [ventana, setVentana] = useState(() => (new URLSearchParams(window.location.search).has('ruta') ? { t: 'orden' } : null)) // { t, id }
  const [venta, setVenta] = useState(null)   // lo que enseña la pantalla "Entregado"
  const [ticket, setTicket] = useState(null) // { clave, transaccionId, clienteId, domicilioId, nombre, desde, enServidor }
  const [ticketEstado, setTicketEstado] = useState(null) // null | 'enviando' | 'ok' | 'error'
  const [avisoFallo, setAvisoFallo] = useState(null)     // { id, nombre } a quien no le llegó "domicilio agendado"
  const [ocupado, setOcupado] = useState([])             // ids de domicilio con algo guardándose, o 'ruta'
  // Ubicación en vivo del repartidor (la ve el cliente en su link de seguimiento)
  const [compartiendo, setCompartiendo] = useState(null)
  const { avisar, preguntar, mensajes } = useAvisos()
  const watchRef = useRef(null)
  const ultimoEnvioRef = useRef(0)
  const ticketActualRef = useRef(null)
  const ventaRef = useRef(null)
  const cobroEnCursoRef = useRef(false)
  const candados = useRef(new Set())
  const salidosAvisadosRef = useRef(new Set())
  // Si se cambia rápido de día, solo vale la última respuesta.
  const turno = useRef(0)

  const cargar = useCallback(async () => {
    const n = ++turno.current
    const otros = ['carga', 'panel'].map(que => pedir(`/api/domicilios/${que}?fecha=${fecha}`))
    const [l, r] = await Promise.all([pedir(`/api/domicilios/listar?fecha=${fecha}`), pedir(`/api/domicilios/ruta?fecha=${fecha}`)])
    if (n !== turno.current) return
    if (!l.ok) {
      // Con datos ya en pantalla no se borran por una falla de señal.
      setDatos(a => (a?.fecha === fecha && !a.error ? a : { fecha, error: l.mensaje || 'No se pudieron leer los domicilios' }))
      return
    }
    setDatos(a => ({
      fecha, domicilios: l.domicilios,
      ...(r.ok ? { paradas: r.paradas || [], enlaces: r.enlaces || [], sin_ubicar: r.sin_ubicar || [] }
        : a?.fecha === fecha && a.paradas ? { paradas: a.paradas, enlaces: a.enlaces, sin_ubicar: a.sin_ubicar } : { paradas: [], enlaces: [], sin_ubicar: [] }),
    }))
    const [c, p] = await Promise.all(otros)
    if (n !== turno.current) return
    if (c.ok) setPrep(Object.fromEntries(c.domicilios.map(x => [x.id, { items: x.items, preparado: x.preparado }])))
    if (p.ok) setPanel({ ...p, fecha })
  }, [fecha])

  // Lo que termina después de una espera (un aviso, un cobro) recarga el día que
  // esté en pantalla en ese momento, no el de cuando empezó.
  const cargarRef = useRef(cargar)
  useEffect(() => { cargarRef.current = cargar; cargarRef.current() }, [cargar])
  const recargar = () => cargarRef.current()
  // Al volver de Google Maps o de una llamada se actualiza; si ya es otro día, pasa a hoy.
  useEffect(() => {
    const volver = () => {
      if (document.hidden) return
      const h = hoyLocal()
      if (h !== hoy) { setHoy(h); if (fecha === hoy) { setFecha(h); return } }
      cargar()
    }
    document.addEventListener('visibilitychange', volver)
    return () => document.removeEventListener('visibilitychange', volver)
  }, [hoy, fecha, cargar])

  const listos = datos?.fecha === fecha && !datos.error
  const domicilios = listos ? datos.domicilios : null

  // Mientras haya domicilios en camino se refresca solo cada 15 s, y suena si
  // un cliente toca "Ya salgo" en el aviso de WhatsApp.
  useEffect(() => {
    const enCamino = (domicilios || []).filter(d => d.estado === 'en_camino')
    const nuevos = enCamino.filter(d => d.cliente_sale_at && !salidosAvisadosRef.current.has(d.id))
    if (nuevos.length) { nuevos.forEach(d => salidosAvisadosRef.current.add(d.id)); sonarYaSale() }
    if (!enCamino.length) return
    const t = setInterval(async () => {
      const n = turno.current
      const r = await pedir(`/api/domicilios/listar?fecha=${fecha}`)
      if (r.ok && n === turno.current) setDatos(a => (a?.fecha === fecha ? { ...a, domicilios: r.domicilios } : a))
    }, 15000)
    return () => clearInterval(t)
  }, [domicilios, fecha])

  /* ── Ubicación en vivo ── */
  const detenerUbicacion = () => {
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current)
    watchRef.current = null
    setCompartiendo(null)
  }
  const iniciarUbicacion = id => {
    if (!navigator.geolocation) { avisar('Este celular no permite compartir ubicación.', true); return }
    detenerUbicacion()
    setCompartiendo(id)
    watchRef.current = navigator.geolocation.watchPosition(
      pos => {
        const ahora = Date.now()
        if (ahora - ultimoEnvioRef.current < 8000) return
        ultimoEnvioRef.current = ahora
        pedir('/api/domicilios/ubicacion', { id, lat: pos.coords.latitude, lng: pos.coords.longitude })
      },
      () => { avisar('No pudimos leer tu ubicación. Activa el permiso de ubicación del navegador.', true); detenerUbicacion() },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    )
  }
  useEffect(() => () => {
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current)
  }, [])

  /* ── Ticket por WhatsApp ── */
  // Con la pantalla "Entregado" abierta se ve ahí; si ya la cerró, se avisa.
  const ticketListo = (t, error = null) => {
    setTicketEstado(error ? 'error' : 'ok')
    if (!ventaRef.current) avisar(error ? `El ticket de ${t.nombre} no le llegó por WhatsApp. ${error}` : `WhatsApp confirmó el ticket de ${t.nombre}`, !!error)
    recargar()
  }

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
        if (data?.estado === 'ok') { ticketListo(ticket); return }
        if (data?.estado === 'error') { ticketListo(ticket, data.error || 'WhatsApp no lo entregó.'); return }
      } catch { /* sin señal: se vuelve a preguntar */ }
    }
    if (ticketActualRef.current !== ticket.clave) return
    ticketListo(ticket, 'No se confirmó el envío.')
  }

  // Mandarlo a mano (botón Reintentar / Reenviar). La respuesta llega hasta que
  // Meta aceptó o rechazó el mensaje, así que es confirmación real.
  const reenviarTicketDomicilio = async (ticket) => {
    if (!ticket?.transaccionId && !ticket?.clienteId) return
    setTicketEstado('enviando')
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
      if (ticketActualRef.current !== ticket.clave) { recargar(); return }
      ticketListo(ticket, data?.ok ? null : (data?.mensaje || 'No se pudo enviar.'))
    } catch {
      if (ticketActualRef.current === ticket.clave) ticketListo(ticket, 'Sin conexión.')
    }
  }

  // Cada entrega nueva empieza de cero (ya no se arrastra el estado de la
  // anterior).
  const mostrarTicketDomicilio = (ticket) => {
    const conClave = { ...ticket, clave: nuevaClave() }
    ticketActualRef.current = conClave.clave
    setTicketEstado('enviando')
    setTicket(conClave)
    if (conClave.enServidor) confirmarTicketDomicilio(conClave)
    else reenviarTicketDomicilio(conClave)
  }

  /* ── Cambios de estado ── */
  // Una sola acción a la vez por domicilio, para que un doble toque no repita.
  const conCandado = async (id, f) => {
    if (candados.current.has(id)) return
    candados.current.add(id)
    setOcupado([...candados.current])
    try { return await f() } finally { candados.current.delete(id); setOcupado([...candados.current]) }
  }

  const avisarAgendado = async ({ id, nombre }) => {
    const r = await pedir('/api/whatsapp/enviar-domicilio-agendado', { domicilio_id: id })
    setAvisoFallo(r.ok ? null : { id, nombre })
    if (r.ok) avisar(`Le avisamos a ${nombre} por WhatsApp que su domicilio quedó agendado`)
    else avisar(`El costo quedó, pero no se pudo avisar a ${nombre}`, true)
  }

  const confirmarCosto = (d, costo_envio) => conCandado(d.id, async () => {
    const r = await pedir('/api/domicilios/actualizar', { id: d.id, estado: 'confirmado', costo_envio, total: (d.subtotal || 0) + costo_envio })
    if (r.ok) { avisar(`Envío de ${pesos(costo_envio)} confirmado`); avisarAgendado({ id: d.id, nombre: primerNombre(d) }) }
    else avisar('No se pudo confirmar el costo: ' + (r.mensaje || 'intenta de nuevo'), true)
    await recargar()
  })

  const cambiarEstado = (d, estado) => conCandado(d.id, async () => {
    if (estado === 'en_camino') iniciarUbicacion(d.id)
    else if (compartiendo === d.id) detenerUbicacion()
    const pos = estado === 'en_camino' ? await posicion(4000, 60000) : null
    const r = await pedir('/api/domicilios/actualizar', { id: d.id, estado, ...(pos || {}) })
    if (!r.ok) avisar('No se guardó: ' + (r.mensaje || 'intenta de nuevo'), true)
    else if (estado === 'en_camino') avisar(r.avisoEnCamino?.ok ? `Le avisamos a ${primerNombre(d)} que vas en camino` : `Vas en camino con ${primerNombre(d)}`)
    await recargar()
    return r.ok
  })

  // Ya se pasó con él y su pago no llega: no se cierra ni se registra cobro,
  // solo sale de la ruta para seguir con otro.
  const dejarPendiente = (d, si) => conCandado(d.id, async () => {
    const r = await pedir('/api/domicilios/carga', { domicilio_id: d.id, clave: MARCA_PAGO, marcado: si })
    if (!r.ok) { avisar('No se guardó: ' + (r.mensaje || 'intenta de nuevo'), true); return }
    if (si && compartiendo === d.id) detenerUbicacion()
    setVentana(null)
    avisar(si ? `${primerNombre(d)} quedó pendiente de pago` : `${primerNombre(d)} regresó a la ruta`)
    await recargar()
    if (si) window.scrollTo(0, 0)
  })

  const avisarLlegada = d => conCandado(d.id, async () => {
    const r = await pedir('/api/domicilios/avisar-llegada', { id: d.id })
    if (!r.ok) avisar(r.mensaje || 'No se pudo mandar el aviso', true)
    await recargar()
  })

  const marcarPreparado = async (id, valor) => {
    const poner = v => setPrep(p => ({ ...p, [id]: { ...p[id], preparado: v } }))
    poner(valor)
    const r = await pedir('/api/domicilios/carga', { domicilio_id: id, preparado: valor })
    if (!r.ok) { poner(!valor); avisar('No se guardó. Intenta de nuevo.', true) }
  }

  const ubicar = (d, enlace) => conCandado(d.id, async () => {
    const r = await pedir('/api/domicilios/ubicar', { id: d.id, enlace: enlace || undefined })
    avisar(r.ok ? 'Ya entra en la ruta' : r.mensaje || 'No se pudo ubicar', !r.ok)
    await recargar()
  })

  const aplazar = (d, dia) => conCandado(d.id, async () => {
    const r = await pedir('/api/domicilios/aplazar', { id: d.id, fecha: dia })
    if (!r.ok) { avisar(r.mensaje || 'No se pudo pasar a otro día', true); return }
    if (compartiendo === d.id) detenerUbicacion()
    setVentana(null)
    avisar(`${primerNombre(d)} pasó al ${diaCorto(r.fecha)}${r.horario ? `, ${r.horario}` : ''}. No se le avisó.`)
    await recargar()
  })

  const cancelar = async d => {
    if (!await preguntar({ titulo: `¿Cancelar el domicilio de ${nombreDe(d)}?`, texto: 'Ya no sale en la ruta. Después puedes copiar un mensaje para avisarle.', si: 'Sí, cancelar', no: 'No', peligro: true })) return
    await conCandado(d.id, async () => {
      const r = await pedir('/api/domicilios/actualizar', { id: d.id, estado: 'cancelado' })
      if (!r.ok) { avisar('No se pudo cancelar: ' + (r.mensaje || 'intenta de nuevo'), true); return }
      if (compartiendo === d.id) detenerUbicacion()
      setVentana({ t: 'cancelado', texto: mensajeCancelado(d), nombre: primerNombre(d) })
      await recargar()
    })
  }

  /* ── Orden de la ruta ── */
  const guardarOrden = (ids, auto) => conCandado('ruta', async () => {
    // Se ve movido al momento; recargar() trae las horas nuevas.
    setDatos(a => ({ ...a, paradas: ids.map((id, i) => ({ ...a.paradas.find(p => p.id === id), orden: i + 1 })) }))
    const r = await pedir('/api/domicilios/orden', { ids, auto })
    if (!r.ok) avisar(r.mensaje || 'No se guardó el orden', true)
    await recargar()
  })
  const reacomodar = () => conCandado('ruta', async () => {
    const pos = await posicion(6000, 30000)
    const r = await pedir('/api/domicilios/reacomodar', { fecha, ...(pos || {}) })
    if (!r.ok) avisar(r.mensaje || 'No se pudo acomodar', true)
    else avisar(r.fuente === 'ubicacion' ? 'Listo, primero lo más cercano a ti' : 'No pude leer tu ubicación, así que la acomodé desde la tienda')
    await recargar()
  })

  /* ── Cobro y entrega ── */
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
    try { return await conCandado(d.id, () => registrarPagoUnaVez(d, montos)) }
    catch { avisar('Se cortó la conexión a medio cobro. Antes de cobrar otra vez, revisa en Caja si ya quedó registrado.', true) }
    finally { cobroEnCursoRef.current = false }
  }

  const registrarPagoUnaVez = async (d, { metodo1: m1, monto1, metodo2: m2, monto2, recibido: conCuanto }) => {
    const debe = totalAPagar(d)

    // External domicilio: simple path — record payment info and mark as entregado
    if (d.es_externo) {
      const montoTotal = monto1 + (monto2 || 0)
      const metodoLabel = monto2 > 0 ? `${m1} + ${m2}` : m1
      await fetch('/api/domicilios/actualizar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: d.id, estado: 'entregado', monto_cobrado_ext: montoTotal, metodo_cobrado_ext: metodoLabel })
      })
      recargar()
      return { total: debe }
    }

    if (debe === 0) {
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
        avisar('No se cerró el domicilio: ' + fallas.join(' '), true)
        recargar()
        return
      }
      const desdeTicket = haceDiezSegundos()
      const resCierre = await fetch('/api/domicilios/actualizar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // Ya estaba pagado: sin cobro no hay transacción, pero el cliente
        // necesita su evidencia de entrega. La manda el servidor.
        body: JSON.stringify({ id: d.id, estado: 'entregado', enviar_ticket_entrega: !!d.cliente_id })
      }).then(r => r.json()).catch(() => null)
      if (d.cliente_id) {
        mostrarTicketDomicilio({ transaccionId: null, clienteId: d.cliente_id, domicilioId: d.id, nombre: nombreDe(d), desde: desdeTicket, enServidor: !!resCierre?.ticket_en_servidor })
      }
      recargar()
      return { total: debe }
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
    const problema = fallasEntrega.length > 0 ? 'El cobro quedó, pero no se pudo marcar todo como entregado: ' + fallasEntrega.join(' ') : null

    // El folio se pide hasta aquí: cuando el cobro ya quedó. Si algo tronó a
    // medias, no se gasta un número y la numeración no queda con huecos.
    if (pagosCreados.length > 0) {
      const recibido = Number(conCuanto) || null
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
        mostrarTicketDomicilio({ transaccionId: datosTx.id, clienteId: d.cliente_id, domicilioId: d.id, nombre: nombreDe(d), enServidor: !!datosTx.ticket_en_servidor })
      }
    }

    await fetch('/api/domicilios/actualizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id, estado: 'entregado' })
    })

    recargar()
    return { total: totalPago, problema }
  }

  const mostrarEntregado = (d, boton, { total, cambio = 0, problema }) => {
    const r = boton.getBoundingClientRect()
    if (compartiendo === d.id) detenerUbicacion()
    ventaRef.current = d.id
    setVentana(null)
    setVenta({ id: d.id, nombre: nombreDe(d), total, cambio, problema, conTicket: !d.es_externo, desde: { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
  }
  const confirmarCobro = async (d, montos, boton) => {
    prepararSonido()
    const hecho = await registrarPago(d, montos)
    if (!hecho) return
    const enEfectivo = montos.metodo1 === 'Efectivo' ? (Number(montos.recibido) || 0) - montos.monto1 : 0
    mostrarEntregado(d, boton, { ...hecho, cambio: Math.max(0, Math.round(enEfectivo * 100) / 100) })
  }
  const empezarCobro = async (d, boton) => {
    if (!pagoAnticipado(d)) { setVentana({ t: 'cobro', id: d.id }); return }
    // Externo que ya pagó todo: se entrega directo.
    prepararSonido()
    if (await cambiarEstado(d, 'entregado')) mostrarEntregado(d, boton, { total: 0 })
  }

  /* ── Lo que se ve ── */
  const paradas = Object.fromEntries((datos?.paradas || []).map(p => [p.id, p]))
  const lugar = d => paradas[d.id]?.orden ?? 999
  const de = estado => (domicilios || []).filter(d => d.estado === estado)
  const v = {
    activos: (domicilios || []).filter(x => abierto(x) && !esperaPago(x)).sort((a, b) => lugar(a) - lugar(b)),
    porPagar: (domicilios || []).filter(esperaPago),
    entregados: de('entregado'), cancelados: de('cancelado'),
    prep, paradas, orden: datos?.paradas || [], enlaces: datos?.enlaces || [], sinUbicar: new Set(datos?.sin_ubicar || []),
    cobrado: panel?.fecha === fecha ? panel.cobrado : null,
    viejos: (panel?.abiertos || []).filter(d => d.fecha !== fecha),
    ocupado, compartiendo, avisoFallo, enviando: ticketEstado === 'enviando' ? ticket?.domicilioId : null,
    piezas: d => prep[d.id]?.items || (d.items_tienda || []).map((it, i) => ({ clave: `t:${i}`, nombre: it.nombre, cantidad: it.cantidad || 1, origen: 'tienda' })),
  }
  const abre = t => d => setVentana({ t, id: d?.id })
  const acc = {
    costo: confirmarCosto, salir: d => cambiarEstado(d, 'en_camino'), llegue: avisarLlegada, cobrar: empezarCobro, pendiente: dejarPendiente, ubicar,
    compartir: (d, si) => (si ? iniciarUbicacion(d.id) : detenerUbicacion()),
    ver: abre('lleva'), mas: abre('mas'), orden: () => abre('orden')(), viejos: () => abre('viejos')(), reavisar: avisarAgendado,
    ticket: d => mostrarTicketDomicilio({ transaccionId: d.ticket_transaccion_id || null, clienteId: d.cliente_id, domicilioId: d.id, nombre: nombreDe(d), enServidor: false }),
  }
  const faltan = v.activos.filter(d => prep[d.id] && !prep[d.id].preparado).length
  const cerrar = () => setVentana(null)
  const d = ventana?.id && (domicilios || []).find(x => x.id === ventana.id)
  const enRuta = v.activos.filter(x => paradas[x.id])
  const sigue = venta && v.activos.find(x => x.id !== venta.id)

  return (
    <main className="pv ct cj dm">
      <div className="pv-marco">
        <Encabezado seccion="Domicilios" titulo={tab === 'rep' ? 'Reparto' : 'Preparar'} pestanas={[['rep', 'Reparto'], ['pre', 'Preparar']]} tab={tab} onTab={setTab} cuenta={faltan ? { pre: faltan } : {}}>
          <Fecha futuro valor={fecha} hoy={hoy} onCambiar={setFecha} />
          <button type="button" className="pv-btn dm-nuevo" onClick={() => setVentana({ t: 'nuevo' })}><Plus size={22} aria-hidden /><span>Agendar<em> domicilio</em></span></button>
        </Encabezado>
        {!listos ? (
          <section className="pv-vidrio cj-espera" role={datos?.fecha === fecha ? 'alert' : 'status'}>
            {datos?.fecha === fecha ? <>{datos.error}<button type="button" className="pv-claro" onClick={recargar}><RefreshCw size={17} aria-hidden /> Reintentar</button></> : 'Cargando los domicilios…'}
          </section>
        ) : tab === 'rep' ? <Reparto key={fecha} v={v} acc={acc} /> : <Preparar v={v} onMarcar={marcarPreparado} />}
      </div>

      {ventana?.t === 'nuevo' && <Agendar avisar={avisar} onCerrar={cerrar} onCreado={dia => { cerrar(); avisar(`Agendado para ${dia === hoy ? 'hoy' : `el ${diaCorto(dia)}`}. Falta confirmar el envío.`); recargar() }} />}
      {ventana?.t === 'viejos' && <Caja titulo="Siguen abiertos" onCerrar={cerrar}><Viejos lista={v.viejos} onDia={f => { cerrar(); setTab('rep'); setFecha(f) }} /></Caja>}
      {ventana?.t === 'orden' && listos && enRuta.length > 0 && <OrdenRuta paradas={enRuta} manual={v.orden.some(p => p.manual)} guardando={ocupado.includes('ruta')} onOrden={guardarOrden} onCerca={reacomodar} onCerrar={cerrar} />}
      {ventana?.t === 'cancelado' && (
        <Caja titulo={`Avísale a ${ventana.nombre}`} onCerrar={cerrar}>
          <p className="cj-su">El domicilio quedó cancelado. Copia este mensaje y pégalo en WhatsApp.</p>
          <p className="dm-texto">{ventana.texto}</p>
          <button type="button" className="pv-btn dm-g" onClick={() => navigator.clipboard.writeText(ventana.texto).then(() => { cerrar(); avisar('Mensaje copiado') }, () => avisar('No se pudo copiar. Selecciona el texto y cópialo.', true))}><Copy size={20} aria-hidden />Copiar mensaje</button>
        </Caja>
      )}
      {ventana?.t === 'lleva' && d && <Caja titulo={`Lo que lleva ${primerNombre(d)}`} onCerrar={cerrar}><Entregas items={v.piezas(d)} /></Caja>}
      {ventana?.t === 'mas' && d && (
        <Caja titulo={nombreDe(d)} onCerrar={cerrar}>
          <h3>Pasar a otro día</h3>
          <div className="dm-chips">
            {proximosDias().filter(x => x.f !== d.fecha_preferida).slice(0, 5).map(x => <button key={x.f} type="button" className="dm-chip" disabled={ocupado.includes(d.id)} onClick={() => aplazar(d, x.f)}>{x.texto}</button>)}
            <label className="dm-chip dm-otra">Otro día<input type="date" min={hoy} value={ventana.dia || ''} aria-label="Otro día" onChange={e => setVentana({ ...ventana, dia: e.target.value })} /></label>
          </div>
          {ventana.dia && <button type="button" className="pv-btn dm-g" disabled={ocupado.includes(d.id)} onClick={() => aplazar(d, ventana.dia)}>Pasar al {diaCorto(ventana.dia)}</button>}
          <p className="cj-su">Sigue pendiente y no se le avisa al cliente.</p>
          {enRuta.length > 1 && <button type="button" className="pv-claro dm-g" onClick={() => setVentana({ t: 'orden' })}><ArrowUpDown size={20} aria-hidden />Cambiar el orden de la ruta</button>}
          <button type="button" className="pv-claro dm-g dm-rojo" disabled={ocupado.includes(d.id)} onClick={() => cancelar(d)}><X size={20} aria-hidden />Cancelar domicilio</button>
        </Caja>
      )}
      {ventana?.t === 'cobro' && d && <CobrarEntregar key={d.id} d={d} piezas={v.piezas(d)} ocupado={ocupado.includes(d.id)} onAplicado={recargar} onCerrar={cerrar} onConfirmar={(m, b) => confirmarCobro(d, m, b)} onDejar={d.estado === 'en_camino' && !esperaPago(d) ? () => dejarPendiente(d, true) : null} />}
      {venta && <Entregado venta={venta} sigue={sigue} orden={sigue && paradas[sigue.id]?.orden} ticket={venta.conTicket && ticket?.domicilioId === venta.id ? ticketEstado : null}
        onReenviar={() => reenviarTicketDomicilio(ticket)} onCerrar={() => { ventaRef.current = null; setVenta(null); window.scrollTo(0, 0) }} />}
      {mensajes}
    </main>
  )
}
