'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { Check, Clock, Eye, FileText, ListChecks, MessageCircle, Plus, RotateCcw } from 'lucide-react'
import { paraWaMe } from '@/lib/whatsapp/telefono'
import { Foto } from '@/app/components/catalogo/Piezas'
import { FotoGrande } from '@/app/components/pos/ProductoFoto'
import { Campo, Pantalla, useAvisos } from '@/app/components/pedidos/Piezas'

// Pedidos específicos que llegan por WhatsApp. Vive como pestaña dentro de
// Encargos > Pedidos (1 sep 2026) y también en /admin/pendientes, que es la
// ruta que sigue usando el menú de colaboradores.
// Los comprobantes se atienden en Anticipos, donde aplicarlos crea el pago;
// el tipo "sin responder" se eliminó porque no funcionaba en la práctica.
const TIPO = 'pedido_especifico'
const POR_PAGINA = 30

function haceCuanto(fecha) {
  const ms = Date.now() - new Date(fecha).getTime()
  const min = Math.floor(ms / 60000)
  if (min < 1) return 'justo ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  return `hace ${Math.floor(h / 24)} d`
}

function tonoUrgencia(fecha) {
  const min = Math.floor((Date.now() - new Date(fecha).getTime()) / 60000)
  return min >= 60 ? 'pd-mal' : min >= 15 ? 'pd-ojo' : ''
}

// Para separar la lista por antigüedad sin cambiar el orden.
const TRAMOS = ['Hoy', 'Esta semana', 'Más antiguas']
function tramoDe(fecha) {
  const d = new Date(fecha), hoy = new Date()
  if (d.toDateString() === hoy.toDateString()) return 'Hoy'
  return hoy - d < 7 * 86400000 ? 'Esta semana' : 'Más antiguas'
}

// El bucket guarda tanto fotos como PDFs de comprobante bajo la misma
// columna imagen_url. Un <img> no puede mostrar un PDF — se detecta por la
// extensión (antes del ?token de la URL firmada) y se muestra como enlace.
function esPdf(url) {
  return (url || '').split('?')[0].toLowerCase().endsWith('.pdf')
}

const MAS_AL_ELEGIR = 100
// Lo que se puede hacer con varias a la vez, y cómo se deshace cada cosa.
const VARIAS = {
  descartar: { pregunta: 'Marcar como «Esto no era»', detalle: 'Salen de la lista y quedan en Descartadas, por si necesitas regresar alguna.', hecha: 'descartada', hechas: 'descartadas', volver: 'restaurar' },
  resolver: { pregunta: 'Marcar como listas', detalle: 'Salen de la lista y quedan en Resueltas, por si necesitas regresar alguna.', hecha: 'marcada como lista', hechas: 'marcadas como listas', volver: 'reabrir' },
  reabrir: { pregunta: 'Reabrir', detalle: 'Regresan a Por atender.', hecha: 'reabierta', hechas: 'reabiertas', volver: 'resolver' },
  restaurar: { pregunta: 'Devolver a la lista', detalle: 'Regresan a Por atender.', hecha: 'devuelta a la lista', hechas: 'devueltas a la lista', volver: 'descartar' },
}

export default function PedidosWhatsApp({ embebido = false, onCambio }) {
  const [vista, setVista] = useState('activos') // 'activos' | 'resueltos'
  const [pendientes, setPendientes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [form, setForm] = useState({
    tipo: TIPO, telefono_whatsapp: '', nombre_whatsapp: '',
    resumen: '',
  })

  const [descarteReciente, setDescarteReciente] = useState(null) // { id, resumen, fila } para el "Deshacer"
  const [foto, setFoto] = useState(null)
  const { avisar: aviso, preguntar, mensajes: avisos } = useAvisos()
  // Marcar varias a la vez: null = apagado; si no, los ids elegidos.
  const [elegidas, setElegidas] = useState(null)
  const [aplicando, setAplicando] = useState(false)
  const [loteReciente, setLoteReciente] = useState(null) // { filas, texto, volver }
  const eligiendo = useRef(false)
  useEffect(() => { eligiendo.current = !!elegidas }, [elegidas])
  const [hayMas, setHayMas] = useState(false)
  const [cargandoMas, setCargandoMas] = useState(false)
  // Cuántas veces se pidió "Ver más". Si ya se expandió la lista, el refresco
  // automático se pausa para no mover lo que la persona está revisando.
  const paginasCargadas = useRef(1)
  // Para ignorar respuestas viejas si se cambia de vista a media carga.
  const peticion = useRef(0)

  // Fecha por la que se ordena (y se pagina) cada vista.
  const columnaOrden = vista === 'resueltos' ? 'resuelto_en'
    : vista === 'descartados' ? 'descartado_en'
    : 'creado_en'

  const urlLista = useCallback((antes, limite = POR_PAGINA) => {
    const q = new URLSearchParams({ vista, tipo: TIPO, limite: String(limite) })
    if (antes) q.set('antes', antes)
    return `/api/pendientes?${q.toString()}`
  }, [vista])

  // Primera página (las más recientes). Se usa al entrar y en el refresco.
  const cargar = useCallback(async () => {
    const miPeticion = ++peticion.current
    try {
      const data = await fetch(urlLista()).then(r => r.json())
      if (miPeticion !== peticion.current) return
      if (data.ok) {
        setPendientes(data.pendientes)
        setHayMas(!!data.hay_mas)
        paginasCargadas.current = 1
      }
    } finally {
      if (miPeticion === peticion.current) setCargando(false)
    }
  }, [urlLista])

  const cargarMas = async () => {
    const ultima = pendientes[pendientes.length - 1]
    if (!ultima || cargandoMas) return
    setCargandoMas(true)
    try {
      const data = await fetch(urlLista(ultima[columnaOrden], elegidas ? MAS_AL_ELEGIR : POR_PAGINA)).then(r => r.json())
      if (data.ok) {
        setPendientes(prev => {
          const ya = new Set(prev.map(p => p.id))
          return [...prev, ...data.pendientes.filter(p => !ya.has(p.id))]
        })
        setHayMas(!!data.hay_mas)
        paginasCargadas.current += 1
      }
    } finally {
      setCargandoMas(false)
    }
  }

  // Al cambiar de vista se vacía la lista: si no, por un momento se vería la
  // vista anterior con los botones de la nueva.
  const cambiarVista = (v) => {
    if (v === vista) return
    setVista(v)
    setPendientes([])
    setHayMas(false)
    setCargando(true)
    setMostrarForm(false)
    setElegidas(null)
    setLoteReciente(null)
  }
  useEffect(() => {
    const primera = setTimeout(cargar, 0)
    // Refresco cada 30 s, sólo con la pestaña a la vista y sin haber pedido
    // "Ver más".
    const intervalo = setInterval(() => {
      if (document.hidden || paginasCargadas.current > 1 || eligiendo.current) return
      cargar()
    }, 30000)
    return () => { clearTimeout(primera); clearInterval(intervalo) }
  }, [cargar])

  // El aviso de "Deshacer" se va solo a los 8 segundos.
  useEffect(() => {
    if (!descarteReciente) return
    const t = setTimeout(() => setDescarteReciente(null), 8000)
    return () => clearTimeout(t)
  }, [descarteReciente])

  useEffect(() => {
    if (!loteReciente) return
    const t = setTimeout(() => setLoteReciente(null), 15000)
    return () => clearTimeout(t)
  }, [loteReciente])

  // El motivo de un rechazo tiene que verse: si no, parece que ya quedó.
  const avisar = (texto) => aviso(texto, true)

  const enviarAccion = (id, accion, extra = {}) =>
    fetch('/api/pendientes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, accion, ...extra }),
    }).then(res => res.json()).then(r => { onCambio?.(); return r }).catch(() => ({ ok: false, mensaje: 'No se pudo conectar. Intenta de nuevo.' }))

  // Los botones actualizan la pantalla al instante y guardan en segundo
  // plano, sin volver a bajar toda la lista (antes cada clic esperaba el
  // guardado, luego la recarga completa con fotos). Si el servidor se niega
  // o falla, la lista vuelve a como estaba y se muestra el motivo.
  const accion = async (id, accion) => {
    const antes = pendientes
    if (accion === 'ver') {
      setPendientes(ps => ps.map(p => p.id === id ? { ...p, estado: 'visto', atendido: { nombre: 'Tú' } } : p))
    } else {
      // resolver / reabrir / restaurar: la tarjeta sale de la vista actual.
      setPendientes(ps => ps.filter(p => p.id !== id))
    }
    const r = await enviarAccion(id, accion)
    // El servidor puede negarse a cerrar un comprobante sin su pago. Ese
    // mensaje tiene que verse, si no el colaborador cree que ya quedó.
    if (!r.ok) {
      setPendientes(antes)
      avisar(r.mensaje || 'No se pudo guardar. Intenta de nuevo.')
    }
  }

  // "Esto no era": saca el pendiente de la lista de un solo clic, sin
  // confirmación previa, y ofrece deshacer unos segundos. Se prefirió esto a
  // la doble confirmación porque el descarte va a ser frecuente (el
  // clasificador genera de más a propósito) y confirmar cada vez estorba;
  // el deshacer solo aparece cuando hizo falta. No borra: ver
  // docs/PENDIENTES.md §7.
  const descartar = async (id) => {
    const antes = pendientes
    const previo = pendientes.find(p => p.id === id)
    setPendientes(ps => ps.filter(p => p.id !== id))
    setDescarteReciente({ id, resumen: previo?.resumen || '', fila: previo || null })
    const r = await enviarAccion(id, 'descartar')
    if (!r.ok) {
      setPendientes(antes)
      setDescarteReciente(null)
      avisar(r.mensaje || 'No se pudo descartar. Intenta de nuevo.')
    }
  }

  const deshacerDescarte = async () => {
    if (!descarteReciente) return
    const { id, fila } = descarteReciente
    setDescarteReciente(null)
    // Vuelve a su lugar (por fecha) sin recargar.
    if (fila) {
      setPendientes(ps => [...ps, { ...fila, estado: fila.estado }]
        .sort((a, b) => new Date(b.creado_en) - new Date(a.creado_en)))
    }
    const r = await enviarAccion(id, 'restaurar')
    if (!r.ok) {
      avisar(r.mensaje || 'No se pudo deshacer. Intenta de nuevo.')
      cargar()
    } else if (!fila) {
      cargar()
    }
  }

  const enviarVarias = (ids, accion) =>
    fetch('/api/pendientes', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, accion }),
    }).then(res => res.json()).catch(() => ({ ok: false, mensaje: 'No se pudo conectar. Intenta de nuevo.' }))

  const alternar = (ids, poner) => setElegidas(e => {
    const s = new Set(e)
    ids.forEach(id => (poner ? s.add(id) : s.delete(id)))
    return s
  })

  const aplicarVarias = async (tipo) => {
    const filas = pendientes.filter(p => elegidas.has(p.id))
    if (!filas.length) return
    const n = filas.length
    const t = VARIAS[tipo]
    if (!(await preguntar({ titulo: `¿${t.pregunta} ${n} ${n === 1 ? 'solicitud' : 'solicitudes'}?`, texto: t.detalle, si: `Sí, ${n === 1 ? 'esa' : `las ${n}`}` }))) return
    setAplicando(true)
    const r = await enviarVarias(filas.map(p => p.id), tipo)
    setAplicando(false)
    onCambio?.()
    if (!r.ok) {
      avisar(r.mensaje || 'No se pudo guardar. Intenta de nuevo.')
      cargar()
      setElegidas(new Set())
      return
    }
    // Las que no cambiaron ya las había atendido alguien más: también salen.
    const hechas = new Set(r.ids)
    setPendientes(ps => ps.filter(p => !elegidas.has(p.id)))
    setElegidas(null)
    setDescarteReciente(null)
    setLoteReciente({ filas: filas.filter(p => hechas.has(p.id)), texto: `${hechas.size} ${hechas.size === 1 ? t.hecha : t.hechas}`, volver: t.volver })
    // Si se vació lo que se veía pero hay más, se trae lo siguiente.
    if (n === pendientes.length) cargar()
  }

  const deshacerVarias = async () => {
    const { filas, volver } = loteReciente
    setLoteReciente(null)
    const r = await enviarVarias(filas.map(p => p.id), volver)
    onCambio?.()
    if (!r.ok) avisar(r.mensaje || 'No se pudo deshacer. Intenta de nuevo.')
    cargar()
  }

  const agregarAMano = async () => {
    if (!form.telefono_whatsapp || !form.resumen) {
      setMensaje('Falta teléfono o resumen'); return
    }
    setGuardando(true)
    const res = await fetch('/api/pendientes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
      }),
    })
    const data = await res.json()
    setGuardando(false)
    if (!data.ok) { setMensaje(data.mensaje || 'Error al guardar'); return }
    setForm({ tipo: TIPO, telefono_whatsapp: '', nombre_whatsapp: '', resumen: '' })
    setMostrarForm(false)
    setMensaje('')
    cargar()
    onCambio?.()
  }

  const filtrados = pendientes.filter(p => p.tipo === TIPO)

  const fechaDe = (p) => p[columnaOrden]
  const contenido = (
    <>
      <section className="pv-vidrio pd-barra">
        <div className="pd-fila">
          {[['activos', 'Por atender'], ['resueltos', 'Resueltas'], ['descartados', 'Descartadas']].map(([k, n]) => (
            <button key={k} type="button" className="ct-cat" aria-pressed={vista === k} onClick={() => cambiarVista(k)}>{n}</button>
          ))}
          <button type="button" className="pv-claro pd-fin" aria-pressed={!!elegidas} disabled={!filtrados.length || aplicando} onClick={() => { setElegidas(e => (e ? null : new Set())); setMostrarForm(false) }}><ListChecks size={18} aria-hidden />{elegidas ? 'Cancelar selección' : 'Seleccionar varias'}</button>
          {vista === 'activos' && !elegidas && <button type="button" className="pv-claro" aria-expanded={mostrarForm} onClick={() => setMostrarForm(m => !m)}><Plus size={18} aria-hidden />Agregar a mano</button>}
        </div>
        {mostrarForm && (
          <form className="pd-form" onSubmit={e => { e.preventDefault(); agregarAMano() }}>
            <div className="pd-d2">
              <Campo et="Teléfono"><input type="tel" placeholder="10 dígitos" value={form.telefono_whatsapp} onChange={e => setForm({ ...form, telefono_whatsapp: e.target.value })} /></Campo>
              <Campo et="Nombre, si se sabe"><input value={form.nombre_whatsapp} onChange={e => setForm({ ...form, nombre_whatsapp: e.target.value })} /></Campo>
            </div>
            <Campo et="Qué pide"><textarea rows={2} placeholder="Ej. tenis Nike blancos talla 7" value={form.resumen} onChange={e => setForm({ ...form, resumen: e.target.value })} /></Campo>
            {mensaje && <p className="pd-msg pd-mal" role="alert">{mensaje}</p>}
            <div className="pd-botones">
              <button type="button" className="pv-claro" onClick={() => setMostrarForm(false)}>Cancelar</button>
              <button className="pv-btn" disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar'}</button>
            </div>
          </form>
        )}
      </section>

      {cargando ? <section className="pv-vidrio ct-nada"><p className="ct-h2">Cargando solicitudes…</p></section>
        : filtrados.length === 0 ? (
          <section className="pv-vidrio ct-nada"><p className="ct-h2">{vista === 'activos' ? 'Nada pendiente por aquí' : vista === 'descartados' ? 'Nada descartado' : 'Todavía no hay resueltas'}</p></section>
        ) : TRAMOS.map(tramo => {
          const lista = filtrados.filter(p => tramoDe(fechaDe(p)) === tramo)
          if (!lista.length) return null
          return (
            <section key={tramo} className="pd-form" aria-label={tramo}>
              <div className="pd-fila">
                <h2 className="pd-sep">{tramo}</h2>
                {elegidas && <Todas lista={lista} elegidas={elegidas} onAlternar={alternar} texto={lista.length === 1 ? 'esta' : `estas ${lista.length}`} />}
              </div>
              <div className="pd-sol">
                {lista.map(p => <Solicitud key={p.id} p={p} vista={vista} cuando={fechaDe(p)} elegida={elegidas ? elegidas.has(p.id) : null} onElegir={() => alternar([p.id], !elegidas.has(p.id))} onAccion={accion} onDescartar={descartar} onFoto={setFoto} />)}
              </div>
            </section>
          )
        })}

      {hayMas && !cargando && (
        <button type="button" className="pv-claro" onClick={cargarMas} disabled={cargandoMas}>{cargandoMas ? 'Cargando…' : `Ver ${elegidas ? MAS_AL_ELEGIR : POR_PAGINA} más antiguas`}</button>
      )}

      {elegidas && filtrados.length > 0 && (
        <div className="pv-vidrio pd-lotebar" role="region" aria-label="Solicitudes seleccionadas">
          <div>
            <b aria-live="polite">{elegidas.size} {elegidas.size === 1 ? 'seleccionada' : 'seleccionadas'}</b>
            <Todas lista={filtrados} elegidas={elegidas} onAlternar={alternar} texto={filtrados.length === 1 ? 'la que se ve' : `las ${filtrados.length}`} />
          </div>
          <div className="pd-lotebot">
            {(vista === 'activos' ? [['descartar', 'Esto no era'], ['resolver', 'Listo']] : vista === 'resueltos' ? [['reabrir', 'Reabrir']] : [['restaurar', 'Devolver a la lista']]).map(([k, t]) => (
              <button key={k} type="button" className={k === 'descartar' ? 'pv-claro pd-quita' : 'pv-btn'} disabled={!elegidas.size || aplicando} onClick={() => aplicarVarias(k)}>{k === 'resolver' && <Check size={18} aria-hidden />}{aplicando ? 'Guardando…' : t}</button>
            ))}
          </div>
        </div>
      )}
      {loteReciente && (
        <div className="pd-aviso2" role="status">
          <span>{loteReciente.texto}</span>
          {loteReciente.filas.length > 0 && <button type="button" onClick={deshacerVarias}>Deshacer</button>}
        </div>
      )}

      {foto && <FotoGrande foto={foto} onCerrar={() => setFoto(null)} />}
      {avisos}
      {/* "Deshacer" en lugar de preguntar cada vez: no estorba cuando el descarte
          era correcto y protege igual del error de dedo. */}
      {descarteReciente && (
        <div className="pd-aviso2" role="status">
          <span>Descartada{descarteReciente.resumen ? `: ${descarteReciente.resumen}` : ''}</span>
          <button type="button" onClick={deshacerDescarte}>Deshacer</button>
        </div>
      )}
    </>
  )
  return embebido ? contenido : <Pantalla titulo="Solicitudes">{contenido}</Pantalla>
}

function Todas({ lista, elegidas, onAlternar, texto }) {
  const todas = lista.every(p => elegidas.has(p.id))
  return <button type="button" className="ct-liga" onClick={() => onAlternar(lista.map(p => p.id), !todas)}>{todas ? 'Quitar' : 'Seleccionar'} {texto}</button>
}

function Solicitud({ p, vista, cuando, elegida, onElegir, onAccion, onDescartar, onFoto }) {
  const nombre = p.clientes?.nombre || p.nombre_whatsapp || p.telefono_whatsapp
  const activa = vista === 'activos'
  const nueva = activa && p.estado === 'nuevo'
  return (
    <article className="pv-vidrio pd-so" data-elegida={elegida || undefined}>
      {/* Al seleccionar, toda la tarjeta es la casilla. */}
      {elegida !== null && <button type="button" className="pd-casilla" role="checkbox" aria-checked={elegida} aria-label={`${nombre}: ${p.resumen}`} onClick={onElegir}><i>{elegida && <Check size={18} aria-hidden />}</i></button>}
      <div className="pd-ar">
        {p.imagen_url && !esPdf(p.imagen_url) && <button type="button" className="pd-mini" aria-label="Ver la foto que mandó" onClick={() => onFoto({ url: p.imagen_url, descripcion: p.resumen || nombre })}><Foto url={p.imagen_url} /></button>}
        <div>
          <h3>{nombre}</h3>
          <p>{p.resumen}</p>
          <div className="pd-sellos">
            <span className={`pd-sello ${activa ? tonoUrgencia(cuando) : ''}`}><Clock size={14} aria-hidden />{haceCuanto(cuando)}</span>
            {p.estado === 'visto' && p.atendido?.nombre && <span className="pd-sello pd-azul"><Eye size={14} aria-hidden />Lo ve: {p.atendido.nombre}</span>}
            {vista === 'resueltos' && p.resuelto?.nombre && <span className="pd-sello pd-ok"><Check size={14} aria-hidden />Resuelta por {p.resuelto.nombre}</span>}
            {vista === 'descartados' && p.descartado?.nombre && <span className="pd-sello">Descartada por {p.descartado.nombre}</span>}
          </div>
          {p.imagen_url && esPdf(p.imagen_url) && <a className="ct-liga pd-pdf" href={p.imagen_url} target="_blank" rel="noreferrer"><FileText size={17} aria-hidden />Ver archivo (PDF)</a>}
        </div>
      </div>
      {elegida === null && <div className="pd-pie">
        <a className="pv-claro pd-wa" href={`https://wa.me/${paraWaMe(p.telefono_whatsapp)}`} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden />Abrir chat</a>
        {activa && <button type="button" className="pv-btn" onClick={() => onAccion(p.id, 'resolver')}><Check size={18} aria-hidden />Listo</button>}
        {nueva && <button type="button" className="pv-claro" onClick={() => onAccion(p.id, 'ver')}>Yo lo veo</button>}
        {activa && <button type="button" className="pv-claro pd-quita" style={nueva ? undefined : { gridColumn: '1/-1' }} title="La IA no debió generar esto" onClick={() => onDescartar(p.id)}>Esto no era</button>}
        {!activa && <button type="button" className="pv-claro" onClick={() => onAccion(p.id, vista === 'resueltos' ? 'reabrir' : 'restaurar')}><RotateCcw size={17} aria-hidden />{vista === 'resueltos' ? 'Reabrir' : 'Devolver a la lista'}</button>}
      </div>}
    </article>
  )
}
