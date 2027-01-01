'use client'
import { useState, useEffect, useMemo, useRef, Fragment } from 'react'
import { supabase } from '../../../lib/supabase'
import FotoPedido from '../../components/FotoPedido'
import { clay } from '../../../lib/theme/colors'
import { zonaDe, ordenarPorZona, normalizar } from '../../../lib/zonas'
import { separarTalla } from '../../../lib/tallas'
import EtiquetasBolsa from '../../components/EtiquetasBolsa'

const TIPO_EMPAQUE = {
  chico:   { label: 'Chico',   sub: 'Bolsa blanca o cartón', icon: '🥡', color: 'var(--azul)' },
  mediano: { label: 'Mediano', sub: 'Bolsa blanca',          icon: '🛍️', color: 'var(--ambar)' },
  grande:  { label: 'Grande',  sub: 'Bolsa TJ Maxx',         icon: '🛒', color: '#fb923c' },
}

export default function Empacado() {
  const [entregas, setEntregas] = useState([])
  const [entregaId, setEntregaId] = useState('')
  const [pedidos, setPedidos] = useState([])
  const [cargando, setCargando] = useState(false)
  const [tab, setTab] = useState('empacado') // 'empacado' | 'nollego' | 'fragil' | 'pendiente'
  const [indice, setIndice] = useState(0)
  const [procesando, setProcesando] = useState(false)
  const [fotoModal, setFotoModal] = useState(null)
  // Con 125 clientes en una entrega, la única forma de llegar a uno era pasar
  // páginas. Si alguien pregunta "¿y la bolsa de Fátima?", había que darle a
  // "Sig" cuarenta veces.
  const [busqueda, setBusqueda] = useState('')
  // Fotos firmadas, por id de pedido. Se piden sólo las del cliente en pantalla
  // (y las del siguiente, para que al avanzar ya estén). Antes se firmaban las
  // 384 de la entrega para mostrar las 2 de la primera bolsa.
  const [fotos, setFotos] = useState({})

  // ── En equipo: quién está conectado, su tramo y en qué cliente va ──────
  const [yo, setYo] = useState('')
  const [equipo, setEquipo] = useState([])
  // Cuántos equipos empacan esta entrega (lo comparte el servidor) y cambio de
  // número pendiente de confirmar.
  const [planEquipos, setPlanEquipos] = useState(null)
  const [cambiarA, setCambiarA] = useState(null)
  const [aviso, setAviso] = useState('')
  // Piezas ya contadas en cada artículo: { [pedido.id]: n }, y artículos que el
  // recolector ya trajo: { [pedido.id]: true }. Viven en el servidor
  // (empacado_conteo) para que el empacador y su recolector vean lo mismo.
  const [conteo, setConteo] = useState({})
  const [recogidos, setRecogidos] = useState({})
  // Equipo de dos: uno empaca (computadora) y otro recoge (celular). Se recuerda
  // en este navegador. equipo: null = trabajo solo.
  // elegido: ya dijo en qué equipo está (o que trabaja solo) en esta entrega.
  const [pareja, setPareja] = useState({ equipo: null, rol: 'empacador', elegido: false })
  const [parejas, setParejas] = useState([])
  const [eligiendo, setEligiendo] = useState(false)
  const [seguir, setSeguir] = useState(true)
  const canalRef = useRef(null)
  const rtOk = useRef(false)
  const tickRef = useRef(() => {})
  const [faltaContar, setFaltaContar] = useState(false)
  const [avisoEmpaque, setAvisoEmpaque] = useState(false) // tocó "Cliente empacado" sin elegir bolsa
  const selectorEmpaqueRef = useRef(null)
  const [editando, setEditando] = useState(null)   // { id, texto, guardando, error }
  const [editPiezas, setEditPiezas] = useState(null) // { id, n, guardando, error }
  const [etiquetasAbierto, setEtiquetasAbierto] = useState(false)
  // En el celular la pantalla se arma distinto: todo a lo ancho, sin columnas
  // apretadas, y el botón de "Cliente empacado" fijo abajo para no tener que
  // bajar hasta el final de la bolsa cada vez.
  const [movil, setMovil] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const f = () => setMovil(mq.matches)
    f()
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  const escribiendo = useRef(0)       // cambios míos en vuelo: el sondeo no los pisa
  const vivoRef = useRef({})

  useEffect(() => {
    fetch('/api/entregas').then(r => r.json()).then(d => {
      if (d.ok && (d.entregas || []).length > 0) {
        // Más reciente primero para elegir; el respaldo se calcula por fecha
        // y no por posición, que con la lista invertida daría la más vieja.
        const ordenadas = [...(d.entregas || [])].sort((a, b) => (b.fecha_entrega || '').localeCompare(a.fecha_entrega || ''))
        setEntregas(ordenadas)
        const futuras = d.entregas
          .filter(e => e.estado === 'futura')
          .sort((a, b) => new Date(a.fecha_entrega) - new Date(b.fecha_entrega))
        setEntregaId(String((futuras[0] || ordenadas[0]).id))
      }
    })
  }, [])

  useEffect(() => {
    if (!entregaId) return
    cargarPedidos()
  }, [entregaId])

  const cargarPedidos = async (silencioso = false) => {
    if (!silencioso) setCargando(true)
    const res = await fetch(`/api/reportes/pedidos?entrega_id=${entregaId}&fotos=no`)
    const data = await res.json()
    const ps = data.ok ? data.pedidos || [] : []
    setPedidos(ps)
    if (!silencioso) {
      setFotos({})
      setIndice(0)
      setCargando(false)
    }
  }

  // En qué equipo estoy se recuerda en este navegador, por entrega. El conteo
  // y el número de equipos llegan del servidor con el sondeo.
  useEffect(() => {
    if (!entregaId) return
    setConteo({}); setRecogidos({}); setPlanEquipos(null); setCambiarA(null)
    let p = null
    try { p = JSON.parse(localStorage.getItem(`empacado_pareja_${entregaId}`) || 'null') } catch {}
    const valido = p && (p.equipo === null || (Number.isInteger(p.equipo) && p.equipo >= 1 && p.equipo <= 6))
    setPareja(valido ? { equipo: p.equipo, rol: p.rol === 'recolector' ? 'recolector' : 'empacador', elegido: true } : { equipo: null, rol: 'empacador', elegido: false })
    setEligiendo(!valido)
  }, [entregaId])
  const guardarPareja = (p) => {
    const nueva = { ...p, elegido: true }
    setPareja(nueva)
    setSeguir(true)
    setEligiendo(false)
    setCambiarA(null)
    try { localStorage.setItem(`empacado_pareja_${entregaId}`, JSON.stringify(nueva)) } catch {}
    setTimeout(() => tickRef.current(), 0)
  }
  const guardarPlan = async (n) => {
    setPlanEquipos(n)
    setCambiarA(null)
    try {
      const res = await fetch('/api/empacado/plan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entrega_id: entregaId, equipos: n }),
      })
      const data = await res.json()
      if (data.ok) avisarCambio()
      else setAviso(data.mensaje || 'No se pudo guardar el número de equipos.')
    } catch { setAviso('No se pudo guardar el número de equipos. Revisa tu conexión.') }
  }

  // Aviso al instante a los demás teléfonos y computadoras de esta entrega
  // (Supabase Realtime). Sólo dice "algo cambió": cada quien vuelve a pedir los
  // datos a nuestro servidor, que sí revisa la sesión.
  const avisarCambio = () => {
    try { canalRef.current?.send({ type: 'broadcast', event: 'cambio', payload: {} }) } catch {}
  }
  useEffect(() => {
    if (!entregaId) return
    let espera = null
    const canal = supabase.channel(`empacado-${entregaId}`, { config: { broadcast: { self: false } } })
    canal.on('broadcast', { event: 'cambio' }, () => {
      clearTimeout(espera)
      espera = setTimeout(() => tickRef.current(), 250)
    })
    canal.subscribe(st => { rtOk.current = st === 'SUBSCRIBED' })
    canalRef.current = canal
    return () => { clearTimeout(espera); rtOk.current = false; canalRef.current = null; supabase.removeChannel(canal) }
  }, [entregaId])

  // Guarda el conteo compartido de uno o varios artículos.
  const guardarConteoSrv = async (ids, cambios) => {
    escribiendo.current += 1
    try {
      const res = await fetch('/api/empacado/conteo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entrega_id: entregaId, pedido_ids: ids, ...cambios }),
      })
      const data = await res.json()
      if (data.ok) avisarCambio()
      else setErrorLote(data.mensaje || 'No se pudo guardar el conteo.')
    } catch { setErrorLote('No se pudo guardar el conteo. Revisa tu conexión.') }
    finally { setTimeout(() => { escribiendo.current = Math.max(0, escribiendo.current - 1) }, 800) }
  }

  // Tiempo real: se pregunta qué cambió (lo que empacan los demás) y se avisa en
  // qué cliente voy. Con el aviso de Realtime la pregunta se hace al instante;
  // el sondeo queda de respaldo: cada 10 s, o cada 3 s si trabajo en equipo y
  // el aviso instantáneo no conectó. Si cambió la cantidad de pedidos, se recarga.
  useEffect(() => {
    if (!entregaId) return
    let vigente = true
    let ultimo = 0
    const tick = async () => {
      if (document.hidden || !vigente) return
      ultimo = Date.now()
      const v = vivoRef.current
      try {
        const res = await fetch('/api/empacado/vivo', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            entrega_id: entregaId,
            cliente_actual_id: v.cliente?.cliente_id || null,
            cliente_actual_nombre: v.cliente?.nombre || null,
            tramo: v.miTramo || undefined,
            equipo: v.pareja?.equipo || undefined,
            rol: v.pareja?.equipo ? v.pareja.rol : undefined,
          }),
        })
        const data = await res.json()
        if (!vigente || !data.ok) return
        setYo(data.yo)
        setEquipo(data.equipo || [])
        setParejas(data.parejas || [])
        if (data.plan_equipos !== undefined) setPlanEquipos(data.plan_equipos)
        if (escribiendo.current === 0 && Array.isArray(data.conteos)) {
          const c = {}, r = {}
          for (const x of data.conteos) { if (x.contadas) c[x.pedido_id] = x.contadas; if (x.recogido) r[x.pedido_id] = true }
          setConteo(c); setRecogidos(r)
        }
        const actuales = v.pedidos || []
        if (actuales.length === 0) return
        const slim = new Map((data.pedidos || []).map(x => [x.id, x]))
        const mismos = slim.size === actuales.length && actuales.every(x => slim.has(x.id))
        if (!mismos) { cargarPedidos(true); return }
        if (escribiendo.current > 0) return
        let tocaActual = false
        let hubo = false
        const nuevos = actuales.map(x => {
          const n = slim.get(x.id)
          if (n.estado !== x.estado || n.tipo_empaque !== x.tipo_empaque || !!n.apartado_fragil !== !!x.apartado_fragil || n.cantidad !== x.cantidad || n.descripcion !== x.descripcion || n.precio_venta !== x.precio_venta || n.costo_mxn !== x.costo_mxn) {
            hubo = true
            if (v.cliente && x.cliente_id === v.cliente.cliente_id) tocaActual = true
            return { ...x, estado: n.estado, tipo_empaque: n.tipo_empaque, apartado_fragil: n.apartado_fragil, cantidad: n.cantidad, descripcion: n.descripcion, precio_venta: n.precio_venta, precio_usd: n.precio_usd, costo_mxn: n.costo_mxn, utilidad: n.utilidad }
          }
          return x
        })
        if (hubo) setPedidos(nuevos)
        if (tocaActual && !v.pareja?.equipo) { setAviso('Alguien acaba de cambiar a este cliente. Ya se actualizó.'); setTimeout(() => setAviso(''), 6000) }
      } catch {}
    }
    tickRef.current = tick
    tick()
    const id = setInterval(() => {
      const enEquipo = !!vivoRef.current.pareja?.equipo || !!vivoRef.current.debeElegir
      const cada = enEquipo ? 3000 : 10000
      if (Date.now() - ultimo >= cada - 200) tick()
    }, 1000)
    return () => { vigente = false; clearInterval(id); tickRef.current = () => {} }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entregaId])

  // ── Agrupar pedidos de la entrega por cliente ──────────────────────
  // Los pedidos 'Entregado' NO se descartan: el cliente sigue en la lista (con
  // su pastilla "Entregado") para poder consultar después sus frágiles,
  // pendientes y artículos que no llegaron. Sólo se excluyen los cancelados.
  const clientesTodos = useMemo(() => {
    const activosEntrega = pedidos.filter(p => p.estado !== 'Cancelado')
    const porCliente = {}
    activosEntrega.forEach(p => {
      const cid = p.cliente_id
      if (!cid) return
      if (!porCliente[cid]) {
        porCliente[cid] = {
          cliente_id: cid,
          nombre: p.clientes?.nombre || 'Sin nombre',
          telefono: p.clientes?.telefono || '',
          todos: [],
        }
      }
      porCliente[cid].todos.push(p)
    })
    return Object.values(porCliente).map(c => {
      const noLlegoItems   = c.todos.filter(it => it.estado === 'no_llego')
      const fragilItems    = c.todos.filter(it => it.apartado_fragil && it.estado !== 'no_llego')
      const pendienteItems = c.todos.filter(it => it.estado === 'pendiente' && !it.apartado_fragil)
      const items          = c.todos.filter(it => !it.apartado_fragil && it.estado !== 'no_llego' && it.estado !== 'pendiente')
      const piezasBolsa    = items.reduce((s, it) => s + (it.cantidad || 1), 0)
      const piezasFragil   = fragilItems.reduce((s, it) => s + (it.cantidad || 1), 0)
      let status
      const entregado = (it) => it.estado === 'Entregado'
      if (items.length === 0 && fragilItems.length === 0 && pendienteItems.length === 0) status = 'sin_llegar'
      else if (pendienteItems.length === 0 && (items.length + fragilItems.length) > 0 && [...items, ...fragilItems].every(entregado)) status = 'entregado'
      else if (pendienteItems.length === 0 && items.every(it => it.estado === 'empacado' || entregado(it))) status = 'empacado'
      else status = 'pendiente'
      const tipoEmpaque = items.find(it => it.tipo_empaque)?.tipo_empaque || null
      return { ...c, items, noLlegoItems, fragilItems, pendienteItems, piezasBolsa, piezasFragil, status, tipoEmpaque }
    }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [pedidos])

  // Opción para esconder a los ya entregados de la navegación. Un cliente
  // entregado que todavía tiene pendientes o artículos sin llegar NUNCA se
  // esconde: justo ésos son los que hay que seguir viendo.
  const [ocultarEntregados, setOcultarEntregados] = useState(false)
  const clientes = useMemo(() => {
    if (!ocultarEntregados) return clientesTodos
    return clientesTodos.filter(c => !(c.status === 'entregado' && c.noLlegoItems.length === 0 && c.pendienteItems.length === 0))
  }, [clientesTodos, ocultarEntregados])

  const total           = clientes.length
  const countEmpacados  = clientes.filter(c => c.status === 'empacado').length
  const countSinLlegar  = clientes.filter(c => c.status === 'sin_llegar').length
  const countEntregados = clientes.filter(c => c.status === 'entregado').length
  const countPendientes = total - countEmpacados - countSinLlegar - countEntregados
  const pct = (n) => total > 0 ? `${(n / total) * 100}%` : '0%'

  const clamp = (i) => Math.max(0, Math.min(total - 1, i))
  const irA   = (i) => setIndice(clamp(i))
  const cliente = clientes[indice] || null

  // ── Tramos: cada quien trabaja su parte de la lista ────────────────────
  const posDe = useMemo(() => Object.fromEntries(clientesTodos.map((c, i) => [c.cliente_id, i + 1])), [clientesTodos])
  // Reparto automático: la lista completa se divide en partes iguales, una por
  // equipo, en orden. Nadie tiene que calcular ni escribir rangos.
  const tramoDe = (k, n) => {
    const N = clientesTodos.length
    return { desde: Math.floor((k - 1) * N / n) + 1, hasta: Math.floor(k * N / n) }
  }
  const miTramo = pareja.equipo && planEquipos && pareja.equipo <= planEquipos ? tramoDe(pareja.equipo, planEquipos) : null
  const desdeT = miTramo?.desde || 1
  const hastaT = miTramo?.hasta || clientesTodos.length
  const deFin = false
  const enMiTramo = (c) => { const n = posDe[c.cliente_id]; return n >= desdeT && n <= hastaT }
  const otros = equipo.filter(e => e.nombre !== yo)
  const duenoDe = (c) => otros.find(e => e.desde && e.hasta && posDe[c.cliente_id] >= e.desde && posDe[c.cliente_id] <= e.hasta)
  // Un recolector sólo acompaña a su empacador: no "aparta" al cliente.
  const alguienAqui = (c) => otros.find(e => e.cliente_actual_id === c.cliente_id && e.rol !== 'recolector' && !(pareja.equipo && e.equipo === pareja.equipo))
  const delTramo = clientes.filter(enMiTramo)
  const tramoListos = delTramo.filter(c => c.status === 'empacado' || c.status === 'entregado').length
  // Siguiente cliente de mi tramo que falta empacar y nadie más trae en las manos
  const siguienteLibre = (desdeIdx) => {
    const paso = deFin ? -1 : 1
    for (let i = desdeIdx + paso; i >= 0 && i < clientes.length; i += paso) {
      const c = clientes[i]
      if (!enMiTramo(c)) continue
      if (c.status !== 'pendiente') continue
      if (alguienAqui(c)) continue
      return i
    }
    return -1
  }
  const irAlInicioDeMiTramo = () => {
    const ordenados = deFin ? [...clientes.keys()].reverse() : [...clientes.keys()]
    const i = ordenados.find(k => enMiTramo(clientes[k]) && clientes[k].status === 'pendiente' && !alguienAqui(clientes[k]))
    if (i !== undefined) irA(i)
    else {
      const k = ordenados.find(k => enMiTramo(clientes[k]))
      if (k !== undefined) irA(k)
    }
  }

  // Conteo de piezas por artículo. Un artículo ya empacado cuenta completo.
  const piezasContadas = (it) => {
    const n = it.cantidad || 1
    if (it.estado === 'empacado' || it.estado === 'Entregado') return n
    return Math.min(n, conteo[it.id] || 0)
  }
  const tocarPieza = (it, k) => {
    const actual = piezasContadas(it)
    const nuevo = actual >= k ? k - 1 : k
    setConteo(c => ({ ...c, [it.id]: nuevo }))
    setFaltaContar(false)
    guardarConteoSrv([it.id], { contadas: nuevo })
  }
  const toggleRecogido = (it) => {
    const nuevo = !recogidos[it.id]
    setRecogidos(r => ({ ...r, [it.id]: nuevo }))
    guardarConteoSrv([it.id], { recogido: nuevo })
  }
  const recolector = !!pareja.equipo && pareja.rol === 'recolector'
  const miPareja = pareja.equipo ? parejas.find(x => x.equipo === pareja.equipo) : null
  const companeros = pareja.equipo ? equipo.filter(e => e.equipo === pareja.equipo && e.nombre !== yo) : []
  // Hay que elegir equipo si nunca se eligió en esta entrega, si lo pidió, o si
  // bajaron el número de equipos y el suyo ya no existe.
  const debeElegir = eligiendo || !pareja.elegido || (!!pareja.equipo && !!planEquipos && pareja.equipo > planEquipos)
  const elegirEquipo = (k, rol) => {
    guardarPareja({ equipo: k, rol })
    if (rol !== 'empacador' || !planEquipos) return
    const t = tramoDe(k, planEquipos)
    const dentro = (c) => { const n = posDe[c.cliente_id]; return n >= t.desde && n <= t.hasta }
    let i = clientes.findIndex(c => dentro(c) && c.status === 'pendiente' && !alguienAqui(c))
    if (i < 0) i = clientes.findIndex(dentro)
    if (i >= 0) irA(i)
  }
  const faltanRecoger = cliente ? cliente.items.filter(it => !recogidos[it.id] && it.estado !== 'empacado' && it.estado !== 'Entregado').length : 0
  const faltanPiezas = cliente ? cliente.items.reduce((s, it) => s + ((it.cantidad || 1) - piezasContadas(it)), 0) : 0
  // Sin tipo de empaque no se puede dar "Cliente empacado": la etiqueta y el
  // conteo de bolsas dependen de él. Si no hay artículos de bolsa no aplica.
  const faltaEmpaque = !!cliente && cliente.items.length > 0 && !cliente.tipoEmpaque
  useEffect(() => { setAvisoEmpaque(false) }, [cliente?.cliente_id])
  useEffect(() => { vivoRef.current = { cliente, pedidos, miTramo, pareja, debeElegir } })

  // El empacador de un equipo avisa en cuanto cambia de cliente, para que su
  // recolector lo siga sin esperar al sondeo.
  useEffect(() => {
    if (!pareja.equipo || pareja.rol !== 'empacador' || !cliente?.cliente_id) return
    const t = setTimeout(async () => { await tickRef.current(); avisarCambio() }, 150)
    return () => clearTimeout(t)
  }, [cliente?.cliente_id, pareja.equipo, pareja.rol])

  // El recolector sigue a su empacador: salta al cliente donde va.
  useEffect(() => {
    if (!recolector || !seguir || !miPareja?.cliente_actual_id) return
    const i = clientes.findIndex(c => c.cliente_id === miPareja.cliente_actual_id)
    if (i >= 0 && i !== indice) setIndice(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recolector, seguir, miPareja?.cliente_actual_id, clientes])


  // Coincidencias del buscador, con su posición real en la lista para poder
  // saltar directo. Se limita a 8 para que no tape la pantalla.
  const coincidencias = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (q.length < 2) return []
    return clientes
      .map((c, i) => ({ ...c, indice: i }))
      .filter(c => c.nombre.toLowerCase().includes(q) || (c.telefono || '').includes(q))
      .slice(0, 8)
  }, [clientes, busqueda])

  // Artículos que coinciden (todas las palabras escritas, sin importar acentos).
  // Salen con el cliente al que pertenecen y su zona; al tocarlos se salta a ese cliente.
  const articulosCoinciden = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    if (busqueda.trim().length < 2 || palabras.length === 0) return []
    const hits = []
    clientes.forEach((c, i) => {
      c.todos.forEach(it => {
        const texto = normalizar(`${it.descripcion || ''} ${it.notas || ''}`)
        if (palabras.every(w => texto.includes(w))) hits.push({ it, cliente: c, indice: i })
      })
    })
    return hits.slice(0, 12)
  }, [clientes, busqueda])

  const noLlegoTodos = useMemo(() => {
    const flat = []
    clientesTodos.forEach(c => c.noLlegoItems.forEach(it => flat.push({ ...it, clienteNombre: c.nombre })))
    return flat
  }, [clientesTodos])

  const fragilTodos = useMemo(() => {
    const flat = []
    clientesTodos.forEach(c => c.fragilItems.forEach(it => flat.push({ ...it, clienteNombre: c.nombre })))
    return flat
  }, [clientesTodos])

  const pendienteTodos = useMemo(() => {
    const flat = []
    clientesTodos.forEach(c => c.pendienteItems.forEach(it => flat.push({ ...it, clienteNombre: c.nombre })))
    return flat
  }, [clientesTodos])

  // Pide las fotos de lo que hay en pantalla y nada más: el cliente actual, el
  // siguiente (para que al avanzar ya estén), y las listas de las otras
  // pestañas cuando están abiertas. Sólo las que faltan — al volver a un
  // cliente ya visto no se vuelve a firmar nada.
  useEffect(() => {
    const visibles = tab === 'empacado'
      ? [clientes[indice], clientes[indice + 1]].filter(Boolean).flatMap(c => c.todos)
      : tab === 'fragil' ? fragilTodos
      : tab === 'pendiente' ? pendienteTodos
      : noLlegoTodos

    const faltan = [...new Set(
      visibles.filter(p => p.imagen_url && fotos[p.id] === undefined).map(p => p.id)
    )]
    if (faltan.length === 0) return

    let vigente = true
    fetch(`/api/pedidos/fotos?ids=${faltan.join(',')}`)
      .then(r => r.json())
      .then(d => {
        if (!vigente || !d.ok) return
        // Se marcan TODAS las pedidas, aunque el servidor no devuelva alguna:
        // si quedaran en 'undefined' se volverían a pedir en cada render.
        const nuevas = {}
        for (const id of faltan) nuevas[id] = d.fotos?.[id] ?? null
        setFotos(prev => ({ ...prev, ...nuevas }))
      })
      .catch(() => {})
    return () => { vigente = false }
  }, [clientes, indice, tab, fotos, fragilTodos, pendienteTodos, noLlegoTodos])

  // ── Acciones sobre pedidos ──────────────────────────────────────────
  const actualizarPedido = async (pedido, cambios) => {
    escribiendo.current += 1
    try {
      const res = await fetch('/api/pedidos/actualizar-pedido', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...pedido, ...cambios })
      })
      const data = await res.json()
      if (data.ok) {
        setPedidos(prev => prev.map(p => p.id === pedido.id ? { ...p, ...cambios } : p))
        avisarCambio()
      }
      return data
    } finally {
      // un respiro: que el sondeo no lea el dato viejo justo antes de guardarse
      setTimeout(() => { escribiendo.current = Math.max(0, escribiendo.current - 1) }, 1500)
    }
  }

  const quitarDeLista = (id) => setPedidos(prev => prev.filter(p => p.id !== id))

  const guardarTitulo = async (item) => {
    const texto = (editando?.texto || '').trim()
    if (!texto) { setEditando(e => ({ ...e, error: 'Escribe el nombre del producto' })); return }
    if (texto === item.descripcion) { setEditando(null); return }
    setEditando(e => ({ ...e, guardando: true, error: '' }))
    const data = await actualizarPedido(item, { descripcion: texto })
    if (data?.ok) setEditando(null)
    else setEditando(e => ({ ...e, guardando: false, error: data?.mensaje || 'No se pudo guardar. Intenta de nuevo.' }))
  }

  const $ = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

  // Cambia las piezas; el servidor reescala venta, costo y utilidad (son totales del renglón).
  const guardarPiezas = async (item) => {
    const n = editPiezas?.n
    if (!Number.isInteger(n) || n < 1 || n > 99) { setEditPiezas(e => ({ ...e, error: 'Pon un número de 1 a 99' })); return }
    if (n === (item.cantidad || 1)) { setEditPiezas(null); return }
    // Doble confirmación: el primer toque solo pide confirmar; el segundo guarda.
    if (!editPiezas?.confirmar) { setEditPiezas(e => ({ ...e, confirmar: true, error: '' })); return }
    setEditPiezas(e => ({ ...e, guardando: true, error: '' }))
    escribiendo.current += 1
    try {
      const res = await fetch('/api/empacado/cantidad', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, cantidad: n }),
      })
      const data = await res.json()
      if (data.ok) {
        setPedidos(prev => prev.map(p => p.id === item.id ? { ...p, ...data.pedido } : p))
        setConteo(c => { const l = { ...c }; delete l[item.id]; return l })
        guardarConteoSrv([item.id], { contadas: 0 })
        avisarCambio()
        setEditPiezas(null)
      } else {
        setEditPiezas(e => ({ ...e, guardando: false, error: data.mensaje || 'No se pudo guardar. Intenta de nuevo.' }))
      }
    } catch {
      setEditPiezas(e => ({ ...e, guardando: false, error: 'No se pudo guardar. Revisa tu conexión.' }))
    } finally {
      setTimeout(() => { escribiendo.current = Math.max(0, escribiendo.current - 1) }, 1500)
    }
  }

  const toggleFragil    = (p) => actualizarPedido(p, { apartado_fragil: !p.apartado_fragil })
  const toggleNoLlego   = (p) => actualizarPedido(p, { estado: p.estado === 'no_llego' ? 'comprado' : 'no_llego' })
  const togglePendiente = (p) => actualizarPedido(p, { estado: p.estado === 'pendiente' ? 'comprado' : 'pendiente' })

  // Estas dos tocan TODOS los artículos del cliente. Iban en serie, una
  // petición tras otra: el cliente más grande de la entrega del 5 de septiembre
  // tiene 28 artículos, o sea 28 viajes al servidor esperando cada uno al
  // anterior, con el empacador parado frente a la bolsa. En paralelo es un solo
  // tiempo de espera. Y si alguna falla, ahora se dice — antes fallaba callado
  // y el cliente quedaba a medio empacar sin que nadie lo supiera.
  const [errorLote, setErrorLote] = useState('')

  const actualizarTodos = async (items, cambios) => {
    setErrorLote('')
    const resultados = await Promise.all(items.map(it => actualizarPedido(it, cambios)))
    const fallidos = resultados.filter(r => !r?.ok).length
    if (fallidos > 0) {
      setErrorLote(`No se pudieron guardar ${fallidos} de ${items.length} artículos. Vuelve a intentar.`)
    }
    return fallidos === 0
  }

  const setTipoEmpaqueCliente = async (tipo) => {
    if (!cliente || procesando) return
    const nuevoTipo = cliente.tipoEmpaque === tipo ? null : tipo
    if (nuevoTipo) setAvisoEmpaque(false)
    setProcesando(true)
    await actualizarTodos(cliente.items.filter(it => it.estado !== 'Entregado'), { tipo_empaque: nuevoTipo })
    setProcesando(false)
  }

  const marcarClienteEmpacado = async () => {
    if (!cliente || procesando || cliente.status === 'entregado') return
    if (cliente.status !== 'empacado' && faltanPiezas > 0) { setFaltaContar(true); return }
    if (cliente.status !== 'empacado' && faltaEmpaque) {
      setAvisoEmpaque(true)
      selectorEmpaqueRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setProcesando(true)
    const nuevoEstado = cliente.status === 'empacado' ? 'comprado' : 'empacado'
    // Nunca se reescribe el estado de lo ya entregado.
    const bien = await actualizarTodos(cliente.items.filter(it => it.estado !== 'Entregado'), { estado: nuevoEstado })
    setProcesando(false)
    // Sólo avanza si de verdad quedó empacado: pasar al siguiente después de un
    // error dejaría una bolsa a medias y nadie se enteraría.
    if (bien && nuevoEstado === 'empacado') {
      const sig = siguienteLibre(indice)
      if (sig >= 0) irA(sig)
      else if (miTramo) setAviso('¡Tu tramo está listo!')
      else irA(indice + 1)
    }
    if (bien && nuevoEstado === 'comprado') {
      setConteo(c => { const l = { ...c }; cliente.items.forEach(it => { delete l[it.id] }); return l })
      guardarConteoSrv(cliente.items.map(it => it.id), { contadas: 0 })
    }
  }

  const siguienteEntrega = useMemo(() => {
    const actual = entregas.find(e => String(e.id) === String(entregaId))
    if (!actual) return null
    const futuras = entregas
      .filter(e => new Date(e.fecha_entrega) > new Date(actual.fecha_entrega))
      .sort((a, b) => new Date(a.fecha_entrega) - new Date(b.fecha_entrega))
    return futuras[0] || null
  }, [entregas, entregaId])

  const cancelarPedido = async (p) => {
    const data = await actualizarPedido(p, { estado: 'Cancelado' })
    if (data.ok) quitarDeLista(p.id)
    return data
  }
  // Pendientes: el pedido ya no va a llegar o se canceló en el camino.
  // Se pide confirmación en la misma fila antes de marcarlo Cancelado.
  const [confirmarCancelar, setConfirmarCancelar] = useState(null) // { id, guardando, error }
  const confirmarCancelacion = async (row) => {
    setConfirmarCancelar({ id: row.id, guardando: true, error: '' })
    const data = await cancelarPedido(row)
    if (data?.ok) setConfirmarCancelar(null)
    else setConfirmarCancelar({ id: row.id, guardando: false, error: data?.mensaje || 'No se pudo cancelar. Intenta de nuevo.' })
  }
  const pasarASiguienteEntrega = async (p) => {
    if (!siguienteEntrega) return
    const data = await actualizarPedido(p, { entrega_id: siguienteEntrega.id, estado: 'comprado' })
    if (data.ok) quitarDeLista(p.id)
  }

  const fmtFechaEntrega = (e) => {
    const d = new Date(e.fecha_entrega + 'T12:00:00')
    const fecha = d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
    return `Entrega ${fecha}${e.nota ? ` · ${e.nota}` : ''}`
  }

  const pillPorStatus = {
    empacado:   { bg: 'rgba(52,211,153,0.15)', color: 'var(--verde)', label: '✅ Empacado' },
    pendiente:  { bg: 'rgba(250,204,21,0.15)', color: 'var(--ambar)', label: '🟡 Pendiente' },
    sin_llegar: { bg: 'var(--w08)', color: 'var(--w60)', label: '⏳ Sin llegar' },
    entregado:  { bg: 'rgba(96,165,250,0.15)', color: 'var(--azul)', label: '🚚 Entregado' },
  }
  const etiquetaEntregado = (
    <span style={{ background: 'rgba(96,165,250,0.15)', color: 'var(--azul)', borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>🚚 Entregado</span>
  )

  const navBtnStyle = { background: 'var(--w05)', color: 'var(--tinta)', border: '1px solid var(--w14)', borderRadius: 10, padding: '10px 14px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }

  const tabBtn = (key, label, count, color = clay[500]) => (
    <button key={key} onClick={() => setTab(key)}
      style={{
        background: tab === key ? `rgba(${color === clay[500] ? '193,85,58' : color === 'var(--ambar)' ? '250,204,21' : color === '#f97316' ? '249,115,22' : '251,191,36'},0.14)` : 'transparent',
        color: tab === key ? color : 'var(--w55)',
        border: 'none',
        borderBottom: tab === key ? `2px solid ${color}` : '2px solid transparent',
        borderRadius: '10px 10px 0 0',
        padding: movil ? '10px 12px' : '12px 18px', fontSize: movil ? 14 : 15,
        fontWeight: tab === key ? 700 : 600, whiteSpace: 'nowrap', flex: 'none',
        cursor: 'pointer', display: 'flex', alignItems: 'center', gap: movil ? 6 : 8,
      }}>
      {label}
      {count > 0 && (
        <span style={{ background: color, color: color === 'var(--ambar)' ? '#0f172a' : '#fff', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 800, minWidth: 20, textAlign: 'center' }}>{count}</span>
      )}
    </button>
  )

  return (
    <div style={{ minHeight: '100vh', background: 'var(--fondo)', color: 'var(--tinta)', fontFamily: "system-ui,-apple-system,'Segoe UI',sans-serif", padding: movil ? `12px 12px ${tab === 'empacado' && cliente ? 120 : 32}px` : '28px 32px 64px' }}>

      {/* Barra superior: en el celular, título y etiquetas en un renglón y la entrega abajo */}
      {movil ? (
        <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Empacado</h1>
            <button type="button" onClick={() => setEtiquetasAbierto(true)} disabled={clientesTodos.length === 0}
              style={{ minHeight: 40, background: 'var(--sup)', color: 'var(--tinta)', border: `1px solid ${clay[500]}`, borderRadius: 10, padding: '0 12px', fontSize: 14, fontWeight: 700, cursor: 'pointer', opacity: clientesTodos.length ? 1 : 0.5, whiteSpace: 'nowrap' }}>
              🏷️ Etiquetas
            </button>
          </div>
          <select value={entregaId} onChange={e => setEntregaId(e.target.value)} aria-label="Entrega a empacar"
            style={{ appearance: 'none', width: '100%', minWidth: 0, background: 'var(--sup)', color: 'var(--tinta)', border: '1px solid var(--w14)', borderRadius: 10, padding: '10px 12px', fontSize: 16, fontWeight: 600, cursor: 'pointer', boxSizing: 'border-box' }}>
            {entregas.map(e => <option key={e.id} value={e.id} style={{ background: 'var(--sup)' }}>{fmtFechaEntrega(e)}</option>)}
          </select>
        </div>
      ) : (
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, marginBottom: 22, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 13, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--w50)', fontWeight: 600, marginBottom: 6 }}>Panel Admin · Denog USA Compras</div>
          <h1 style={{ margin: 0, fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em' }}>Empacado</h1>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 12, color: 'var(--w50)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Entrega a empacar</label>
          <select value={entregaId} onChange={e => setEntregaId(e.target.value)}
            style={{ appearance: 'none', background: 'var(--w05)', color: 'var(--tinta)', border: '1px solid var(--w14)', borderRadius: 12, padding: '12px 16px', fontSize: 15, fontWeight: 600, minWidth: 280, cursor: 'pointer' }}>
            {entregas.map(e => <option key={e.id} value={e.id} style={{ background: 'var(--sup)' }}>{fmtFechaEntrega(e)}</option>)}
          </select>
          <button type="button" onClick={() => setEtiquetasAbierto(true)} disabled={clientesTodos.length === 0}
            style={{ marginTop: 4, background: 'var(--sup)', color: 'var(--tinta)', border: `1px solid ${clay[500]}`, borderRadius: 12, padding: '10px 16px', fontSize: 15, fontWeight: 700, cursor: clientesTodos.length ? 'pointer' : 'default', opacity: clientesTodos.length ? 1 : 0.5 }}>
            🏷️ Imprimir etiquetas de bolsas
          </button>
        </div>
      </div>
      )}

      {etiquetasAbierto && (
        <EtiquetasBolsa
          clientes={clientesTodos}
          nombreEntrega={(() => { const e = entregas.find(x => String(x.id) === String(entregaId)); return e ? fmtFechaEntrega(e) : '' })()}
          onCerrar={() => setEtiquetasAbierto(false)}
        />
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: movil ? 2 : 8, marginBottom: movil ? 12 : 20, borderBottom: '1px solid var(--w08)', flexWrap: movil ? 'nowrap' : 'wrap', overflowX: movil ? 'auto' : undefined, margin: movil ? '0 -12px 12px' : undefined, padding: movil ? '0 12px' : undefined, scrollbarWidth: 'none' }}>
        {tabBtn('empacado',  movil ? '📦 Empacar' : '📦 Empacado', 0, clay[500])}
        {tabBtn('fragil',    movil ? '⚠️ Frágiles' : '⚠️ Artículos frágiles', fragilTodos.length, 'var(--ambar)')}
        {tabBtn('pendiente', '⏸ Pendientes', pendienteTodos.length, '#f97316')}
        {tabBtn('nollego',   '❌ Sin llegar', noLlegoTodos.length, 'var(--rojo)')}
      </div>

      {cargando && <div style={{ textAlign: 'center', padding: 60, color: 'var(--w40)' }}>Cargando...</div>}

      {/* ============ TAB EMPACADO ============ */}
      {!cargando && tab === 'empacado' && (
        <div>
          {total === 0 ? (
            <div style={{ textAlign: 'center', padding: 60, color: 'var(--w40)' }}>Sin clientes por empacar en esta entrega.</div>
          ) : (
            <>
              {/* Equipo: un solo paso. ¿Cuántos equipos? → ¿en cuál estás y qué haces? */}
              {debeElegir ? (
                <div style={{ maxWidth: 820, margin: '0 auto 14px', background: 'var(--sup)', border: `2px solid ${clay[500]}`, borderRadius: 16, padding: movil ? 14 : 20, display: 'grid', gap: 14 }}>
                  <div style={{ fontSize: movil ? 20 : 22, fontWeight: 900 }}>¿Cómo van a empacar hoy?</div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--w60)', marginBottom: 8 }}>1 · ¿Cuántos equipos? <span style={{ fontWeight: 600 }}>(en cada uno, uno empaca y otro recoge)</span></div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                      {[1, 2, 3, 4].map(n => {
                        const activo = planEquipos === n
                        const pendiente = cambiarA === n
                        return (
                          <button key={n} type="button"
                            onClick={() => { if (activo) return; if (planEquipos && !pendiente) { setCambiarA(n); return } guardarPlan(n) }}
                            style={{ minHeight: 56, borderRadius: 12, border: `2px solid ${activo ? clay[500] : pendiente ? 'var(--rojo)' : 'var(--w14)'}`, background: activo ? clay[500] : 'var(--w04)', color: activo ? '#fff' : 'var(--tinta)', fontSize: 22, fontWeight: 900, cursor: 'pointer' }}>
                            {n}
                          </button>
                        )
                      })}
                    </div>
                    {cambiarA && <div style={{ marginTop: 8, fontSize: 13, fontWeight: 800, color: 'var(--rojo-t)' }}>Toca otra vez el {cambiarA} para cambiar a {cambiarA} equipos. Se reparten de nuevo los clientes de todos.</div>}
                  </div>
                  {planEquipos && (
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--w60)', marginBottom: 8 }}>2 · ¿En qué equipo estás y qué haces?</div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {Array.from({ length: planEquipos }, (_, i) => i + 1).map(k => {
                          const t = tramoDe(k, planEquipos)
                          const listos = clientesTodos.slice(t.desde - 1, t.hasta).filter(c => c.status === 'empacado' || c.status === 'entregado').length
                          const gente = equipo.filter(e => e.equipo === k && e.nombre !== yo)
                          return (
                            <div key={k} style={{ border: '1px solid var(--w12)', borderRadius: 14, padding: 12, background: 'var(--w03)' }}>
                              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                                <div style={{ fontSize: 17, fontWeight: 900 }}>Equipo {k}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--w55)' }}>Clientes #{t.desde}–{t.hasta} · {listos} de {t.hasta - t.desde + 1} listos</div>
                              </div>
                              {gente.length > 0 && <div style={{ fontSize: 13, color: 'var(--w60)', marginBottom: 8 }}>Ya está: {gente.map(e => `${e.nombre} ${e.rol === 'recolector' ? '🏃' : '📦'}`).join(', ')}</div>}
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                {[['empacador', '📦 Empaco'], ['recolector', '🏃 Recojo']].map(([r, l]) => (
                                  <button key={r} type="button" onClick={() => elegirEquipo(k, r)}
                                    style={{ minHeight: 52, borderRadius: 12, border: `2px solid ${pareja.elegido && pareja.equipo === k && pareja.rol === r ? 'var(--azul)' : 'var(--w14)'}`, background: 'var(--sup)', color: 'var(--tinta)', fontSize: 16, fontWeight: 800, cursor: 'pointer' }}>
                                    {l}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" onClick={() => guardarPareja({ equipo: null, rol: 'empacador' })}
                      style={{ minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1px solid var(--w20)', background: 'transparent', color: 'var(--w70)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                      Trabajo solo, con toda la lista
                    </button>
                    {pareja.elegido && (
                      <button type="button" onClick={() => { setEligiendo(false); setCambiarA(null) }}
                        style={{ minHeight: 44, padding: '0 14px', borderRadius: 10, border: 'none', background: 'transparent', color: 'var(--w55)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ maxWidth: 820, margin: movil ? '0 auto 10px' : '0 auto 14px', background: 'var(--sup)', border: '1px solid var(--w10)', borderRadius: 14, padding: movil ? '10px 12px' : '12px 16px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: movil ? 15 : 16, fontWeight: 900 }}>
                      {pareja.equipo ? `Equipo ${pareja.equipo} · ${recolector ? '🏃 Recoges' : '📦 Empacas'}` : '👤 Solo · toda la lista'}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--w55)', marginTop: 2 }}>
                      {miTramo ? <>Clientes #{desdeT}–{hastaT} · <span style={{ color: 'var(--verde)' }}>{tramoListos} de {delTramo.length} listos</span></> : `${countEmpacados + countEntregados} de ${total} listos`}
                      {companeros.length > 0 && ` · Con ${companeros.map(e => `${e.nombre} ${e.rol === 'recolector' ? '🏃' : '📦'}`).join(', ')}`}
                    </div>
                  </div>
                  <button type="button" onClick={() => setEligiendo(true)}
                    style={{ flex: 'none', minHeight: 40, padding: '0 14px', borderRadius: 10, border: '1px solid var(--w20)', background: 'var(--w04)', color: 'var(--tinta)', fontSize: 14, fontWeight: 800, cursor: 'pointer' }}>
                    Cambiar
                  </button>
                </div>
              )}

              {!debeElegir && (<>
              {/* Progreso */}
              <div style={{ background: 'var(--w05)', border: '1px solid var(--w08)', borderRadius: 12, padding: movil ? '12px 12px' : '16px 20px', marginBottom: movil ? 10 : 16 }}>
                {movil ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, textAlign: 'center' }}>
                    {[
                      ['Empacados', countEmpacados, 'var(--verde)'],
                      ['Pendientes', countPendientes, 'var(--ambar)'],
                      ['Sin llegar', countSinLlegar, 'var(--w35)'],
                      ['Entregados', countEntregados, 'var(--azul)'],
                    ].map(([l, n, c]) => (
                      <div key={l}>
                        <div style={{ fontSize: 20, fontWeight: 900, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{n}</div>
                        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--w55)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 2 }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: c, flex: 'none' }} />{l}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>
                    Cliente <span style={{ color: clay[300], fontWeight: 800 }}>{indice + 1}</span> de {total}
                  </div>
                  <div style={{ display: 'flex', gap: 22, fontSize: 14 }}>
                    <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: 'var(--verde)', marginRight: 7 }} />Empacados: <b>{countEmpacados}</b></span>
                    <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: 'var(--ambar)', marginRight: 7 }} />Pendientes: <b>{countPendientes}</b></span>
                    <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: 'var(--w35)', marginRight: 7 }} />Sin llegar: <b>{countSinLlegar}</b></span>
                    <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: 'var(--azul)', marginRight: 7 }} />Entregados: <b>{countEntregados}</b></span>
                  </div>
                </div>
                )}
                <div style={{ marginTop: movil ? 10 : 12, height: 8, borderRadius: 999, background: 'var(--w08)', overflow: 'hidden', display: 'flex' }}>
                  <div style={{ height: '100%', background: 'var(--verde)', width: pct(countEmpacados) }} />
                  <div style={{ height: '100%', background: 'var(--ambar)', width: pct(countPendientes) }} />
                  <div style={{ height: '100%', background: 'var(--azul)', width: pct(countEntregados) }} />
                </div>
              </div>

              {/* Buscador: ir directo a un cliente sin pasar páginas */}
              <div style={{ maxWidth: 820, margin: movil ? '0 auto 8px' : '0 auto 14px', position: 'relative' }}>
                <input
                  type="text"
                  value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  placeholder={movil ? '🔎 Buscar cliente o artículo…' : 'Buscar cliente (nombre o teléfono) o artículo (marca, producto)…'}
                  style={{ width: '100%', background: 'var(--sup)', border: '1px solid var(--w12)', borderRadius: 12, padding: movil ? '11px 14px' : '12px 16px', color: 'var(--tinta)', fontSize: movil ? 16 : 14, outline: 'none', boxSizing: 'border-box' }}
                />
                {busqueda.trim().length >= 2 && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6, background: 'var(--sup)', border: '1px solid var(--w12)', borderRadius: 12, boxShadow: 'var(--sombra)', zIndex: 20, overflow: 'hidden' }}>
                    {coincidencias.length === 0 && articulosCoinciden.length === 0 ? (
                      <div style={{ padding: '12px 16px', fontSize: 13, color: 'var(--w45)' }}>Nada coincide con “{busqueda.trim()}”.</div>
                    ) : coincidencias.map(c => (
                      <button
                        key={c.cliente_id}
                        onClick={() => { irA(c.indice); setBusqueda('') }}
                        style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', borderBottom: '1px solid var(--w05)', padding: '11px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}
                      >
                        <span style={{ flex: 'none', background: pillPorStatus[c.status].bg, color: pillPorStatus[c.status].color, borderRadius: 999, padding: '2px 9px', fontSize: 10.5, fontWeight: 700 }}>
                          {pillPorStatus[c.status].label}
                        </span>
                        <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--tinta)' }}>{c.nombre}</span>
                        <span style={{ flex: 'none', fontSize: 11.5, color: 'var(--w40)', fontVariantNumeric: 'tabular-nums' }}>#{c.indice + 1}</span>
                      </button>
                    ))}
                    {articulosCoinciden.length > 0 && (
                      <div style={{ padding: '8px 16px 4px', fontSize: 11, fontWeight: 800, color: 'var(--w40)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Artículos</div>
                    )}
                    {articulosCoinciden.map(({ it, cliente: c, indice }) => {
                      const z = zonaDe(it)
                      const { nombre, talla } = separarTalla(it.descripcion)
                      return (
                        <button key={it.id} onClick={() => { irA(indice); setBusqueda('') }}
                          style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', borderBottom: '1px solid var(--w05)', padding: '10px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ flex: 'none', fontSize: 18 }}>{z.emoji}</span>
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: 'var(--tinta)' }}>
                              {nombre}{talla ? ` · talla ${talla}` : ''}{(it.cantidad || 1) > 1 ? ` · ×${it.cantidad}` : ''}
                            </span>
                            <span style={{ display: 'block', fontSize: 12, color: 'var(--w50)' }}>
                              {c.nombre} · {z.nombre}{it.estado === 'empacado' ? ' · ya empacado' : it.estado === 'pendiente' ? ' · pendiente' : it.estado === 'no_llego' ? ' · no llegó' : ''}
                            </span>
                          </span>
                          <span style={{ flex: 'none', fontSize: 11.5, color: 'var(--w40)', fontVariantNumeric: 'tabular-nums' }}>#{indice + 1}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div style={{ maxWidth: 820, margin: movil ? '0 auto 10px' : '0 auto 14px', fontSize: 13, color: 'var(--w55)' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={ocultarEntregados}
                    onChange={e => { setOcultarEntregados(e.target.checked); setIndice(0) }} />
                  {movil ? 'Ocultar clientes ya entregados' : 'Ocultar clientes ya entregados (los que tienen pendientes o sin llegar siguen apareciendo)'}
                </label>
              </div>

              {/* Navegación: grande y directa */}
              {!(recolector && seguir && miPareja) && <div style={{ maxWidth: 820, margin: movil ? '0 auto 12px' : '0 auto 16px', display: movil ? 'flex' : 'grid', gap: movil ? 8 : 10 }}>
                {movil && (
                  <input type="number" inputMode="numeric" value={indice + 1} aria-label="Ir al cliente número"
                    onChange={e => { const v = parseInt(e.target.value, 10); if (!isNaN(v)) irA(v - 1) }}
                    style={{ width: 64, flex: 'none', textAlign: 'center', background: 'rgba(193,85,58,0.12)', color: 'var(--tinta)', border: `1px solid ${clay[500]}`, borderRadius: 12, fontSize: 17, fontWeight: 800, boxSizing: 'border-box' }} />
                )}
                <button onClick={() => { const i = siguienteLibre(indice); if (i >= 0) irA(i); else irAlInicioDeMiTramo() }}
                  style={{ flex: movil ? 1 : undefined, minHeight: movil ? 52 : 60, borderRadius: 14, border: 'none', background: clay[500], color: '#fff', fontSize: movil ? 17 : 18, fontWeight: 800, cursor: 'pointer' }}>
                  ⏭ Siguiente por empacar{deFin ? ' (hacia atrás)' : ''}
                </button>
                {movil ? null : <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button onClick={irAlInicioDeMiTramo} style={{ ...navBtnStyle, minHeight: 48, ...(movil ? { flex: 1, padding: '0 8px', whiteSpace: 'nowrap' } : {}) }}>⏮ {miTramo ? (movil ? 'Mi tramo' : 'Inicio de mi tramo') : 'Primero'}</button>
                  <button onClick={() => irA(indice - 1)} style={{ ...navBtnStyle, minHeight: 48, ...(movil ? { flex: 1, padding: '0 8px' } : {}) }}>◀ Ant</button>
                  <input type="number" inputMode="numeric" value={indice + 1} aria-label="Número de cliente"
                    onChange={e => { const v = parseInt(e.target.value, 10); if (!isNaN(v)) irA(v - 1) }}
                    style={{ width: movil ? 64 : 76, flex: 'none', minHeight: 48, textAlign: 'center', background: 'rgba(193,85,58,0.12)', color: 'var(--tinta)', border: `1px solid ${clay[500]}`, borderRadius: 10, fontSize: 16, fontWeight: 700, boxSizing: 'border-box' }} />
                  <button onClick={() => irA(indice + 1)} style={{ ...navBtnStyle, minHeight: 48, ...(movil ? { flex: 1, padding: '0 8px' } : {}) }}>Sig ▶</button>
                </div>}
              </div>}

              </>)}

              {/* Card de cliente */}
              {cliente && !debeElegir && (
                <div style={{ maxWidth: 820, margin: '0 auto', background: 'var(--w05)', border: '1px solid var(--w10)', borderRadius: 12, overflow: 'hidden' }}>

                  {/* Header */}
                  <div style={{ padding: movil ? '14px 14px 12px' : '24px 28px', borderBottom: '1px solid var(--w08)', display: 'flex', alignItems: movil ? 'flex-start' : 'center', justifyContent: 'space-between', gap: movil ? 10 : 20 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {movil && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--w50)', marginBottom: 2 }}>Cliente {indice + 1} de {total}</div>}
                      <div style={{ fontSize: movil ? 24 : 32, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15, overflowWrap: 'anywhere' }}>{cliente.nombre}</div>
                      <div style={{ fontSize: movil ? 15 : 17, color: 'var(--w55)', marginTop: movil ? 4 : 6, fontVariantNumeric: 'tabular-nums' }}>📞 {cliente.telefono || '—'}</div>
                    </div>
                    <div style={{ flex: 'none', background: pillPorStatus[cliente.status].bg, color: pillPorStatus[cliente.status].color, borderRadius: 999, padding: movil ? '5px 10px' : '8px 16px', fontSize: movil ? 12 : 14, fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {pillPorStatus[cliente.status].label}
                    </div>
                  </div>

                  {recolector && (
                    <div style={{ margin: movil ? '10px 10px 0' : '12px 20px 0', padding: '10px 12px', borderRadius: 12, background: seguir && miPareja ? 'var(--azul-suave)' : 'var(--w05)', border: `2px solid ${seguir && miPareja ? 'var(--azul)' : 'var(--w14)'}`, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 180, fontSize: 14, fontWeight: 800, color: 'var(--tinta)' }}>
                        {!miPareja ? `🏃 Equipo ${pareja.equipo}: esperando a que tu compañero abra un cliente en la computadora…`
                          : seguir ? (miPareja.cliente_actual_id === cliente.cliente_id ? `🏃 Siguiendo al empacador del equipo ${pareja.equipo}` : `🏃 Tu empacador va en ${miPareja.cliente_actual_nombre || 'otro cliente'}`)
                          : `⏸ No estás siguiendo. Tu empacador va en ${miPareja.cliente_actual_nombre || 'otro cliente'}`}
                      </div>
                      {miPareja && (
                        <button type="button" onClick={() => setSeguir(v => !v)}
                          style={{ minHeight: 40, padding: '0 12px', borderRadius: 10, border: '1px solid var(--w20)', background: 'var(--sup)', color: 'var(--tinta)', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>
                          {seguir ? 'Dejar de seguir' : 'Volver a seguir'}
                        </button>
                      )}
                    </div>
                  )}
                  {(aviso || alguienAqui(cliente) || (duenoDe(cliente) && !enMiTramo(cliente))) && (
                    <div style={{ padding: movil ? '10px 10px 0' : '12px 20px 0', display: 'grid', gap: 8 }}>
                      {alguienAqui(cliente) && <div style={{ background: 'rgba(239,68,68,0.1)', border: '2px solid var(--rojo)', borderRadius: 12, padding: '10px 14px', fontSize: 15, fontWeight: 800, color: 'var(--rojo-t)' }}>🔒 {alguienAqui(cliente).nombre} está empacando a este cliente ahora</div>}
                      {duenoDe(cliente) && !enMiTramo(cliente) && <div style={{ background: 'rgba(250,204,21,0.14)', border: '1px solid rgba(250,204,21,0.5)', borderRadius: 12, padding: '10px 14px', fontSize: 14, fontWeight: 700, color: 'var(--ambar)' }}>Este cliente es del tramo de {duenoDe(cliente).nombre}</div>}
                      {aviso && <div style={{ background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.4)', borderRadius: 12, padding: '10px 14px', fontSize: 14, fontWeight: 700, color: 'var(--azul)' }}>🔄 {aviso}</div>}
                    </div>
                  )}

                  {/* Items */}
                  <div style={{ padding: movil ? '12px 10px' : '18px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* Banner de piezas */}
                    {movil ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'linear-gradient(90deg,rgba(193,85,58,0.16),rgba(193,85,58,0.04))', border: '1px solid rgba(193,85,58,0.35)', borderRadius: 12 }}>
                        <div style={{ fontSize: 34, fontWeight: 900, color: clay[300], lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{cliente.piezasBolsa}</div>
                        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
                          <div style={{ fontSize: 15, fontWeight: 800 }}>📦 piezas en la bolsa</div>
                          <div style={{ fontSize: 12, color: 'var(--w55)', fontWeight: 600 }}>Sin contar frágiles</div>
                        </div>
                        {cliente.piezasFragil > 0 && (
                          <div style={{ flex: 'none', textAlign: 'center', background: 'rgba(250,204,21,0.16)', border: '1px solid rgba(250,204,21,0.5)', borderRadius: 10, padding: '4px 10px' }}>
                            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--ambar)', lineHeight: 1 }}>{cliente.piezasFragil}</div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--w70)' }}>⚠️ aparte</div>
                          </div>
                        )}
                      </div>
                    ) : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: '14px 16px', marginBottom: 4, background: 'linear-gradient(90deg,rgba(193,85,58,0.16),rgba(193,85,58,0.04))', border: `1px solid rgba(193,85,58,0.35)`, borderRadius: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ flex: 'none', width: 52, height: 52, borderRadius: 12, background: clay[500], display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>📦</div>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--w50)' }}>Piezas a empacar en bolsa</div>
                          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--w70)', marginTop: 2 }}>No incluye artículos frágiles (se entregan aparte)</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'stretch', gap: 10 }}>
                        <div style={{ textAlign: 'center', background: 'rgba(193,85,58,0.2)', border: `1px solid rgba(193,85,58,0.5)`, borderRadius: 12, padding: '8px 24px', minWidth: 100 }}>
                          <div style={{ fontSize: 40, fontWeight: 900, color: clay[300], lineHeight: 1 }}>{cliente.piezasBolsa}</div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--w70)', marginTop: 3 }}>piezas</div>
                        </div>
                        {cliente.piezasFragil > 0 && (
                          <div style={{ textAlign: 'center', background: 'rgba(250,204,21,0.16)', border: '1px solid rgba(250,204,21,0.5)', borderRadius: 12, padding: '8px 20px', minWidth: 92 }}>
                            <div style={{ fontSize: 40, fontWeight: 900, color: 'var(--ambar)', lineHeight: 1 }}>{cliente.piezasFragil}</div>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--w70)', marginTop: 3 }}>⚠️ aparte</div>
                          </div>
                        )}
                      </div>
                    </div>
                    )}

                    {/* Cuántas piezas faltan por tocar */}
                    {cliente.items.length > 0 && cliente.status !== 'entregado' && (
                      recolector ? (
                        <div style={{ fontSize: 15, fontWeight: 800, color: faltanRecoger > 0 ? 'var(--ambar)' : 'var(--verde)' }}>
                          {faltanRecoger > 0 ? `Por recoger: ${faltanRecoger} de ${cliente.items.length} artículos` : '✓ Ya recogiste todo de este cliente'}
                        </div>
                      ) : (
                      <div style={{ fontSize: 15, fontWeight: 800, color: faltanPiezas > 0 ? 'var(--ambar)' : 'var(--verde)' }}>
                        {faltanPiezas > 0 ? `Toca cada pieza al meterla en la bolsa · faltan ${faltanPiezas}` : '✓ Todas las piezas contadas'}
                      </div>
                      )
                    )}

                    {/* Lista de artículos normales: una casilla grande por pieza */}
                    {ordenarPorZona(cliente.items).map((item, idxZ, arrZ) => {
                      const zona = zonaDe(item)
                      const primeroDeZona = idxZ === 0 || zonaDe(arrZ[idxZ - 1]).clave !== zona.clave
                      const cuantosZona = arrZ.filter(x => zonaDe(x).clave === zona.clave).length
                      const { nombre: nombreSinTalla, talla: tallaItem } = separarTalla(item.descripcion)
                      const n = item.cantidad || 1
                      const hechas = piezasContadas(item)
                      const completo = hechas >= n
                      const entregado = item.estado === 'Entregado'
                      const recogido = !!recogidos[item.id] || item.estado === 'empacado' || entregado
                      return (
                        <Fragment key={item.id}>
                        {primeroDeZona && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 4px 0', fontSize: 13, fontWeight: 800, color: 'var(--w55)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            <span style={{ fontSize: 20 }}>{zona.emoji}</span>{zona.nombre}
                            <span style={{ background: 'var(--w08)', borderRadius: 999, padding: '1px 9px', fontSize: 12 }}>{cuantosZona}</span>
                          </div>
                        )}
                        <div style={{ padding: movil ? '12px' : '14px', borderRadius: 14,
                          background: (recolector ? recogido : completo) ? 'rgba(15,138,99,0.06)' : 'var(--w04)',
                          border: entregado ? '1px solid var(--w10)'
                            : recolector ? (recogido ? '2px solid var(--verde)' : '2px dashed var(--w30)')
                            : (faltaContar && !completo) ? '2px solid var(--rojo)' : (n > 1 && !completo) ? `2px solid ${clay[500]}` : '1px solid var(--w10)' }}>
                          <div style={{ display: 'flex', alignItems: movil ? 'flex-start' : 'center', gap: movil ? 12 : 14 }}>
                            <FotoPedido url={fotos[item.id]} descripcion={item.descripcion} tam={movil ? 76 : 72}
                              onAmpliar={fotos[item.id] ? () => setFotoModal({ url: fotos[item.id], descripcion: item.descripcion }) : null} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {editando?.id === item.id ? (
                                <div>
                                  <textarea value={editando.texto} autoFocus rows={2}
                                    onChange={e => setEditando({ ...editando, texto: e.target.value, error: '' })}
                                    style={{ width: '100%', boxSizing: 'border-box', fontSize: 17, fontWeight: 600, padding: '10px 12px', borderRadius: 10, border: `2px solid ${clay[500]}`, background: 'var(--sup)', color: 'var(--tinta)', fontFamily: 'inherit', resize: 'vertical' }} />
                                  {editando.error && <div style={{ color: 'var(--rojo-t)', fontSize: 13, fontWeight: 700, marginTop: 4 }}>{editando.error}</div>}
                                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                                    <button type="button" disabled={editando.guardando} onClick={() => guardarTitulo(item)}
                                      style={{ flex: 1, minHeight: 46, borderRadius: 10, border: 'none', background: 'var(--verde)', color: '#fff', fontSize: 15, fontWeight: 800, cursor: 'pointer', opacity: editando.guardando ? 0.6 : 1 }}>
                                      {editando.guardando ? 'Guardando…' : '✓ Guardar nombre'}
                                    </button>
                                    <button type="button" onClick={() => setEditando(null)}
                                      style={{ minHeight: 46, padding: '0 16px', borderRadius: 10, border: '1px solid var(--w20)', background: 'transparent', color: 'var(--w60)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancelar</button>
                                  </div>
                                </div>
                              ) : movil ? (
                                <div>
                                  <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3, color: 'var(--tinta)', overflowWrap: 'anywhere' }}>{nombreSinTalla}</div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                                    {tallaItem && (
                                      <span style={{ background: clay[500], color: '#fff', borderRadius: 8, padding: '3px 10px', fontSize: 17, fontWeight: 900, lineHeight: 1.3 }}>
                                        Talla {tallaItem}
                                      </span>
                                    )}
                                    <button type="button" disabled={entregado} onClick={() => setEditPiezas({ id: item.id, n, guardando: false, error: '' })}
                                      aria-label="Cambiar la cantidad de piezas"
                                      style={{ minHeight: 32, padding: '0 10px', borderRadius: 8, fontSize: 17, fontWeight: 900, cursor: entregado ? 'default' : 'pointer',
                                        background: n > 1 ? clay[500] : 'var(--azul-suave)', color: n > 1 ? '#fff' : 'var(--azul-t)', border: `2px solid ${n > 1 ? clay[500] : 'var(--azul-borde)'}` }}>
                                      ×{n}{n > 1 ? ' piezas' : ''}
                                    </button>
                                    {!entregado && (
                                      <button type="button" aria-label="Corregir el nombre del producto" onClick={() => setEditando({ id: item.id, texto: item.descripcion || '', guardando: false, error: '' })}
                                        style={{ minHeight: 32, padding: '0 10px', borderRadius: 8, border: '1px solid var(--w14)', background: 'var(--w05)', color: 'var(--w60)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>✏️ Editar</button>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25, color: 'var(--tinta)' }}>{nombreSinTalla}</div>
                                    {tallaItem && (
                                      <span style={{ display: 'inline-block', marginTop: 6, background: clay[500], color: '#fff', borderRadius: 10, padding: '4px 14px', fontSize: 20, fontWeight: 900 }}>
                                        Talla {tallaItem}
                                      </span>
                                    )}
                                  </div>
                                  {item.estado !== 'Entregado' && (
                                    <button type="button" aria-label="Corregir el nombre del producto" onClick={() => setEditando({ id: item.id, texto: item.descripcion || '', guardando: false, error: '' })}
                                      style={{ flex: 'none', minWidth: 44, minHeight: 44, borderRadius: 10, border: '1px solid var(--w14)', background: 'var(--w05)', fontSize: 18, cursor: 'pointer' }}>✏️</button>
                                  )}
                                </div>
                              )}
                            </div>
                            {!movil && <button type="button" disabled={entregado} onClick={() => setEditPiezas({ id: item.id, n, guardando: false, error: '' })}
                              aria-label="Cambiar la cantidad de piezas"
                              style={{ flex: 'none', minWidth: 60, textAlign: 'center', fontSize: 28, fontWeight: 900, padding: '6px 12px', borderRadius: 12, cursor: entregado ? 'default' : 'pointer',
                                background: n > 1 ? clay[500] : 'var(--azul-suave)', color: n > 1 ? '#fff' : 'var(--azul-t)', border: `2px solid ${n > 1 ? clay[500] : 'var(--azul-borde)'}` }}>
                              ×{n}{!entregado && <div style={{ fontSize: 11, fontWeight: 700, marginTop: 1 }}>✏️ cambiar</div>}
                            </button>}
                          </div>

                          {editPiezas?.id === item.id && (() => {
                            const nv = editPiezas.n
                            const ok = Number.isInteger(nv) && nv >= 1 && nv <= 99
                            const unitVenta = item.precio_venta != null ? item.precio_venta / n : null
                            const unitCosto = item.costo_mxn != null ? item.costo_mxn / n : null
                            const fila = { display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15, padding: '3px 0' }
                            return (
                              <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: 'var(--sup)', border: `2px solid ${clay[500]}` }}>
                                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 8 }}>¿Cuántas piezas son en realidad?</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                  <button type="button" onClick={() => setEditPiezas({ ...editPiezas, n: Math.max(1, (ok ? nv : 1) - 1), confirmar: false, error: '' })}
                                    style={{ width: 56, height: 56, borderRadius: 12, border: '2px solid var(--w20)', background: 'var(--w05)', fontSize: 28, fontWeight: 800, cursor: 'pointer' }}>−</button>
                                  <input type="number" inputMode="numeric" min={1} max={99} value={Number.isNaN(nv) ? '' : nv}
                                    onChange={e => setEditPiezas({ ...editPiezas, n: e.target.value === '' ? NaN : parseInt(e.target.value, 10), confirmar: false, error: '' })}
                                    style={{ width: 90, height: 56, textAlign: 'center', fontSize: 28, fontWeight: 900, borderRadius: 12, border: `2px solid ${clay[500]}`, background: 'var(--sup)', color: 'var(--tinta)' }} />
                                  <button type="button" onClick={() => setEditPiezas({ ...editPiezas, n: Math.min(99, (ok ? nv : 0) + 1), confirmar: false, error: '' })}
                                    style={{ width: 56, height: 56, borderRadius: 12, border: '2px solid var(--w20)', background: 'var(--w05)', fontSize: 28, fontWeight: 800, cursor: 'pointer' }}>+</button>
                                </div>
                                {ok && nv !== n && (unitVenta != null || unitCosto != null) && (
                                  <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 10, background: 'var(--w04)' }}>
                                    {unitVenta != null && <div style={fila}><span>Venta: {$(unitVenta)} por pieza × {nv}</span><b>{$(unitVenta * nv)} <span style={{ fontWeight: 500, color: 'var(--w50)' }}>(antes {$(item.precio_venta)})</span></b></div>}
                                    {unitCosto != null && <div style={fila}><span>Costo: {$(unitCosto)} por pieza × {nv}</span><b>{$(unitCosto * nv)} <span style={{ fontWeight: 500, color: 'var(--w50)' }}>(antes {$(item.costo_mxn)})</span></b></div>}
                                  </div>
                                )}
                                {item.estado === 'empacado' && ok && nv !== n && <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: 'var(--ambar)' }}>Este artículo ya estaba empacado: habrá que contar sus piezas otra vez.</div>}
                                {editPiezas.confirmar && ok && nv !== n && <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.1)', border: '2px solid var(--rojo)', fontSize: 15, fontWeight: 800, color: 'var(--rojo-t)' }}>⚠️ ¿Seguro? Vas a cambiar de ×{n} a ×{nv} piezas y se modifican venta, costo y utilidad. Toca de nuevo para confirmar.</div>}
                                {editPiezas.error && <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: 'var(--rojo-t)' }}>{editPiezas.error}</div>}
                                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                                  <button type="button" disabled={editPiezas.guardando} onClick={() => guardarPiezas(item)}
                                    style={{ flex: 1, minHeight: 50, borderRadius: 10, border: 'none', background: editPiezas.confirmar ? 'var(--rojo)' : 'var(--verde)', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', opacity: editPiezas.guardando ? 0.6 : 1 }}>
                                    {editPiezas.guardando ? 'Guardando…' : editPiezas.confirmar ? '⚠️ Sí, cambiar a ' + nv + ' piezas' : '✓ Guardar cantidad'}
                                  </button>
                                  <button type="button" onClick={() => setEditPiezas(null)}
                                    style={{ minHeight: 50, padding: '0 16px', borderRadius: 10, border: '1px solid var(--w20)', background: 'transparent', color: 'var(--w60)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancelar</button>
                                </div>
                              </div>
                            )
                          })()}

                          {entregado ? (
                            <div style={{ marginTop: 10 }}>{etiquetaEntregado}</div>
                          ) : (
                            <>
                              {/* Dos casillas: la del que recoge y la del que empaca. Cada quien
                                  toca la suya; la del otro sólo se ve, para saber cómo va. */}
                              {(() => {
                                const enEquipo = !!pareja.equipo
                                const yaEmpacado = item.estado === 'empacado'
                                const enBolsa = completo || yaEmpacado
                                const caja = (activo, hecho) => ({
                                  width: '100%', minHeight: 76, borderRadius: 14, padding: '8px 10px', textAlign: 'center',
                                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                                  cursor: activo ? 'pointer' : 'default',
                                  background: hecho ? (activo ? 'var(--verde)' : 'rgba(15,138,99,0.12)') : activo ? 'var(--sup)' : 'var(--w05)',
                                  color: hecho ? (activo ? '#fff' : 'var(--verde)') : activo ? 'var(--tinta)' : 'var(--w50)',
                                  border: hecho ? '2px solid var(--verde)' : activo ? `2px dashed ${clay[500]}` : '2px dotted var(--w20)',
                                })
                                const titulo = (t, activo) => (
                                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', opacity: 0.85 }}>{t}{activo ? '' : ' · 👀'}</span>
                                )
                                const puedeRecoger = recolector && !yaEmpacado
                                const puedeEmpacar = !recolector
                                return (
                                  <div style={{ display: 'grid', gridTemplateColumns: enEquipo ? '1fr 1fr' : '1fr', gap: 8, marginTop: 12 }}>
                                    {enEquipo && (
                                      <button type="button" disabled={!puedeRecoger} onClick={() => toggleRecogido(item)} aria-label="Recogido" style={caja(puedeRecoger, recogido)}>
                                        {titulo('🏃 Recoge', recolector)}
                                        <span style={{ fontSize: recogido ? 20 : 15, fontWeight: 900 }}>
                                          {recogido ? '✓ Recogido' : recolector ? (n > 1 ? `Toca al recoger las ${n}` : 'Toca al recogerlo') : 'Falta recoger'}
                                        </span>
                                      </button>
                                    )}
                                    <button type="button" disabled={!puedeEmpacar || (enBolsa && n > 1)}
                                      onClick={() => { if (n === 1) tocarPieza(item, 1); else if (hechas < n) tocarPieza(item, hechas + 1) }}
                                      aria-label={`Meter pieza en la bolsa (${hechas} de ${n})`} style={caja(puedeEmpacar, enBolsa)}>
                                      {titulo('📦 Empaca', !recolector)}
                                      <span style={{ fontSize: enBolsa ? 20 : 15, fontWeight: 900 }}>
                                        {enBolsa ? `✓ En la bolsa${n > 1 ? ` (${n})` : ''}`
                                          : !recolector ? (n > 1 ? `Toca por cada pieza · ${hechas} de ${n}` : 'Toca al meterlo')
                                          : hechas > 0 ? `${hechas} de ${n} en la bolsa` : 'Falta empacar'}
                                      </span>
                                      {n > 1 && <span style={{ fontSize: 16, letterSpacing: 3 }}>{'●'.repeat(Math.min(hechas, n))}{'○'.repeat(Math.max(0, n - hechas))}</span>}
                                    </button>
                                  </div>
                                )
                              })()}
                              {!recolector && n > 1 && hechas > 0 && item.estado !== 'empacado' && (
                                <button type="button" onClick={() => tocarPieza(item, hechas)}
                                  style={{ marginTop: 6, minHeight: 36, padding: '0 10px', border: 'none', background: 'transparent', color: 'var(--w55)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                                  ↺ Quitar una pieza
                                </button>
                              )}
                              <div style={{ display: 'flex', gap: movil ? 6 : 8, flexWrap: movil ? 'nowrap' : 'wrap', marginTop: movil ? 10 : 12 }}>
                                {!recolector && <button onClick={() => toggleFragil(item)}
                                  style={{ minHeight: 42, flex: 1, background: 'rgba(250,204,21,0.08)', color: 'var(--ambar)', border: '1px solid rgba(250,204,21,0.35)', borderRadius: 10, padding: movil ? '0 4px' : '0 10px', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>⚠️ Frágil</button>}
                                <button onClick={() => togglePendiente(item)}
                                  style={{ minHeight: 42, flex: 1, background: 'rgba(249,115,22,0.08)', color: '#f97316', border: '1px solid rgba(249,115,22,0.35)', borderRadius: 10, padding: movil ? '0 4px' : '0 10px', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>⏸ Pendiente</button>
                                <button onClick={() => toggleNoLlego(item)}
                                  style={{ minHeight: 42, flex: 1, background: 'rgba(239,68,68,0.08)', color: 'var(--rojo)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 10, padding: movil ? '0 4px' : '0 10px', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>❌ No llegó</button>
                              </div>
                            </>
                          )}
                        </div>
                        </Fragment>
                      )
                    })}

                    {cliente.items.length === 0 && cliente.fragilItems.length === 0 && cliente.pendienteItems.length === 0 && (
                      <div style={{ textAlign: 'center', padding: '28px 20px', color: 'var(--w40)', fontSize: 15 }}>
                        Todos los artículos están en sin llegar, frágiles o pendientes.
                      </div>
                    )}
                  </div>

                  {/* Movidos a Frágiles */}
                  {cliente.fragilItems.length > 0 && (
                    <div style={{ padding: movil ? '0 10px 6px' : '0 20px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ambar)', padding: '0 6px 2px' }}>⚠️ Artículos frágiles</div>
                      {cliente.fragilItems.map(it => (
                        <div key={it.id} style={{ background: 'rgba(250,204,21,0.08)', border: '1px solid rgba(250,204,21,0.3)', borderRadius: 10, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                            <FotoPedido url={fotos[it.id]} descripcion={it.descripcion} tam={44}
                              style={{ borderRadius: 8, border: '1px solid rgba(250,204,21,0.4)' }}
                              onAmpliar={fotos[it.id] ? () => setFotoModal({ url: fotos[it.id], descripcion: it.descripcion }) : null} />
                            <div style={{ fontSize: 14, color: 'var(--ambar)', fontWeight: 600 }}>{it.descripcion} · ×{it.cantidad || 1}</div>
                          </div>
                          {it.estado === 'Entregado' ? etiquetaEntregado : (
                          <button onClick={() => toggleFragil(it)}
                            style={{ background: 'transparent', color: 'var(--w60)', border: '1px solid var(--w20)', borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                            ↩ Quitar frágil
                          </button>)}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Movidos a Pendientes */}
                  {cliente.pendienteItems.length > 0 && (
                    <div style={{ padding: movil ? '0 10px 6px' : '0 20px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#f97316', padding: '0 6px 2px' }}>⏸ Artículos pendientes</div>
                      {cliente.pendienteItems.map(it => (
                        <div key={it.id} style={{ background: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: 10, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <FotoPedido url={fotos[it.id]} descripcion={it.descripcion} tam={44}
                              onAmpliar={fotos[it.id] ? () => setFotoModal({ url: fotos[it.id], descripcion: it.descripcion }) : null} />
                            <div style={{ fontSize: 14, color: '#f97316', fontWeight: 600 }}>{it.descripcion} · ×{it.cantidad || 1}</div>
                          </div>
                          <button onClick={() => togglePendiente(it)}
                            style={{ background: 'transparent', color: 'var(--w60)', border: '1px solid var(--w20)', borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                            ↩ Regresar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Movidos a sin llegar */}
                  {cliente.noLlegoItems.length > 0 && (
                    <div style={{ padding: movil ? '0 10px 6px' : '0 20px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--rojo)', padding: '0 6px 2px' }}>❌ Sin llegar</div>
                      {cliente.noLlegoItems.map(it => (
                        <div key={it.id} style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <FotoPedido url={fotos[it.id]} descripcion={it.descripcion} tam={44}
                              onAmpliar={fotos[it.id] ? () => setFotoModal({ url: fotos[it.id], descripcion: it.descripcion }) : null} />
                            <div style={{ fontSize: 14, color: 'var(--w70)' }}>
                              <span style={{ textDecoration: 'line-through' }}>{it.descripcion}</span> · ×{it.cantidad || 1}
                            </div>
                          </div>
                          <button onClick={() => toggleNoLlego(it)}
                            style={{ background: 'transparent', color: 'var(--w60)', border: '1px solid var(--w20)', borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                            ↩ Regresar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Selector de tipo de empaque (al final: primero se recolecta, luego se elige la bolsa) */}
                  <div ref={selectorEmpaqueRef} style={{ padding: movil ? '4px 10px 14px' : '4px 20px 14px' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: avisoEmpaque ? 'var(--rojo)' : 'var(--w50)', marginBottom: 8 }}>
                      {avisoEmpaque ? '⚠️ Elige el tipo de empaque para poder marcar al cliente' : 'Ahora elige el tipo de empaque de esta bolsa'}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {Object.entries(TIPO_EMPAQUE).map(([key, meta]) => {
                        const activo = cliente.tipoEmpaque === key
                        return (
                          <button key={key} onClick={() => setTipoEmpaqueCliente(key)}
                            style={{
                              flex: 1, minWidth: 0, display: 'flex', flexDirection: movil ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: movil ? 2 : 8,
                              padding: movil ? '10px 4px' : '12px 10px', minHeight: movil ? 72 : undefined, borderRadius: 12, cursor: 'pointer',
                              background: activo ? `${meta.color}26` : 'var(--w04)',
                              border: `1.5px solid ${activo ? meta.color : (avisoEmpaque ? 'var(--rojo)' : 'var(--w14)')}`,
                              color: activo ? meta.color : 'var(--w70)',
                            }}>
                            <span style={{ fontSize: movil ? 22 : 18 }}>{meta.icon}</span>
                            <span style={{ textAlign: movil ? 'center' : 'left' }}>
                              <div style={{ fontSize: 14, fontWeight: 800, lineHeight: 1.2 }}>{meta.label}</div>
                              <div style={{ fontSize: 11, fontWeight: 500, opacity: 0.75, lineHeight: 1.2 }}>{meta.sub}</div>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Acción. En el celular va fija abajo (ver barra al final). */}
                  {!movil && <div style={{ padding: '8px 20px 24px' }}>
                    {errorLote && (
                      <div style={{ background: 'rgba(var(--rojo-rgb),0.08)', border: '1px solid rgba(var(--rojo-rgb),0.3)', borderRadius: 10, padding: '10px 14px', color: 'var(--rojo-t)', fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
                        ⚠️ {errorLote}
                      </div>
                    )}
                    {cliente.status === 'entregado' ? (
                      <div style={{ textAlign: 'center', background: 'rgba(96,165,250,0.12)', border: '1px solid rgba(96,165,250,0.35)', color: 'var(--azul)', borderRadius: 12, padding: 18, fontSize: 17, fontWeight: 800 }}>
                        🚚 Pedido entregado
                      </div>
                    ) : (
                    <button onClick={marcarClienteEmpacado} disabled={procesando}
                      style={{
                        width: '100%', border: 'none', borderRadius: 12, padding: 18, fontSize: 18, fontWeight: 800, cursor: procesando ? 'wait' : 'pointer',
                        background: cliente.status === 'empacado' ? 'rgba(52,211,153,0.15)' : (faltanPiezas > 0 || faltaEmpaque) ? 'var(--w14)' : 'var(--verde)',
                        color: cliente.status === 'empacado' ? 'var(--verde)' : (faltanPiezas > 0 || faltaEmpaque) ? 'var(--w60)' : '#ffffff',
                        boxShadow: cliente.status === 'empacado' ? 'none' : '0 6px 20px rgba(52,211,153,0.25)',
                        opacity: procesando ? 0.6 : 1,
                      }}>
                      {cliente.status === 'empacado' ? '✅ Cliente empacado — clic para desmarcar' : faltanPiezas > 0 ? `Faltan ${faltanPiezas} pieza${faltanPiezas === 1 ? '' : 's'} por tocar` : faltaEmpaque ? '📦 Elige el tipo de empaque' : '✅ Cliente empacado'}
                    </button>
                    )}
                  </div>}
                </div>
              )}

              {/* Barra fija del celular: anterior · empacar · siguiente, siempre a la mano */}
              {movil && cliente && !debeElegir && (
                <div style={{ position: 'fixed', left: 0, right: 0, bottom: 'var(--barra-inf, 0px)', zIndex: 55, background: 'var(--sup)', borderTop: '1px solid var(--w10)', boxShadow: '0 -6px 20px rgba(0,0,0,0.08)', padding: '8px 10px' }}>
                  {errorLote && (
                    <div style={{ color: 'var(--rojo-t)', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>⚠️ {errorLote}</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                    <button type="button" onClick={() => { if (recolector) setSeguir(false); irA(indice - 1) }} disabled={indice === 0} aria-label="Cliente anterior"
                      style={{ ...navBtnStyle, flex: 'none', width: 52, padding: 0, fontSize: 18, opacity: indice === 0 ? 0.4 : 1 }}>◀</button>
                    {recolector ? (
                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', borderRadius: 12, minHeight: 54, fontSize: 16, fontWeight: 800,
                        background: faltanRecoger > 0 ? 'var(--w08)' : 'rgba(52,211,153,0.15)', color: faltanRecoger > 0 ? 'var(--w70)' : 'var(--verde)' }}>
                        {faltanRecoger > 0 ? `🏃 Faltan ${faltanRecoger} por recoger` : '✓ Todo recogido'}
                      </div>
                    ) : cliente.status === 'entregado' ? (
                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(96,165,250,0.12)', border: '1px solid rgba(96,165,250,0.35)', color: 'var(--azul)', borderRadius: 12, minHeight: 54, fontSize: 16, fontWeight: 800 }}>🚚 Entregado</div>
                    ) : (
                      <button onClick={marcarClienteEmpacado} disabled={procesando}
                        style={{
                          flex: 1, minHeight: 54, border: 'none', borderRadius: 12, padding: '0 10px', fontSize: 16, fontWeight: 800, cursor: procesando ? 'wait' : 'pointer',
                          background: cliente.status === 'empacado' ? 'rgba(52,211,153,0.15)' : (faltanPiezas > 0 || faltaEmpaque) ? 'var(--w14)' : 'var(--verde)',
                          color: cliente.status === 'empacado' ? 'var(--verde)' : (faltanPiezas > 0 || faltaEmpaque) ? 'var(--w60)' : '#ffffff',
                          opacity: procesando ? 0.6 : 1,
                        }}>
                        {procesando ? 'Guardando…' : cliente.status === 'empacado' ? '✅ Empacado · tocar para desmarcar' : faltanPiezas > 0 ? `Faltan ${faltanPiezas} pieza${faltanPiezas === 1 ? '' : 's'}` : faltaEmpaque ? '📦 Elige empaque' : '✅ Cliente empacado'}
                      </button>
                    )}
                    <button type="button" onClick={() => { if (recolector) setSeguir(false); irA(indice + 1) }} disabled={indice >= total - 1} aria-label="Cliente siguiente"
                      style={{ ...navBtnStyle, flex: 'none', width: 52, padding: 0, fontSize: 18, opacity: indice >= total - 1 ? 0.4 : 1 }}>▶</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ============ TAB ARTÍCULOS FRÁGILES ============ */}
      {!cargando && tab === 'fragil' && (
        <div style={{ maxWidth: 920, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: movil ? 12 : 16 }}>
            <h2 style={{ margin: 0, fontSize: movil ? 19 : 22, fontWeight: 800 }}>Artículos frágiles</h2>
            <div style={{ fontSize: 14, color: 'var(--w50)' }}>{fragilTodos.length} artículo(s) en esta entrega</div>
          </div>

          {fragilTodos.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {fragilTodos.map(row => (
                <div key={row.id} style={{ background: 'rgba(250,204,21,0.06)', border: '1px solid rgba(250,204,21,0.28)', borderRadius: 12, padding: movil ? '12px' : '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: movil ? 10 : 20, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: movil ? 12 : 14, minWidth: movil ? '100%' : 0, flex: 1 }}>
                    <FotoPedido url={fotos[row.id]} descripcion={row.descripcion} tam={72}
                      style={{ border: '2px solid rgba(250,204,21,0.5)' }}
                      onAmpliar={fotos[row.id] ? () => setFotoModal({ url: fotos[row.id], descripcion: row.descripcion }) : null} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>{row.descripcion}</div>
                      <div style={{ fontSize: 14, color: 'var(--w55)', marginTop: 3 }}>
                        <span style={{ color: 'var(--ambar)', fontWeight: 600 }}>Cliente:</span> {row.clienteNombre} · Cant. {row.cantidad || 1}
                      </div>
                    </div>
                  </div>
                  {row.estado === 'Entregado' ? etiquetaEntregado : (
                  <button onClick={() => toggleFragil(row)}
                    style={{ background: 'var(--w07)', color: 'var(--w70)', border: '1px solid var(--w20)', borderRadius: 10, padding: '11px 16px', fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    ↩ Quitar frágil
                  </button>)}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--w40)' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>Ningún artículo marcado como frágil.</div>
            </div>
          )}
        </div>
      )}

      {/* ============ TAB PENDIENTES ============ */}
      {!cargando && tab === 'pendiente' && (
        <div style={{ maxWidth: 920, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: movil ? 12 : 16 }}>
            <h2 style={{ margin: 0, fontSize: movil ? 19 : 22, fontWeight: 800 }}>Artículos pendientes</h2>
            <div style={{ fontSize: 14, color: 'var(--w50)' }}>{pendienteTodos.length} artículo(s) en esta entrega</div>
          </div>

          {pendienteTodos.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {pendienteTodos.map(row => (
                <div key={row.id} style={{ background: 'rgba(249,115,22,0.06)', border: '1px solid rgba(249,115,22,0.28)', borderRadius: 12, padding: movil ? '12px' : '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: movil ? 10 : 20, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: movil ? 12 : 14, minWidth: movil ? '100%' : 0, flex: 1 }}>
                    <FotoPedido url={fotos[row.id]} descripcion={row.descripcion} tam={movil ? 76 : 80}
                      style={{ border: '1px solid rgba(249,115,22,0.4)' }}
                      onAmpliar={fotos[row.id] ? () => setFotoModal({ url: fotos[row.id], descripcion: row.descripcion }) : null} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>{row.descripcion}</div>
                      <div style={{ fontSize: 14, color: 'var(--w55)', marginTop: 3 }}>
                        <span style={{ color: '#f97316', fontWeight: 600 }}>Cliente:</span> {row.clienteNombre} · Cant. {row.cantidad || 1}
                      </div>
                    </div>
                  </div>
                  {confirmarCancelar?.id === row.id ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flex: 'none' }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--rojo)' }}>¿Cancelar este pedido? Ya no se entregará.</div>
                      <div style={{ display: 'flex', gap: 10 }}>
                        <button onClick={() => setConfirmarCancelar(null)} disabled={confirmarCancelar.guardando}
                          style={{ background: 'transparent', color: 'var(--w60)', border: '1px solid var(--w20)', borderRadius: 10, padding: '11px 16px', fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          No
                        </button>
                        <button onClick={() => confirmarCancelacion(row)} disabled={confirmarCancelar.guardando}
                          style={{ background: 'rgba(239,68,68,0.14)', color: 'var(--rojo)', border: '1px solid rgba(239,68,68,0.5)', borderRadius: 10, padding: '11px 16px', fontSize: 14, fontWeight: 700, cursor: confirmarCancelar.guardando ? 'wait' : 'pointer', opacity: confirmarCancelar.guardando ? 0.6 : 1, whiteSpace: 'nowrap' }}>
                          {confirmarCancelar.guardando ? 'Cancelando…' : 'Sí, cancelar'}
                        </button>
                      </div>
                      {confirmarCancelar.error && <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--rojo)' }}>{confirmarCancelar.error}</div>}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 10, flex: 'none', flexWrap: 'wrap' }}>
                      <button onClick={() => togglePendiente(row)}
                        style={{ background: 'var(--w07)', color: 'var(--w70)', border: '1px solid var(--w20)', borderRadius: 10, padding: '11px 16px', fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        ↩ Regresar a lista
                      </button>
                      <button onClick={() => setConfirmarCancelar({ id: row.id, guardando: false, error: '' })}
                        style={{ background: 'rgba(239,68,68,0.14)', color: 'var(--rojo)', border: '1px solid rgba(239,68,68,0.5)', borderRadius: 10, padding: '11px 16px', fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        🚫 Cancelado
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--w40)' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>Ningún artículo marcado como pendiente.</div>
            </div>
          )}
        </div>
      )}

      {/* ============ TAB ARTÍCULOS SIN LLEGAR ============ */}
      {!cargando && tab === 'nollego' && (
        <div style={{ maxWidth: 920, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: movil ? 12 : 16 }}>
            <h2 style={{ margin: 0, fontSize: movil ? 19 : 22, fontWeight: 800 }}>Artículos sin llegar</h2>
            <div style={{ fontSize: 14, color: 'var(--w50)' }}>{noLlegoTodos.length} artículo(s) en esta entrega</div>
          </div>

          {noLlegoTodos.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {noLlegoTodos.map(row => (
                <div key={row.id} style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.28)', borderRadius: 12, padding: movil ? '12px' : '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: movil ? 10 : 20, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: movil ? 12 : 14, minWidth: movil ? '100%' : 0, flex: 1 }}>
                    <FotoPedido url={fotos[row.id]} descripcion={row.descripcion} tam={movil ? 76 : 80}
                      style={{ border: '1px solid rgba(239,68,68,0.4)' }}
                      onAmpliar={fotos[row.id] ? () => setFotoModal({ url: fotos[row.id], descripcion: row.descripcion }) : null} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>{row.descripcion}</div>
                      <div style={{ fontSize: 14, color: 'var(--w55)', marginTop: 3 }}>
                        <span style={{ color: 'var(--rojo)', fontWeight: 600 }}>Cliente:</span> {row.clienteNombre} · Cant. {row.cantidad || 1}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flex: movil ? '1 1 100%' : 'none' }}>
                    <button onClick={() => cancelarPedido(row)}
                      style={{ background: 'rgba(239,68,68,0.14)', color: 'var(--rojo)', border: '1px solid rgba(239,68,68,0.5)', borderRadius: 10, padding: '11px 16px', flex: movil ? 1 : 'none', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                      🚫 Cancelar pedido
                    </button>
                    <button onClick={() => pasarASiguienteEntrega(row)} disabled={!siguienteEntrega}
                      title={siguienteEntrega ? '' : 'No hay una entrega posterior disponible'}
                      style={{ background: 'rgba(193,85,58,0.14)', color: clay[300], border: `1px solid rgba(193,85,58,0.5)`, borderRadius: 10, padding: '11px 16px', flex: movil ? 1 : 'none', fontSize: 14, fontWeight: 700, cursor: siguienteEntrega ? 'pointer' : 'not-allowed', opacity: siguienteEntrega ? 1 : 0.5 }}>
                      📅 Pasar a siguiente entrega
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--w40)' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>Ningún artículo marcado como "No llegó".</div>
            </div>
          )}
        </div>
      )}

      {/* Lightbox */}
      {fotoModal && (
        <div onClick={() => setFotoModal(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.92)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'zoom-out' }}>
          <div style={{ fontSize: 13, color: 'var(--w60)', marginBottom: 14, textAlign: 'center', maxWidth: 500 }}>{fotoModal.descripcion}</div>
          <img src={fotoModal.url} alt={fotoModal.descripcion}
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: '100%', maxHeight: '80vh', objectFit: 'contain', borderRadius: 14, boxShadow: '0 20px 60px rgba(0,0,0,0.7)' }} />
          <button onClick={() => setFotoModal(null)}
            style={{ marginTop: 20, background: 'var(--w10)', color: 'var(--tinta)', border: '1px solid var(--w20)', borderRadius: 10, padding: '10px 28px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
            Cerrar
          </button>
        </div>
      )}
    </div>
  )
}
