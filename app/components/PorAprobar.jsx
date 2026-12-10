'use client'
// "Por aprobar": borradores de venta que llegaron por WhatsApp (ver
// claude/ventas-whatsapp-preaprobacion-diseno.md en el proyecto "Sitio web
// Denog" para el diseño completo). Nunca se registra una venta real desde
// acá sola — siempre hay una persona que revisa, corrige si hace falta, y
// aprueba o descarta.
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { clay, status } from '@/lib/theme/colors'
import { separarTalla } from '@/lib/tallas'

const fmt = n => (Number(n) || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })

const inp = { width: '100%', background: 'var(--w05)', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--w12)', borderRadius: 10, padding: '9px 12px', color: 'var(--tinta)', fontSize: 14, outline: 'none', boxSizing: 'border-box', transition: 'border-color .15s' }
const inpFocus = { borderColor: clay[500] }
const lbl = { display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--w50)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }

const fmtEntrega = e => {
  const d = new Date(e.fecha_entrega + 'T12:00:00')
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}${e.nota ? ` · ${e.nota}` : ''}`
}

const fmtFechaCorta = iso => {
  const d = new Date(iso)
  return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ' · ' + d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
}

// La talla va en su propio campo, aparte del nombre. En la base sigue viviendo
// al final de la descripción ("… — talla M"), que es como la leen el estado de
// cuenta y el resto del sistema; aquí solo se arma y se desarma.
const armarDescripcion = (nombre, talla) => {
  const n = String(nombre || '').trimEnd()
  const t = String(talla || '').trim()
  return t && n.trim() ? `${n} — talla ${t}` : n
}
const conNombreYTalla = p => {
  const { nombre, talla } = separarTalla(p.descripcion)
  return { ...p, _nombre: nombre, _talla: talla || '' }
}
const TALLAS_ROPA = ['XS', 'S', 'M', 'L', 'XL', '2X', '3X']
const TALLAS_CALZADO = ['5', '6', '7', '8', '9', '10', '11', '12']
// Solo se muestran los botones que corresponden a la categoría (la talla la sigue llenando WhatsApp).
const tallasRapidas = p => p.categoria === 'Calzado' ? TALLAS_CALZADO : p.categoria === 'Ropa' ? TALLAS_ROPA : []
const lleva_talla = p => p.categoria === 'Ropa' || p.categoria === 'Calzado'

// Mismas tiendas que "Captura en lote" (lote/page.js) — lugar_compra es un
// campo de texto libre, no hay tabla de tiendas en la base. "agregar nueva"
// solo la suma a esta lista en memoria para esta sesión de revisión.
const LUGARES_BASE = ['Ross', 'TJ Maxx', 'Marshalls', 'Target', 'Walmart', 'Costco', 'Old Navy', 'Amazon', 'Burlington']
const NUEVA_TIENDA = '__nueva__'

// Campo con borde clay al enfocar — mismo <input>/<select>/<textarea> de
// siempre, solo con un toque visual que ayuda a ubicar rápido qué campo
// se está editando en una pantalla con varias tarjetas seguidas.
function Campo({ as: Tag = 'input', style, ...props }) {
  const [foco, setFoco] = useState(false)
  return <Tag {...props} style={{ ...inp, ...(foco ? inpFocus : null), ...style }}
    onFocus={e => { setFoco(true); props.onFocus?.(e) }}
    onBlur={e => { setFoco(false); props.onBlur?.(e) }} />
}

export default function PorAprobar({ embebido = false }) {
  const [pedidos, setPedidos] = useState([])
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [guardandoId, setGuardandoId] = useState(null)
  const [mensajes, setMensajes] = useState({}) // { [id]: texto }
  const [busquedas, setBusquedas] = useState({}) // { [id]: texto de búsqueda de cliente }
  const [altaClienteAbierta, setAltaClienteAbierta] = useState({}) // { [id]: bool }
  const [altaClienteForm, setAltaClienteForm] = useState({}) // { [id]: {nombre, telefono} }
  const [fotoModal, setFotoModal] = useState(null) // { url, descripcion } — lightbox, mismo patrón que empacado
  const [lugares, setLugares] = useState(LUGARES_BASE)
  const [agregandoTienda, setAgregandoTienda] = useState(false)
  const [tiendaNueva, setTiendaNueva] = useState('')
  // Mensajes de WhatsApp que ya llegaron pero todavía se están procesando
  // (bajando la foto, leyéndola con la IA). El armado se detiene en el primero
  // que falte para no emparejar de más — ver lib/whatsapp/ventasBandeja.js.
  const [enEspera, setEnEspera] = useState(0)
  // Mensajes que fallaron varias veces y se dejaron pasar para no tener
  // parada la lista. Se muestran porque un mensaje perdido en silencio es
  // exactamente lo que se está tratando de evitar.
  const [omitidos, setOmitidos] = useState(0)
  // Eduardo revisa conversación por conversación: entra a una bitácora,
  // aprueba todo lo de ahí, termina, y luego se mete a la otra. Mezclarlas en
  // una sola lista lo obliga a entrar y salir.
  const [bitacora, setBitacora] = useState('todas')

  // Tipo de cambio, impuesto, tienda, fecha de compra y entrega son datos del
  // DÍA/sesión de revisión, no de cada venta individual — mismo patrón que
  // "Captura en lote" (lote/page.js): se configuran una sola vez arriba y
  // aplican a todo lo que se apruebe en esta pasada. Si un día se revisan
  // ventas de San Diego y otro de Arizona, se ajusta este panel entre una
  // tanda y otra — igual si Eduardo está aprobando hoy compras de ayer.
  const [config, setConfig] = useState({ tipo_cambio: '', impuesto_pct: '8.6', lugar_compra: 'Ross', entrega_id: '', fecha_compra: new Date().toISOString().slice(0, 10) })
  // Navegación: "datos del día" y la ayuda se pueden plegar; los pedidos que ya
  // llegaron completos se ven en una línea (solo los que estaban listos al
  // cargar, para que una tarjeta no se encoja sola mientras la estás llenando).
  const [datosAbiertos, setDatosAbiertos] = useState(true)
  const [ayudaAbierta, setAyudaAbierta] = useState(false)
  const [compactos, setCompactos] = useState(() => new Set())
  const [abiertas, setAbiertas] = useState({}) // { [id]: true } — tarjetas compactas que se abrieron
  const [aprobandoTodos, setAprobandoTodos] = useState(false)

  const agregarTienda = () => {
    const nombre = tiendaNueva.trim()
    if (!nombre) return
    if (!lugares.includes(nombre)) setLugares(prev => [nombre, ...prev])
    setConfig(c => ({ ...c, lugar_compra: nombre }))
    setTiendaNueva('')
    setAgregandoTienda(false)
  }

  const cargar = async () => {
    setCargando(true)
    // Primero se arman las ventas que llegaron por WhatsApp desde la última
    // revisión: se recorre la bandeja en orden de llegada y cada foto se cierra
    // con el texto que venía después. Antes esto se hacía al vuelo, en
    // paralelo, y por eso el cliente terminaba pegado a la foto de otra venta.
    try {
      let a = await fetch('/api/whatsapp/ventas/armar', { method: 'POST' }).then(r => r.json())
      // Si otra pestaña/carga ya está armando (candado tomado), esta llamada
      // vuelve de inmediato con ocupado:true y armados:0 — sin esperar a que
      // la otra termine. Si seguimos de largo y pedimos la lista ya, solo
      // vemos lo que esa otra pasada alcanzó a armar hasta este instante, y
      // el resto queda invisible hasta la siguiente carga. Reintentamos hasta
      // que el candado se libere (o hasta 30 s) para traer la lista completa.
      let intentos = 0
      while (a?.ocupado && intentos < 20) {
        await new Promise(resolve => setTimeout(resolve, 1500))
        a = await fetch('/api/whatsapp/ventas/armar', { method: 'POST' }).then(r => r.json())
        intentos++
      }
      setEnEspera(a?.en_espera || 0)
      setOmitidos(a?.omitidos || 0)
    } catch { /* si falla el armado, igual se muestra lo que ya estaba */ }

    const [r, c, e] = await Promise.all([
      fetch('/api/reportes/pedidos?pendiente_aprobacion=true').then(r => r.json()),
      fetch('/api/clientes/listar').then(r => r.json()),
      fetch('/api/entregas').then(r => r.json()),
    ])
    if (r.ok) {
      const lista = r.pedidos.map(conNombreYTalla).sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en))
      setPedidos(lista)
      setCompactos(new Set(lista.filter(x => faltantes(x).length === 0).map(x => x.id)))
      setAbiertas({})
    }
    if (c.ok) setClientes(c.clientes.filter(x => x.rol === 'cliente'))
    if (e.ok) setEntregas(e.entregas || [])
    setCargando(false)
  }

  useEffect(() => { cargar() }, [])

  // Nombre y talla se editan por separado; la descripción completa se rearma.
  const editarNombreTalla = (id, cambio) => {
    setPedidos(prev => prev.map(p => {
      if (p.id !== id) return p
      let { _nombre, _talla } = { ...p, ...cambio }
      // Si en el nombre se escribe "talla M", se pasa sola al campo de talla.
      if ('_nombre' in cambio && /\btalla\b/i.test(_nombre || '')) {
        const sep = separarTalla(_nombre)
        _nombre = sep.nombre
        if (sep.talla) _talla = sep.talla
      }
      return { ...p, _nombre, _talla, descripcion: armarDescripcion(_nombre, _talla) }
    }))
  }

  const actualizarCampo = (id, campo, valor) => {
    setPedidos(prev => prev.map(p => p.id === id ? { ...p, [campo]: valor } : p))
  }

  // OJO CON LAS UNIDADES. En la base, precio_venta / precio_usd / costo_mxn son
  // SIEMPRE el importe TOTAL del renglón (ya multiplicado por piezas): así lo
  // guarda "Captura en lote" desde siempre y así lo lee el estado de cuenta.
  // Aquí, en cambio, se captura POR PIEZA. La conversión ocurre en un solo
  // lugar — al aprobar, en guardar() — y nunca mientras siga siendo borrador,
  // para que no se multiplique dos veces.
  const calcular = p => {
    const usdUnit = parseFloat(p.precio_usd) || 0
    const tc = parseFloat(config.tipo_cambio) || 0
    const imp = parseFloat(config.impuesto_pct) || 0
    const cant = parseInt(p.cantidad, 10) || 1
    const ventaUnit = parseFloat(p.precio_venta) || 0
    const venta = ventaUnit * cant
    const usd = usdUnit * cant
    const costo_mxn = usdUnit > 0 && tc > 0 ? usdUnit * (1 + imp / 100) * tc * cant : null
    const utilidad = costo_mxn != null && venta > 0 ? venta - costo_mxn : null
    return { cant, ventaUnit, venta, usd, costo_mxn, utilidad }
  }

  // Qué tan "lista" está una tarjeta para aprobarse — puramente visual,
  // no bloquea nada (eso lo sigue haciendo guardar()). Ayuda a escanear
  // rápido cuáles necesitan atención antes de llegar a esa tarjeta.
  const faltantes = p => {
    const f = []
    if (!String(p._nombre ?? p.descripcion ?? '').trim()) f.push('descripción')
    if (!p.cliente_id) f.push('cliente')
    if (!p.precio_venta) f.push('venta MXN')
    if (!p.precio_usd) f.push('costo USD')
    if (lleva_talla(p) && !String(p._talla || '').trim()) f.push('talla')
    return f
  }

  const guardar = async (p, { pendiente_aprobacion, estado }) => {
    // Aprobar es lo único que de verdad registra la venta — ahí sí exigimos
    // tipo de cambio y entrega, igual que "Captura en lote". Editar/Descartar
    // no lo necesitan: pueden pasar antes de decidir esos datos del día.
    if (!pendiente_aprobacion) {
      if (!config.tipo_cambio) { setDatosAbiertos(true); alert('Ingresa el tipo de cambio del día antes de aprobar.'); return }
      if (!config.entrega_id) { setDatosAbiertos(true); alert('Selecciona la entrega antes de aprobar.'); return }
    }
    setGuardandoId(p.id)
    const { cant, venta, usd, costo_mxn, utilidad } = calcular(p)
    // Aprobar es lo único que convierte el borrador en venta real, así que ahí
    // — y solo ahí — los precios pasan de unitarios a totales. "Editar" y
    // "Descartar" dejan el borrador tal cual, unitario, que es lo que muestra
    // el campo de la tarjeta.
    const aprobando = !pendiente_aprobacion
    const body = {
      id: p.id,
      cliente_id: p.cliente_id || null,
      entrega_id: config.entrega_id || null,
      descripcion: p.descripcion,
      lugar_compra: config.lugar_compra || null,
      cantidad: cant,
      fecha_compra: config.fecha_compra || new Date().toISOString().slice(0, 10),
      precio_usd: p.precio_usd === '' || p.precio_usd == null ? null : (aprobando ? usd : parseFloat(p.precio_usd)),
      tipo_cambio: config.tipo_cambio === '' ? null : parseFloat(config.tipo_cambio),
      impuesto_pct: config.impuesto_pct === '' ? null : parseFloat(config.impuesto_pct),
      costo_mxn,
      precio_venta: p.precio_venta === '' || p.precio_venta == null ? null : (aprobando ? venta : parseFloat(p.precio_venta)),
      utilidad,
      notas: p.notas || null,
      estado: estado || p.estado || 'comprado',
      vendedor_id: p.vendedor_id || null,
      categoria: p.categoria || null,
      apartado_fragil: !!p.apartado_fragil,
      imagen_url: p.imagen_url || null, // ruta original, nunca la firmada
      tipo_empaque: p.tipo_empaque || null,
      pendiente_aprobacion,
    }
    try {
      const res = await fetch('/api/pedidos/actualizar-pedido', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }).then(r => r.json())
      if (res.ok) {
        setMensajes(m => ({ ...m, [p.id]: pendiente_aprobacion ? 'Cambios guardados.' : 'Aprobado — ya es una venta registrada.' }))
        setPedidos(prev => pendiente_aprobacion ? prev : prev.filter(x => x.id !== p.id))
      } else {
        setMensajes(m => ({ ...m, [p.id]: 'Error: ' + res.mensaje }))
      }
    } catch (err) {
      setMensajes(m => ({ ...m, [p.id]: 'Error: ' + err.message }))
    }
    setGuardandoId(null)
  }

  const aprobar = p => guardar(p, { pendiente_aprobacion: false, estado: 'comprado' })
  const aprobarListos = async lista => {
    if (!config.tipo_cambio) { setDatosAbiertos(true); alert('Ingresa el tipo de cambio del día antes de aprobar.'); return }
    if (!config.entrega_id) { setDatosAbiertos(true); alert('Selecciona la entrega antes de aprobar.'); return }
    const total = lista.reduce((t, x) => t + calcular(x).venta, 0)
    if (!confirm(`¿Aprobar ${lista.length} pedido${lista.length === 1 ? '' : 's'} listo${lista.length === 1 ? '' : 's'} por $${fmt(total)} MXN? Se registran como ventas reales.`)) return
    setAprobandoTodos(true)
    for (const x of lista) await aprobar(x)
    setAprobandoTodos(false)
  }
  const editar = p => guardar(p, { pendiente_aprobacion: true })
  const descartar = p => {
    if (!confirm('¿Descartar este registro? No se borra — queda marcado como descartado y desaparece de esta lista.')) return
    guardar(p, { pendiente_aprobacion: true, estado: 'descartado' })
      .then(() => setPedidos(prev => prev.filter(x => x.id !== p.id)))
  }

  if (cargando) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--fondo)', color: 'var(--w50)', padding: 32, fontFamily: "system-ui,-apple-system,'Segoe UI',sans-serif" }}>
        Cargando…
      </div>
    )
  }

  // Las bitácoras salen de los propios pedidos, no de una lista fija: si
  // mañana se da de alta una tercera, su pestaña aparece sola.
  const etiquetaDe = p => p.bitacora_etiqueta || 'Sin bitácora'
  const bitacoras = [...new Set(pedidos.map(etiquetaDe))].sort()
  // Si la bitácora elegida se vacía al aprobar lo último, se vuelve a "Todas"
  // en vez de dejar la pantalla en blanco sin explicación.
  const filtro = bitacoras.includes(bitacora) ? bitacora : 'todas'
  const visibles = filtro === 'todas' ? pedidos : pedidos.filter(p => etiquetaDe(p) === filtro)
  const listas = visibles.filter(p => faltantes(p).length === 0).length

  return (
    <div style={{ minHeight: embebido ? 0 : '100vh', background: embebido ? 'transparent' : 'var(--fondo)', color: 'var(--tinta)' }}>
      {/* Barra superior fija: volver, título y el panel "datos del día".
          Se queda visible al hacer scroll porque se usa en cada tarjeta —
          subirlo una vez arriba y olvidarlo es justo lo que ahorra tiempo. */}
      <div style={{ position: 'sticky', top: 0, zIndex: 10, background: 'var(--fondo)', backdropFilter: 'blur(10px)', borderBottom: '1px solid var(--w08)', padding: '18px 24px 16px' }}>
        <div style={{ maxWidth: 820, margin: '0 auto' }}>
          {!embebido && (
            <Link href="/admin/pedidos" style={{ color: 'var(--w45)', fontSize: 13, textDecoration: 'none', display: 'inline-block', marginBottom: 10 }}>
              ← Volver a Pedidos
            </Link>
          )}
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            <div>
              {!embebido && <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, letterSpacing: '-0.01em' }}>Por aprobar</h1>}
              <p style={{ color: 'var(--w45)', fontSize: 13, margin: embebido ? 0 : '3px 0 0' }}>
                Ventas registradas por WhatsApp. Nada aquí es real todavía.
              </p>
              <button type="button" onClick={() => setAyudaAbierta(v => !v)}
                style={{ background: 'none', border: 'none', color: 'var(--w40)', fontSize: 12, cursor: 'pointer', padding: 0, marginTop: 4 }}>
                {ayudaAbierta ? '▾ Ocultar' : 'ℹ️ ¿Cómo emparejar mejor al cliente?'}
              </button>
              {/* En una ráfaga de reenvío el texto del cliente llega antes que
                  su propia foto, así que el orden no alcanza para emparejar.
                  Responder a la foto sí: WhatsApp manda el id de la foto citada. */}
              {ayudaAbierta && (
              <p style={{ color: 'var(--w35)', fontSize: 12, margin: '4px 0 0' }}>
                Para que siempre empareje bien: en WhatsApp, desliza sobre la foto y
                escribe ahí el cliente. Respondiendo a la foto el enlace es exacto,
                sin importar en qué orden lleguen los mensajes.
              </p>
              )}
            </div>
            {visibles.length > 0 && (
              <div style={{ display: 'flex', gap: 8 }}>
                <span style={{ background: status.info.bg, color: status.info.fg, fontSize: 12.5, fontWeight: 700, padding: '5px 12px', borderRadius: 999 }}>
                  {visibles.length} pendiente{visibles.length === 1 ? '' : 's'}
                </span>
                {listas > 0 && (
                  <span style={{ background: status.success.bg, color: status.success.fg, fontSize: 12.5, fontWeight: 700, padding: '5px 12px', borderRadius: 999 }}>
                    {listas} listo{listas === 1 ? '' : 's'} para aprobar
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Una pestaña por bitácora. Solo aparecen si de verdad hay más de
              una conversación de dónde escoger. */}
          {bitacoras.length > 1 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              {['todas', ...bitacoras].map(op => {
                const n = op === 'todas' ? pedidos.length : pedidos.filter(p => etiquetaDe(p) === op).length
                const activa = filtro === op
                return (
                  <button key={op} onClick={() => setBitacora(op)} style={{
                    background: activa ? clay[500] : 'var(--w06)',
                    color: activa ? '#fff' : 'var(--w55)',
                    border: `1px solid ${activa ? clay[500] : 'var(--w12)'}`,
                    borderRadius: 999, padding: '6px 14px', fontSize: 13, fontWeight: 700,
                    cursor: 'pointer', transition: 'background .15s',
                  }}>
                    {op === 'todas' ? 'Todas' : op} <span style={{ opacity: 0.75, fontWeight: 600 }}>{n}</span>
                  </button>
                )
              })}
            </div>
          )}

          {omitidos > 0 && (
            <div style={{ background: status.danger.bg, color: status.danger.fg, border: `1px solid ${status.danger.fg}33`, borderRadius: 14, padding: '12px 16px', marginBottom: 14, fontSize: 13.5 }}>
              <strong>{omitidos} mensaje{omitidos === 1 ? '' : 's'} de WhatsApp no se pudo procesar.</strong>{' '}
              Se dejaron pasar para no detener la lista, así que esa venta no está aquí y hay que capturarla
              a mano o reenviarla.
            </div>
          )}

          {enEspera > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, background: status.warning.bg, color: status.warning.fg, border: `1px solid ${status.warning.fg}33`, borderRadius: 14, padding: '12px 16px', marginBottom: 14, fontSize: 13.5 }}>
              <span>
                <strong>{enEspera} mensaje{enEspera === 1 ? '' : 's'} todavía en cola.</strong>{' '}
                Las ventas se arman en el orden en que las mandaste, así que las que siguen esperan a la
                que se está procesando. Dale unos segundos y refresca.
              </span>
              <button onClick={cargar} style={{ background: 'transparent', border: `1px solid ${status.warning.fg}55`, color: status.warning.fg, borderRadius: 999, padding: '5px 14px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                Refrescar
              </button>
            </div>
          )}

          {!datosAbiertos && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', background: 'var(--w04)', border: `1px solid ${clay[700]}55`, borderLeft: `3px solid ${clay[500]}`, borderRadius: 12, padding: '8px 14px', fontSize: 12.5, color: 'var(--w60)' }}>
              <span>
                <strong style={{ color: 'var(--tinta)' }}>TC ${config.tipo_cambio || '—'}</strong> · {config.impuesto_pct}% · {config.lugar_compra} · {config.fecha_compra} · Entrega: <strong style={{ color: 'var(--tinta)' }}>{(() => { const e = entregas.find(x => x.id === config.entrega_id); return e ? fmtEntrega(e) : '—' })()}</strong>
              </span>
              <button type="button" onClick={() => setDatosAbiertos(true)}
                style={{ background: 'var(--w08)', border: 'none', color: 'var(--tinta)', borderRadius: 999, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Cambiar</button>
            </div>
          )}
          <div style={{ display: datosAbiertos ? 'block' : 'none', background: 'var(--w04)', border: `1px solid ${clay[700]}55`, borderLeft: `3px solid ${clay[500]}`, borderRadius: 14, padding: '14px 16px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: clay[300], textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
              Datos del día — aplican a todo lo que apruebes en esta pasada
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 12 }}>
              <div>
                <label style={lbl}>Tipo de cambio (USD → MXN)</label>
                <Campo type="number" step="0.01" placeholder="Ej: 17.50" value={config.tipo_cambio}
                  onChange={e => setConfig(c => ({ ...c, tipo_cambio: e.target.value }))} />
              </div>
              <div>
                <label style={lbl}>Impuesto</label>
                <Campo as="select" value={config.impuesto_pct} onChange={e => setConfig(c => ({ ...c, impuesto_pct: e.target.value }))}>
                  <option value="8.6">Arizona 8.6%</option>
                  <option value="7.75">California 7.75%</option>
                </Campo>
              </div>
              <div>
                <label style={lbl}>Tienda</label>
                {agregandoTienda ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Campo autoFocus placeholder="Nombre de la tienda" value={tiendaNueva}
                      onChange={e => setTiendaNueva(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') agregarTienda(); if (e.key === 'Escape') { setAgregandoTienda(false); setTiendaNueva('') } }} />
                    <button onClick={agregarTienda}
                      style={{ background: clay[500], color: 'var(--tinta)', border: 'none', borderRadius: 8, padding: '0 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      Agregar
                    </button>
                    <button onClick={() => { setAgregandoTienda(false); setTiendaNueva('') }}
                      style={{ background: 'var(--w08)', border: 'none', borderRadius: 8, color: 'var(--tinta)', padding: '0 10px', cursor: 'pointer' }}>✕</button>
                  </div>
                ) : (
                  <Campo as="select" value={config.lugar_compra}
                    onChange={e => e.target.value === NUEVA_TIENDA ? setAgregandoTienda(true) : setConfig(c => ({ ...c, lugar_compra: e.target.value }))}>
                    {lugares.map(l => <option key={l} value={l} style={{ background: 'var(--sup)' }}>{l}</option>)}
                    <option value={NUEVA_TIENDA} style={{ background: 'var(--sup)' }}>+ Agregar tienda nueva…</option>
                  </Campo>
                )}
              </div>
              <div>
                <label style={lbl}>Fecha de compra</label>
                <Campo type="date" value={config.fecha_compra}
                  onChange={e => setConfig(c => ({ ...c, fecha_compra: e.target.value }))} />
              </div>
              <div>
                <label style={lbl}>Entrega</label>
                <Campo as="select" value={config.entrega_id} onChange={e => setConfig(c => ({ ...c, entrega_id: e.target.value }))}>
                  <option value="">— Selecciona la fecha de entrega —</option>
                  {entregas.filter(e => e.estado === 'futura').map(e => (
                    <option key={e.id} value={e.id} style={{ background: 'var(--sup)' }}>{fmtEntrega(e)}</option>
                  ))}
                </Campo>
              </div>
            </div>
            <div style={{ textAlign: 'right', marginTop: 10 }}>
              <button type="button" onClick={() => setDatosAbiertos(false)}
                style={{ background: clay[500], color: '#fff', border: 'none', borderRadius: 999, padding: '6px 16px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>✓ Listo, plegar</button>
            </div>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 820, margin: '0 auto', padding: '24px 24px 110px' }}>
        {visibles.length === 0 && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--w40)' }}>
            <div style={{ fontSize: 40, marginBottom: 10 }}>🎉</div>
            <div style={{ fontSize: 15 }}>
              {filtro === 'todas'
                ? 'No hay nada pendiente de aprobar.'
                : `Terminaste con ${filtro}.`}
            </div>
            {filtro !== 'todas' && pedidos.length > 0 && (
              <button onClick={() => setBitacora('todas')} style={{ marginTop: 12, background: 'transparent', border: '1px solid var(--w15)', color: 'var(--w55)', borderRadius: 999, padding: '6px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                Ver las otras ({pedidos.length})
              </button>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gap: 14 }}>
          {visibles.map(p => {
            const { cant, venta, costo_mxn, utilidad } = calcular(p)
            const busq = busquedas[p.id] ?? (clientes.find(c => c.id === p.cliente_id)?.nombre || '')
            const sugerencias = !p.cliente_id && busq.trim()
              ? clientes.filter(c => c.nombre?.toLowerCase().includes(busq.trim().toLowerCase())).slice(0, 6)
              : []
            const altaAbierta = !!altaClienteAbierta[p.id]
            const altaForm = altaClienteForm[p.id] || { nombre: '', telefono: '' }
            const pendientes = faltantes(p)
            const lista = pendientes.length === 0

            const crearClienteInline = async () => {
              if (!altaForm.nombre || !altaForm.telefono) return
              const res = await fetch('/api/clientes/crear', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  nombre: altaForm.nombre, telefono: altaForm.telefono,
                  usuario: altaForm.telefono, password: altaForm.telefono,
                  limite_credito: 0, requiere_anticipo: false,
                })
              }).then(r => r.json())
              if (res.ok) {
                setClientes(prev => [...prev, res.cliente])
                actualizarCampo(p.id, 'cliente_id', res.cliente.id)
                setBusquedas(b => ({ ...b, [p.id]: res.cliente.nombre }))
                setAltaClienteAbierta(a => ({ ...a, [p.id]: false }))
              } else alert('Error al crear cliente: ' + res.mensaje)
            }

            if (lista && compactos.has(p.id) && !abiertas[p.id]) {
              const cli = clientes.find(c => c.id === p.cliente_id)?.nombre || '—'
              return (
                <div key={p.id} style={{ background: 'var(--w04)', border: `1px solid ${status.success.fg}40`, borderRadius: 14, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  {p.imagen_url_firmada
                    ? <img src={p.imagen_url_firmada} alt="" onClick={() => setFotoModal({ url: p.imagen_url_firmada, descripcion: p.descripcion })}
                        style={{ width: 46, height: 46, objectFit: 'cover', borderRadius: 8, cursor: 'zoom-in', flexShrink: 0 }} />
                    : <div style={{ width: 46, height: 46, borderRadius: 8, border: '1px dashed var(--w20)', flexShrink: 0 }} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {p._nombre || p.descripcion}
                      {p._talla ? <span style={{ marginLeft: 8, background: 'var(--w08)', borderRadius: 6, padding: '1px 7px', fontSize: 11.5 }}>Talla {p._talla}</span> : null}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--w50)' }}>
                      {cli} · {cant > 1 ? `${cant} × $${fmt(parseFloat(p.precio_venta) || 0)} = ` : ''}<strong style={{ color: 'var(--tinta)' }}>${fmt(venta)}</strong>
                      {mensajes[p.id] && <span style={{ marginLeft: 8, color: mensajes[p.id].startsWith('Error') ? status.danger.fg : status.success.fg, fontWeight: 600 }}>{mensajes[p.id]}</span>}
                    </div>
                  </div>
                  <button type="button" onClick={() => setAbiertas(a => ({ ...a, [p.id]: true }))}
                    style={{ background: 'var(--w10)', color: 'var(--tinta)', border: 'none', borderRadius: 10, padding: '7px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Abrir</button>
                  <button type="button" disabled={guardandoId === p.id || aprobandoTodos} onClick={() => aprobar(p)}
                    style={{ background: status.success.fg, color: '#052e1f', border: 'none', borderRadius: 10, padding: '7px 14px', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', opacity: guardandoId === p.id ? 0.6 : 1 }}>✅ Aprobar</button>
                </div>
              )
            }

            return (
              <div key={p.id} style={{
                background: 'var(--w04)',
                border: `1px solid ${lista ? status.success.fg + '40' : 'var(--w10)'}`,
                borderRadius: 16, padding: 16, display: 'grid', gridTemplateColumns: '150px 1fr', gap: 16,
                position: 'relative',
              }}>
                <div>
                  {p.imagen_url_firmada ? (
                    <div onClick={() => setFotoModal({ url: p.imagen_url_firmada, descripcion: p.descripcion })}
                      style={{ position: 'relative', cursor: 'zoom-in', borderRadius: 10, overflow: 'hidden' }}>
                      <img src={p.imagen_url_firmada} alt="Producto"
                        style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block', border: '1px solid var(--w10)' }} />
                      <div style={{ position: 'absolute', bottom: 4, right: 4, background: 'rgba(0,0,0,0.55)', borderRadius: 6, padding: '2px 5px', fontSize: 11 }}>🔍</div>
                    </div>
                  ) : (
                    <div style={{ width: '100%', height: 150, borderRadius: 10, border: '1px dashed var(--w20)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: 'var(--w40)', textAlign: 'center', padding: 8 }}>
                      sin foto
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: 'var(--w35)', marginTop: 6 }}>
                    {fmtFechaCorta(p.creado_en)}
                  </div>
                </div>

                <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'flex-end', marginBottom: 10 }}>
                  {lista ? (
                    <span style={{ background: status.success.bg, color: status.success.fg, fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999 }}>
                      ✓ Listo
                    </span>
                  ) : (
                    <span style={{ background: status.warning.bg, color: status.warning.fg, fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999 }} title={`Falta: ${pendientes.join(', ')}`}>
                      Falta {pendientes.join(' · ')}
                    </span>
                  )}
                  {/* De dónde salió el cliente. "Por orden" es una deducción y
                      puede estar mal; "por respuesta" es un enlace exacto que
                      mandó WhatsApp. Con varias personas mandando a la vez,
                      esta es la diferencia entre confiar y revisar todo. */}
                  {/* De qué conversación vino. Solo hace falta cuando se
                      están viendo todas juntas; dentro de una pestaña sería
                      repetir lo mismo en cada tarjeta. */}
                  {filtro === 'todas' && p.bitacora_etiqueta && (
                    <span style={{ background: 'var(--w06)', color: 'var(--w45)', fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999 }}>
                      {p.bitacora_etiqueta}
                    </span>
                  )}
                  {p.emparejado_por === 'respuesta' && (
                    <span title="El cliente se escribió respondiendo a esta foto: el enlace es exacto."
                      style={{ background: status.info.bg, color: status.info.fg, fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999 }}>
                      ✓ por respuesta
                    </span>
                  )}
                  {p.emparejado_por === 'orden' && (
                    <span title="El cliente se dedujo del orden de llegada dentro de su bitácora. Es lo normal; si quieres que sea exacto, responde a la foto en WhatsApp."
                      style={{ background: 'var(--w08)', color: 'var(--w45)', fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999 }}>
                      por orden
                    </span>
                  )}
                </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={lbl}>Descripción</label>
                      <Campo as="textarea" value={p._nombre ?? p.descripcion ?? ''} onChange={e => editarNombreTalla(p.id, { _nombre: e.target.value })}
                        style={{ minHeight: 40, resize: 'vertical', fontWeight: 600 }} />
                    </div>
                    <div>
                      <label style={lbl}>Talla</label>
                      <Campo value={p._talla || ''} placeholder="M · 10 · 7/8" onChange={e => editarNombreTalla(p.id, { _talla: e.target.value })}
                        style={{ fontWeight: 700, textAlign: 'center', ...(lleva_talla(p) && !String(p._talla || '').trim() ? { borderColor: status.warning.fg } : null) }} />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
                        {tallasRapidas(p).map(t => (
                          <button key={t} type="button" onClick={() => editarNombreTalla(p.id, { _talla: p._talla === t ? '' : t })}
                            style={{ fontSize: 11, fontWeight: 700, padding: '3px 7px', borderRadius: 6, cursor: 'pointer', border: '1px solid var(--w12)',
                              background: p._talla === t ? clay[500] : 'var(--w05)', color: p._talla === t ? '#fff' : 'var(--w60)' }}>{t}</button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={lbl}>Cliente</label>
                      {p.cliente_id ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <Campo value={busq} disabled />
                          <button onClick={() => { actualizarCampo(p.id, 'cliente_id', null); setBusquedas(b => ({ ...b, [p.id]: '' })) }}
                            style={{ background: 'var(--w08)', border: 'none', borderRadius: 8, color: 'var(--tinta)', padding: '0 10px', cursor: 'pointer' }}>✕</button>
                        </div>
                      ) : (
                        <>
                          <Campo placeholder="Buscar cliente…" value={busq}
                            onChange={e => setBusquedas(b => ({ ...b, [p.id]: e.target.value }))} />
                          {sugerencias.length > 0 && (
                            <div style={{ marginTop: 4, background: 'var(--sup-2)', border: '1px solid var(--w10)', borderRadius: 8, overflow: 'hidden' }}>
                              {sugerencias.map(c => (
                                <div key={c.id} onClick={() => { actualizarCampo(p.id, 'cliente_id', c.id); setBusquedas(b => ({ ...b, [p.id]: c.nombre })) }}
                                  style={{ padding: '7px 10px', fontSize: 13, cursor: 'pointer' }}
                                  onMouseDown={e => e.preventDefault()}>
                                  {c.nombre} · {c.telefono}
                                </div>
                              ))}
                            </div>
                          )}
                          {!altaAbierta ? (
                            <button onClick={() => setAltaClienteAbierta(a => ({ ...a, [p.id]: true }))}
                              style={{ fontSize: 12, color: clay[300], background: 'none', border: 'none', cursor: 'pointer', marginTop: 4, padding: 0 }}>
                              + cliente nuevo
                            </button>
                          ) : (
                            <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
                              <Campo placeholder="Nombre" value={altaForm.nombre}
                                onChange={e => setAltaClienteForm(f => ({ ...f, [p.id]: { ...altaForm, nombre: e.target.value } }))} />
                              <Campo placeholder="Teléfono (10 dígitos)" value={altaForm.telefono}
                                onChange={e => setAltaClienteForm(f => ({ ...f, [p.id]: { ...altaForm, telefono: e.target.value } }))} />
                              <button onClick={crearClienteInline}
                                style={{ background: clay[500], color: 'var(--tinta)', border: 'none', borderRadius: 8, padding: '6px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                Crear y asignar
                              </button>
                            </div>
                          )}
                        </>
                      )}
                      {p.notas && !p.cliente_id && (
                        <div style={{ fontSize: 11.5, color: status.warning.fg, marginTop: 6 }}>⚠️ {p.notas}</div>
                      )}
                    </div>

                    <div>
                      <label style={lbl}>Piezas</label>
                      <Campo type="number" value={p.cantidad ?? 1} onChange={e => actualizarCampo(p.id, 'cantidad', e.target.value)} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={lbl}>Venta por pieza (MXN)</label>
                      <Campo type="number" value={p.precio_venta ?? ''} onChange={e => actualizarCampo(p.id, 'precio_venta', e.target.value)} />
                    </div>
                    <div>
                      <label style={lbl}>Costo por pieza (USD)</label>
                      <Campo type="number" value={p.precio_usd ?? ''} onChange={e => actualizarCampo(p.id, 'precio_usd', e.target.value)} />
                    </div>
                  </div>

                  {/* El importe que de verdad se va a guardar. Con más de una pieza
                      se enseña la multiplicación completa, para que nadie apruebe
                      un renglón creyendo que $320 era el total cuando eran dos. */}
                  {cant > 1 && venta > 0 && (
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--tinta)', marginBottom: 6 }}>
                      Total de este renglón: ${fmt(venta)} MXN
                      <span style={{ fontWeight: 500, color: 'var(--w45)' }}> ({cant} × ${fmt(parseFloat(p.precio_venta) || 0)})</span>
                    </div>
                  )}
                  <div style={{ fontSize: 12.5, color: 'var(--w55)', marginBottom: 12 }}>
                    Costo total: ${costo_mxn != null ? fmt(costo_mxn) : '—'} MXN
                    {utilidad != null && <> · Utilidad: <span style={{ color: utilidad >= 0 ? status.success.fg : status.danger.fg, fontWeight: 700 }}>${fmt(utilidad)} MXN</span></>}
                    {!config.tipo_cambio && <span style={{ color: status.warning.fg }}> · falta el tipo de cambio del día (arriba)</span>}
                  </div>

                  {mensajes[p.id] && (
                    <div style={{ fontSize: 12.5, color: mensajes[p.id].startsWith('Error') ? status.danger.fg : status.success.fg, marginBottom: 8, fontWeight: 600 }}>
                      {mensajes[p.id]}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button disabled={guardandoId === p.id} onClick={() => aprobar(p)}
                      style={{ background: status.success.fg, color: '#052e1f', border: 'none', borderRadius: 10, padding: '9px 18px', fontSize: 13, fontWeight: 800, cursor: 'pointer', opacity: guardandoId === p.id ? 0.6 : 1 }}>
                      ✅ Aprobar
                    </button>
                    <button disabled={guardandoId === p.id} onClick={() => editar(p)}
                      style={{ background: 'var(--w10)', color: 'var(--tinta)', border: 'none', borderRadius: 10, padding: '9px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: guardandoId === p.id ? 0.6 : 1 }}>
                      Guardar
                    </button>
                    <button disabled={guardandoId === p.id} onClick={() => descartar(p)}
                      style={{ background: status.danger.bg, color: status.danger.fg, border: 'none', borderRadius: 10, padding: '9px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: guardandoId === p.id ? 0.6 : 1, marginLeft: 'auto' }}>
                      Descartar
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Barra fija abajo: aprobar de un jalón todo lo que ya está completo. */}
      {listas > 0 && (
        <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 20, background: 'var(--fondo)', borderTop: '1px solid var(--w10)', padding: '12px 24px', boxShadow: '0 -6px 20px rgba(0,0,0,0.12)' }}>
          <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: 'var(--w60)' }}>
              <strong style={{ color: 'var(--tinta)' }}>{listas} de {visibles.length}</strong> completos
              {visibles.length - listas > 0 && ` · faltan ${visibles.length - listas} por llenar`}
            </span>
            <button type="button" disabled={aprobandoTodos}
              onClick={() => aprobarListos(visibles.filter(x => faltantes(x).length === 0))}
              style={{ background: status.success.fg, color: '#052e1f', border: 'none', borderRadius: 12, padding: '10px 22px', fontSize: 14, fontWeight: 800, cursor: 'pointer', opacity: aprobandoTodos ? 0.6 : 1 }}>
              {aprobandoTodos ? 'Aprobando…' : `✅ Aprobar los ${listas} listo${listas === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}

      {/* Lightbox — mismo patrón que app/admin/empacado/page.js */}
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
