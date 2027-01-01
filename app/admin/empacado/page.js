'use client'
// Empacado: un cliente a la vez, con sus fotos en grande. Tocar la foto la
// agranda; el botón de abajo cuenta la pieza. Aquí viven los datos, el tiempo
// real y lo que se guarda; lo que se ve está en app/components/empacado/.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/empacado/empacado.css'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Footprints, Package, Printer, Search, User } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Espera, diaCorto } from '@/app/components/caja/Piezas'
import { nombreEntrega, useAvisos } from '@/app/components/pedidos/Piezas'
import Mesa, { Aparte } from '@/app/components/empacado/Partes'
import { Equipos, FotoGrande, Lista, Opciones } from '@/app/components/empacado/Ventanas'
import EtiquetasBolsa from '@/app/components/EtiquetasBolsa'
import { agruparClientes, contadasDe, piezasDe, plural, quien, siguienteIndice, tramoDe } from '@/lib/empacado/cuentas'

const SIN_RED = 'No se guardó, no hay conexión. Intenta de nuevo.'
const pedir = (url, cuerpo) => fetch(url, cuerpo && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(async r => { const d = await r.json(); return r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : d })
  .catch(() => ({ ok: false, sinRed: true, mensaje: SIN_RED }))

const PESTANAS = [['emp', 'Empacar'], ['fr', 'Frágiles'], ['pe', 'Pendientes'], ['nl', 'Sin llegar']]
const SOLO = { equipo: null, rol: 'empacador', elegido: false }
const clavePareja = id => `empacado_pareja_${id}`
const leerPareja = id => {
  try {
    const p = JSON.parse(localStorage.getItem(clavePareja(id)) || 'null')
    if (p && (p.equipo === null || (Number.isInteger(p.equipo) && p.equipo >= 1 && p.equipo <= 6))) return { equipo: p.equipo, rol: p.rol === 'recolector' ? 'recolector' : 'empacador', elegido: true }
  } catch {}
  return SOLO
}
// Las fotos se firman por una hora; se piden de nuevo antes de que venzan.
const FOTO_VENCE = 45 * 60000
// Lo que otro aparato puede cambiar y aquí se ve.
const VIVOS = ['estado', 'tipo_empaque', 'apartado_fragil', 'cantidad', 'descripcion', 'precio_venta', 'precio_usd', 'costo_mxn', 'utilidad']
const igual = (a, b) => (a ?? null) === (b ?? null) || (!a && !b)

export default function Empacado() {
  const [entregas, setEntregas] = useState(null)
  const [error, setError] = useState('')
  const [entregaId, setEntregaId] = useState('')
  const leerEntregas = useCallback(async () => {
    const d = await pedir('/api/entregas')
    if (!d.ok) { setError(d.sinRed ? 'No hay conexión.' : d.mensaje || 'No se pudieron leer las entregas.'); return }
    setError('')
    // Más reciente primero para elegir; se abre en la próxima por entregar.
    const l = [...(d.entregas || [])].sort((a, b) => (b.fecha_entrega || '').localeCompare(a.fecha_entrega || ''))
    setEntregas(l)
    const futuras = l.filter(e => e.estado === 'futura')
    setEntregaId(String((futuras[futuras.length - 1] || l[0])?.id || ''))
  }, [])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { leerEntregas() }, [leerEntregas])

  if (!entregas || !entregaId) {
    return <main className="pv ct cj dm em"><div className="pv-marco"><Espera error={error || (entregas ? 'Todavía no hay entregas.' : '')} texto="Cargando las entregas…" onReintentar={leerEntregas} /></div></main>
  }
  // Con `key`, cambiar de entrega empieza de cero: nada de la anterior se queda.
  return <Entrega key={entregaId} entregaId={entregaId} entregas={entregas} onEntrega={setEntregaId} />
}

function Entrega({ entregaId, entregas, onEntrega }) {
  const [pedidos, setPedidos] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('emp')
  const [sel, setSel] = useState({ id: null, pos: 0 }) // el cliente por su id: si la lista cambia, no se brinca a otro
  const [fotos, setFotos] = useState({})               // { [pedido.id]: { url, t, r } }
  const [vivo, setVivo] = useState({ yo: '', equipo: [], parejas: [], plan: null, listo: false })
  const [conteo, setConteo] = useState({})             // piezas contadas por artículo, compartidas por todos
  const [recogidos, setRecogidos] = useState({})
  const [pareja, setPareja] = useState(() => leerPareja(entregaId))
  const [seguir, setSeguir] = useState(true)
  const [ventana, setVentana] = useState(() => (leerPareja(entregaId).elegido ? null : { t: 'equipo' }))
  const [falta, setFalta] = useState(false)
  const [ocultar, setOcultar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [sinRed, setSinRed] = useState(false)
  const [vuelta, setVuelta] = useState(0)              // vuelve a revisar qué fotos faltan o ya vencieron
  const { avisar, preguntar, mensajes } = useAvisos()

  const canalRef = useRef(null)
  const tickRef = useRef(() => {})
  const verRef = useRef({})
  const escribiendo = useRef(0)   // cambios míos en vuelo
  const cambios = useRef(0)       // sube con cada cambio mío: una respuesta pedida antes ya no sirve
  const colas = useRef({})        // conteo por artículo: se manda de uno en uno y en orden
  const ocupadoRef = useRef(false)
  const salio = useRef(null)
  const turno = useRef(0)
  const refCliente = useRef(null)

  const cargar = useCallback(async () => {
    const n = ++turno.current, c = cambios.current
    const d = await pedir(`/api/reportes/pedidos?entrega_id=${entregaId}&fotos=no`)
    if (n !== turno.current) return
    // Si falla con la lista ya en pantalla, se queda la que hay.
    if (!d.ok) { setError(d.sinRed ? 'No hay conexión.' : d.mensaje || 'No se pudo leer la entrega.'); return }
    if (c !== cambios.current) { setTimeout(() => tickRef.current(), 300); return }
    setError('')
    setPedidos(d.pedidos || [])
  }, [entregaId])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { cargar() }, [cargar])

  /* ── Quién lleva qué ── */
  const todos = useMemo(() => agruparClientes(pedidos || []), [pedidos])
  // Un entregado con algo pendiente o sin llegar nunca se esconde: justo ésos
  // son los que hay que seguir viendo.
  const clientes = useMemo(() => (ocultar ? todos.filter(c => !(c.status === 'entregado' && !c.noLlegoItems.length && !c.pendienteItems.length)) : todos), [todos, ocultar])
  const posDe = useMemo(() => Object.fromEntries(todos.map((c, i) => [c.cliente_id, i + 1])), [todos])
  const enEquipo = !!pareja.equipo
  const recolector = enEquipo && pareja.rol === 'recolector'
  const guia = enEquipo ? vivo.parejas.find(x => x.equipo === pareja.equipo && x.cliente_actual_id) : null
  const siguiendo = recolector && seguir && !!guia && clientes.some(c => c.cliente_id === guia.cliente_actual_id)
  const tramo = enEquipo && vivo.plan && pareja.equipo <= vivo.plan ? tramoDe(pareja.equipo, vivo.plan, todos.length) : null
  const enTramo = (c, t = tramo) => !t || (posDe[c.cliente_id] >= t.desde && posDe[c.cliente_id] <= t.hasta)
  const otros = vivo.equipo.filter(e => e.nombre !== vivo.yo)
  // Un recolector solo acompaña a su empacador: no "aparta" al cliente.
  const alguienAqui = c => otros.find(e => e.cliente_actual_id === c.cliente_id && e.rol !== 'recolector' && !(enEquipo && e.equipo === pareja.equipo))
  const primero = t => { let i = clientes.findIndex(c => enTramo(c, t) && c.status === 'pendiente' && !alguienAqui(c)); if (i < 0) i = clientes.findIndex(c => enTramo(c, t)); return Math.max(0, i) }

  const idVisto = siguiendo ? guia.cliente_actual_id : sel.id
  const hallado = clientes.findIndex(c => c.cliente_id === idVisto)
  const indice = hallado >= 0 ? hallado : Math.max(0, Math.min(sel.pos, clientes.length - 1))
  const cliente = clientes[indice] || null
  const irA = i => { const k = Math.max(0, Math.min(clientes.length - 1, i)); if (clientes[k]) setSel({ id: clientes[k].cliente_id, pos: k }); setFalta(false) }

  // Dónde empezar: lo primero que falta de mi parte, no siempre el cliente 1.
  // Y si el que estaba en pantalla salió de la lista, se dice y se fija el nuevo.
  const perdido = sel.id && !siguiendo && hallado < 0
  useEffect(() => {
    if (!clientes.length || (!sel.id && !vivo.listo)) return
    /* eslint-disable react-hooks/set-state-in-effect */
    if (!sel.id) irA(primero(tramo))
    else if (perdido) { irA(indice); avisar('Ese cliente ya no está en la lista. Te pasé al que sigue.', true) }
    else if (!siguiendo && hallado !== sel.pos) setSel(s => ({ ...s, pos: hallado }))
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientes, sel.id, sel.pos, hallado, siguiendo, perdido, vivo.listo])

  // Hay que elegir equipo si bajaron el número y el mío ya no existe.
  const sinEquipo = enEquipo && !!vivo.plan && pareja.equipo > vivo.plan
  const ver = ventana || (sinEquipo ? { t: 'equipo' } : null)

  // Al cambiar de cliente, su nombre queda a la vista. Solo entonces: marcar
  // un artículo nunca mueve la pantalla.
  const idCliente = cliente?.cliente_id
  const antesRef = useRef(null)
  useLayoutEffect(() => {
    const antes = antesRef.current
    antesRef.current = idCliente
    if (!antes || !idCliente || antes === idCliente || !refCliente.current) return
    const tope = window.matchMedia('(max-width:860px)').matches ? 66 : 10
    const y = refCliente.current.getBoundingClientRect().top
    if (y < tope) window.scrollTo(0, window.scrollY + y - tope)
  }, [idCliente])

  /* ── Tiempo real ── */
  useEffect(() => { verRef.current = { cliente, pedidos, tramo, pareja, eligiendo: ver?.t === 'equipo' } })
  // Solo dice "algo cambió": cada aparato vuelve a pedir los datos a nuestro
  // servidor, que sí revisa la sesión.
  const avisarCambio = () => { try { canalRef.current?.send({ type: 'broadcast', event: 'cambio', payload: {} }) } catch {} }
  useEffect(() => {
    let espera = null
    const canal = supabase.channel(`empacado-${entregaId}`, { config: { broadcast: { self: false } } })
    canal.on('broadcast', { event: 'cambio' }, () => { clearTimeout(espera); espera = setTimeout(() => tickRef.current(), 250) })
    canal.subscribe()
    canalRef.current = canal
    return () => { clearTimeout(espera); canalRef.current = null; supabase.removeChannel(canal) }
  }, [entregaId])

  // Pregunta qué cambió y avisa en qué cliente voy: cada 3 s en equipo, cada
  // 10 s solo, y al instante cuando llega un aviso.
  useEffect(() => {
    let vigente = true, ultimo = 0, fallas = 0
    const tick = async () => {
      if (document.hidden || !vigente) return
      ultimo = Date.now()
      const v = verRef.current, n = cambios.current, deja = salio.current
      const d = await pedir('/api/empacado/vivo', {
        entrega_id: entregaId,
        cliente_actual_id: v.cliente?.cliente_id || null,
        cliente_actual_nombre: v.cliente?.nombre || null,
        tramo: v.tramo || undefined,
        equipo: v.pareja?.equipo || undefined,
        rol: v.pareja?.equipo ? v.pareja.rol : undefined,
        salio: deja || undefined,
      })
      if (!vigente) return
      if (!d.ok) { if (++fallas >= 2) setSinRed(true); return }
      fallas = 0
      setSinRed(false)
      if (salio.current === deja) salio.current = null
      setVivo({ yo: d.yo, equipo: d.equipo || [], parejas: d.parejas || [], plan: d.plan_equipos || null, listo: true })
      // Si mientras tanto toqué algo, esta respuesta ya es vieja.
      if (escribiendo.current > 0 || n !== cambios.current) return
      const c = {}, r = {}
      for (const x of d.conteos || []) { if (x.contadas) c[x.pedido_id] = x.contadas; if (x.recogido) r[x.pedido_id] = true }
      setConteo(c)
      setRecogidos(r)
      const actuales = verRef.current.pedidos
      if (!actuales) return
      const nuevo = new Map((d.pedidos || []).map(x => [x.id, x]))
      // Entró, salió o cambió de cliente algún artículo: se vuelve a leer todo.
      if (nuevo.size !== actuales.length || actuales.some(x => !nuevo.has(x.id) || nuevo.get(x.id).cliente_id !== x.cliente_id)) { cargar(); return }
      const distintos = new Set(actuales.filter(x => VIVOS.some(k => !igual(x[k], nuevo.get(x.id)[k]))).map(x => x.id))
      if (!distintos.size) return
      setPedidos(l => l.map(x => (distintos.has(x.id) ? { ...x, ...Object.fromEntries(VIVOS.map(k => [k, nuevo.get(x.id)[k]])) } : x)))
      if (!v.pareja?.equipo && v.cliente && actuales.some(x => distintos.has(x.id) && x.cliente_id === v.cliente.cliente_id)) avisar('Alguien acaba de cambiar a este cliente. Ya se actualizó.')
    }
    tickRef.current = tick
    tick()
    const id = setInterval(() => { const v = verRef.current; if (Date.now() - ultimo >= (v.pareja?.equipo || v.eligiendo ? 2800 : 9800)) tick() }, 1000)
    const volver = () => { if (!document.hidden) { tick(); setVuelta(n => n + 1) } }
    document.addEventListener('visibilitychange', volver)
    const foto = setInterval(() => setVuelta(n => n + 1), 5 * 60000)
    return () => { vigente = false; clearInterval(id); clearInterval(foto); document.removeEventListener('visibilitychange', volver); tickRef.current = () => {} }
  }, [entregaId, cargar, avisar])

  // El empacador avisa en cuanto cambia de cliente, para que su recolector lo
  // siga sin esperar.
  useEffect(() => {
    if (!enEquipo || recolector || !idCliente) return
    const t = setTimeout(async () => { await tickRef.current(); avisarCambio() }, 150)
    return () => clearTimeout(t)
  }, [idCliente, enEquipo, recolector, pareja.equipo])

  /* ── Fotos: solo las que se ven y las del siguiente cliente ── */
  const aparte = tab === 'emp' ? null : todos.flatMap(c => c[{ fr: 'fragilItems', pe: 'pendienteItems', nl: 'noLlegoItems' }[tab]])
  const siguiente = clientes.length ? clientes[siguienteIndice(clientes, indice, c => enTramo(c) && !alguienAqui(c))] : null
  const visibles = (aparte || [...(cliente?.todos || []), ...(siguiente?.todos || [])]).filter(p => p.imagen_url).map(p => p.id).join(',')
  const fotosRef = useRef(fotos)
  useEffect(() => { fotosRef.current = fotos })
  const pidiendo = useRef(new Set())
  useEffect(() => {
    const ids = [...new Set(visibles.split(',').filter(Boolean))].filter(id => !pidiendo.current.has(id) && Date.now() - (fotosRef.current[id]?.t || 0) > FOTO_VENCE)
    for (let i = 0; i < ids.length; i += 100) {
      const l = ids.slice(i, i + 100)
      l.forEach(id => pidiendo.current.add(id))
      pedir(`/api/pedidos/fotos?ids=${l.join(',')}`).then(d => {
        l.forEach(id => pidiendo.current.delete(id))
        if (!d.ok) { setTimeout(() => setVuelta(n => n + 1), 8000); return }
        setFotos(f => ({ ...f, ...Object.fromEntries(l.map(id => [id, { url: d.fotos?.[id] || null, t: Date.now(), r: f[id]?.r }])) }))
      })
    }
  }, [visibles, vuelta])
  // Una foto que no cargó (mala señal) se pide otra vez, una sola.
  const fotoFallo = e => {
    const id = e.target.tagName === 'IMG' && Object.keys(fotos).find(k => fotos[k].url === e.target.src)
    if (!id || fotos[id].r) return
    setTimeout(() => { setFotos(f => ({ ...f, [id]: { ...f[id], t: 0, r: true } })); setVuelta(n => n + 1) }, 2000)
  }

  /* ── Lo que se guarda ── */
  const escribir = async tarea => {
    escribiendo.current++; cambios.current++
    try { return await tarea() } finally { escribiendo.current--; cambios.current++ }
  }

  const contarLocal = (id, c) => {
    if (c.contadas !== undefined) setConteo(x => ({ ...x, [id]: c.contadas }))
    if (c.recogido !== undefined) setRecogidos(x => ({ ...x, [id]: c.recogido }))
  }
  // Con toques rápidos, dos avisos al servidor podían llegar volteados y
  // quedarse el número viejo. Cada artículo manda uno a la vez, y siempre el último.
  const guardarConteo = async (id, c) => {
    contarLocal(id, c)
    cambios.current++
    const cola = colas.current
    if (cola[id]) { cola[id] = { ...cola[id], ...c }; return }
    cola[id] = { ...c }
    await escribir(async () => {
      while (Object.keys(cola[id]).length) {
        const envio = cola[id]
        cola[id] = {}
        const d = await pedir('/api/empacado/conteo', { entrega_id: entregaId, pedido_ids: [id], ...envio })
        if (!d.ok) { avisar(d.mensaje || 'No se pudo guardar el conteo.', true); break }
        avisarCambio()
      }
    })
    delete cola[id]
    tickRef.current()
  }

  // Cada acción toca solo su campo (ver /api/empacado/marcar).
  const marcar = async (accion, items, valor) => {
    const l = [].concat(items)
    if (!l.length || ocupadoRef.current) return false
    ocupadoRef.current = true
    setOcupado(true)
    const d = await escribir(() => pedir('/api/empacado/marcar', { entrega_id: entregaId, ids: l.map(x => x.id), accion, valor }))
    ocupadoRef.current = false
    setOcupado(false)
    if (!d.ok) { avisar(d.mensaje || 'No se pudo guardar.', true); return false }
    const nuevo = new Map(d.pedidos.map(x => [x.id, x]))
    setPedidos(p => p.map(x => (nuevo.has(x.id) ? { ...x, ...nuevo.get(x.id) } : x)).filter(x => String(x.entrega_id) === String(entregaId)))
    if (['fragil', 'pendiente', 'no_llego', 'regresar', 'desempacar'].includes(accion)) {
      const pon = x => ({ ...x, ...Object.fromEntries(d.pedidos.map(p => [p.id, 0])) })
      setConteo(pon)
      if (!['fragil', 'desempacar'].includes(accion)) setRecogidos(pon)
    }
    avisarCambio()
    if (nuevo.size < l.length) { avisar('Alguien más acaba de cambiar esto. Ya se actualizó, revísalo.', true); cargar(); return false }
    return true
  }

  const piezas = async (it, n) => {
    if (ocupadoRef.current) return false
    ocupadoRef.current = true
    setOcupado(true)
    const d = await escribir(async () => {
      const r = await pedir('/api/empacado/cantidad', { id: it.id, cantidad: n })
      if (r.ok) await pedir('/api/empacado/conteo', { entrega_id: entregaId, pedido_ids: [it.id], contadas: 0 })
      return r
    })
    ocupadoRef.current = false
    setOcupado(false)
    if (!d.ok) { avisar(d.mensaje || 'No se pudo guardar.', true); return false }
    setPedidos(p => p.map(x => (x.id === it.id ? { ...x, ...d.pedido } : x)))
    contarLocal(it.id, { contadas: 0 })
    avisarCambio()
    return true
  }

  const delTramo = clientes.filter(c => enTramo(c) && c.status !== 'nada')
  const irAlSiguiente = desde => {
    const i = siguienteIndice(clientes, desde, c => enTramo(c) && !alguienAqui(c))
    if (i >= 0) { irA(i); return true }
    const quedan = delTramo.filter(c => c.status === 'pendiente' && c.cliente_id !== idCliente).length
    avisar(quedan ? `Solo ${quedan === 1 ? 'queda 1 cliente' : `quedan ${quedan} clientes`} y ya los está empacando alguien más` : tramo ? 'Tu parte de la lista está lista' : 'Ya no falta nadie por empacar')
    return false
  }
  const terminar = async () => {
    if (!cliente || ocupadoRef.current) return
    if (cliente.status === 'empacado') { await marcar('desempacar', cliente.van.filter(it => it.estado === 'empacado')); return }
    if (cliente.van.some(it => contadasDe(it, conteo) < piezasDe(it))) { setFalta(true); avisar('Todavía faltan piezas. Están marcadas en rojo.'); return }
    // Solo avanza si todo quedó guardado: si no, habría una bolsa a medias sin
    // que nadie se enterara. Lo frágil también se marca, aunque vaya aparte.
    if (await marcar('empacar', cliente.van.filter(it => it.estado !== 'Entregado'))) { if (irAlSiguiente(indice)) avisar(`${cliente.nombre}, empacado`) }
  }

  const guardarPareja = p => {
    salio.current = vivo.yo || null
    const nueva = { ...p, elegido: true }
    setPareja(nueva)
    setSeguir(true)
    setVentana(null)
    try { localStorage.setItem(clavePareja(entregaId), JSON.stringify(nueva)) } catch {}
    if (p.rol === 'empacador' && p.equipo && vivo.plan) irA(primero(tramoDe(p.equipo, vivo.plan, todos.length)))
    setTimeout(() => tickRef.current(), 0)
  }
  const guardarPlan = async n => {
    const d = await pedir('/api/empacado/plan', { entrega_id: entregaId, equipos: n })
    if (!d.ok) { avisar(d.mensaje || 'No se pudo guardar el número de equipos.', true); return }
    setVivo(v => ({ ...v, plan: n }))
    avisarCambio()
  }

  /* ── Lo que se ve ── */
  const actual = entregas.find(e => String(e.id) === String(entregaId))
  const otra = entregas.filter(e => (e.fecha_entrega || '') > (actual?.fecha_entrega || '')).at(-1)
  const v = {
    conteo, recogidos, enEquipo, recolector, falta, ocupado, sinRed, guia, siguiendo, indice, total: clientes.length, deCuantos: todos.length,
    numero: c => posDe[c.cliente_id],
    foto: it => fotos[it.id]?.url || null,
    ocupadoPor: cliente && alguienAqui(cliente), ajeno: cliente && !recolector && !enTramo(cliente),
    siguen: [...clientes.slice(indice + 1), ...clientes.slice(0, indice)].filter(c => c.status === 'pendiente' && enTramo(c)).slice(0, 4),
    otraEntrega: otra && { ...otra, dia: diaCorto(otra.fecha_entrega) },
  }
  const verCliente = id => { const i = clientes.findIndex(c => c.cliente_id === id); setVentana(null); setTab('emp'); setSeguir(false); if (i >= 0) irA(i); else { setOcultar(false); setSel({ id, pos: 0 }) } }
  const acc = {
    contar: (it, n) => guardarConteo(it.id, { contadas: Math.max(0, Math.min(piezasDe(it), n)) }),
    recoger: it => guardarConteo(it.id, { recogido: !recogidos[it.id] }),
    bolsa: k => marcar('bolsa', cliente.items.filter(it => it.estado !== 'Entregado'), cliente.tipoEmpaque === k ? null : k),
    marcar, piezas, terminar, siguiente: () => irAlSiguiente(indice), ver: verCliente,
    paso: k => { setSeguir(false); irA(indice + k) },
    seguir: si => { if (!si) irA(indice); setSeguir(si) },
    foto: it => setVentana({ t: 'foto', id: it.id }), mas: it => setVentana({ t: 'mas', id: it.id }),
    cancelar: async (it, c) => { if (await preguntar({ titulo: '¿Cancelar este pedido?', texto: `${it.descripcion}, de ${c.nombre}. Deja de contar en su cuenta.`, si: 'Sí, cancelar', no: 'No', peligro: true })) marcar('cancelar', it) },
    mover: async it => { if (await marcar('mover', it, otra.id)) avisar(`Pasó a la entrega del ${v.otraEntrega.dia}`) },
  }
  const cuenta = { emp: delTramo.filter(c => c.status === 'pendiente').length, ...Object.fromEntries([['fr', 'fragilItems'], ['pe', 'pendienteItems'], ['nl', 'noLlegoItems']].map(([k, campo]) => [k, todos.reduce((s, c) => s + c[campo].length, 0)])) }
  const listos = delTramo.length - cuenta.emp
  const companeros = enEquipo ? otros.filter(e => e.equipo === pareja.equipo) : []
  const it = ver?.id && (pedidos || []).find(p => p.id === ver.id)
  const cerrar = () => setVentana(null)
  const Rol = recolector ? Footprints : enEquipo ? Package : User

  return (
    <main className="pv ct cj dm em" onErrorCapture={fotoFallo}>
      <div className="pv-marco">
        <Encabezado seccion="Empacado" pestanas={PESTANAS} tab={tab} cuenta={pedidos ? cuenta : {}} onTab={setTab}>
          <select className="em-sel" aria-label="Entrega a empacar" value={entregaId} onChange={e => onEntrega(e.target.value)}>
            {entregas.map(e => <option key={e.id} value={e.id}>Entrega {nombreEntrega(e)}</option>)}
          </select>
          <button type="button" className="pv-claro" aria-label="Etiquetas para bolsas" disabled={!todos.length} onClick={() => setVentana({ t: 'etiquetas' })}><Printer size={21} aria-hidden /><span>Etiquetas</span></button>
        </Encabezado>
        {!pedidos ? <Espera error={error} texto="Cargando la entrega…" onReintentar={cargar} /> : !todos.length ? <section className="pv-vidrio cj-ta"><p className="ct-nada">Esta entrega no tiene clientes por empacar</p></section> : tab !== 'emp' ? <Aparte tipo={tab} clientes={todos} v={v} acc={acc} /> : (
          <>
            <section className="pv-vidrio em-av">
              <button type="button" className="em-eq" onClick={() => setVentana({ t: 'equipo' })}>
                <i><Rol size={24} aria-hidden /></i>
                <span><b>{enEquipo ? `Equipo ${pareja.equipo}, ${recolector ? 'recoges' : 'empacas'}` : 'Trabajas solo'}</b><span className="cj-su">{tramo ? `Clientes ${tramo.desde} al ${tramo.hasta}` : 'Toda la lista'}{companeros.length > 0 && `, con ${companeros.map(e => quien(e).split(' ')[0]).join(' y ')}`}</span></span>
                <ChevronDown size={20} aria-label="Cambiar" />
              </button>
              <div className="em-bar"><b>{listos} de {plural(delTramo.length, 'cliente listo', 'clientes listos')}</b><i><s style={{ width: `${delTramo.length ? listos / delTramo.length * 100 : 0}%` }} /></i></div>
              <button type="button" className="pv-claro" aria-label="Buscar cliente o artículo" onClick={() => setVentana({ t: 'lista' })}><Search size={21} aria-hidden /><span>Buscar cliente o artículo</span></button>
            </section>
            {cliente ? <Mesa c={cliente} v={v} acc={acc} refCliente={refCliente} /> : <section className="pv-vidrio cj-ta"><p className="ct-nada">Ya se entregó todo. Están ocultos en la lista de clientes.</p></section>}
          </>
        )}
      </div>

      {ver?.t === 'equipo' && pedidos && vivo.listo && <Equipos pareja={pareja} plan={vivo.plan} equipo={vivo.equipo} yo={vivo.yo} clientes={todos} onPlan={guardarPlan} onElegir={guardarPareja} onCerrar={() => (pareja.elegido && !sinEquipo ? cerrar() : guardarPareja(SOLO))} />}
      {ver?.t === 'lista' && <Lista clientes={clientes} v={v} actual={idCliente} ocultar={ocultar} onOcultar={setOcultar} onElegir={verCliente} onCerrar={cerrar} />}
      {ver?.t === 'foto' && it && <FotoGrande it={it} lista={tab === 'emp' ? cliente?.van || [] : []} v={v} acc={acc} onCambiar={id => setVentana({ t: 'foto', id })} onCerrar={cerrar} />}
      {ver?.t === 'mas' && it && <Opciones key={it.id} it={it} v={v} acc={acc} onCerrar={cerrar} />}
      {ver?.t === 'etiquetas' && <EtiquetasBolsa clientes={todos} nombreEntrega={actual ? `Entrega ${nombreEntrega(actual)}` : ''} onCerrar={cerrar} />}
      {mensajes}
    </main>
  )
}
