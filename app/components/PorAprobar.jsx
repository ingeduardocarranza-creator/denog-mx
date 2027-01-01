'use client'
// "Por aprobar": borradores de venta que llegaron por WhatsApp (ver
// claude/ventas-whatsapp-preaprobacion-diseno.md en el proyecto "Sitio web
// Denog" para el diseño completo). Nunca se registra una venta real desde
// acá sola — siempre hay una persona que revisa, corrige si hace falta, y
// aprueba o descarta.
import { useState, useEffect, useRef } from 'react'
import { Check, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { separarTalla } from '@/lib/tallas'
import { Foto } from '@/app/components/catalogo/Piezas'
import { FotoGrande } from '@/app/components/pos/ProductoFoto'
import { BuscaCliente, Campo, DatosDelDia, Numero, Pantalla, fecha, fmt, hoyLocal, nombreEntrega, useAvisos } from '@/app/components/pedidos/Piezas'

const fmtFechaCorta = iso => {
  const d = new Date(iso)
  return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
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

export default function PorAprobar({ embebido = false, onCuenta }) {
  const [pedidos, setPedidos] = useState([])
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [guardandoId, setGuardandoId] = useState(null)
  const [mensajes, setMensajes] = useState({}) // { [id]: texto }
  const [fotoModal, setFotoModal] = useState(null) // { url, descripcion }
  const { avisar, preguntar, mensajes: avisos } = useAvisos()
  // Se revisa una por una: cuál está abierta y cuántas van en esta pasada.
  const [abierta, setAbierta] = useState(null)
  const [revisados, setRevisados] = useState(0)
  const tarjeta = useRef(null)
  const cola = useRef(null)
  const [lugares, setLugares] = useState(LUGARES_BASE)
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
  const [config, setConfig] = useState({ tipo_cambio: '', impuesto_pct: '8.6', lugar_compra: 'Ross', entrega_id: '', fecha_compra: hoyLocal() })
  // Navegación: "datos del día" y la ayuda se pueden plegar.
  const [datosAbiertos, setDatosAbiertos] = useState(true)
  const [ayudaAbierta, setAyudaAbierta] = useState(false)
  const [regenerandoId, setRegenerandoId] = useState(null)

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
    if (r.ok) setPedidos(r.pedidos.map(conNombreYTalla).sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en)))
    if (c.ok) setClientes(c.clientes.filter(x => x.rol === 'cliente'))
    if (e.ok) setEntregas(e.entregas || [])
    setCargando(false)
  }

  useEffect(() => { const t = setTimeout(cargar, 0); return () => clearTimeout(t) }, [])
  // El número de la pestaña sale de esta misma lista.
  useEffect(() => { if (!cargando) onCuenta?.(pedidos.length) }, [cargando, pedidos.length, onCuenta])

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

  // Lo ya resuelto sale de la lista y se abre el que seguía.
  const quitar = (p, texto) => {
    const i = visibles.findIndex(x => x.id === p.id)
    const sigue = visibles[i + 1] || visibles[i - 1]
    setAbierta(a => (a === p.id || a == null ? sigue?.id ?? null : a))
    setPedidos(prev => prev.filter(x => x.id !== p.id))
    setRevisados(n => n + 1)
    avisar(texto)
    // En el celular el botón queda hasta abajo: se regresa a la foto.
    const y = tarjeta.current?.getBoundingClientRect().top
    if (y < 0) tarjeta.current.scrollIntoView({ block: 'start' })
  }

  const guardar = async (p, { pendiente_aprobacion, estado }) => {
    // Aprobar es lo único que de verdad registra la venta — ahí sí exigimos
    // tipo de cambio y entrega, igual que "Captura en lote". Editar/Descartar
    // no lo necesitan: pueden pasar antes de decidir esos datos del día.
    if (!pendiente_aprobacion) {
      if (!config.tipo_cambio) { setDatosAbiertos(true); avisar('Falta el tipo de cambio del día.', true); return false }
      if (!config.entrega_id) { setDatosAbiertos(true); avisar('Elige la entrega antes de aprobar.', true); return false }
      // Registrar en una entrega que ya pasó es válido (ventas atrasadas), pero
      // se confirma para no mandarlo ahí por error.
      const ent = entregas.find(x => String(x.id) === String(config.entrega_id))
      if (ent && ent.estado !== 'futura' && !(await preguntar({ titulo: 'Esa entrega ya está entregada', texto: `¿Registrar este pedido en la entrega del ${nombreEntrega(ent)}?`, si: 'Sí, registrar' }))) return false
    }
    setGuardandoId(p.id)
    let listo = false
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
      fecha_compra: config.fecha_compra || hoyLocal(),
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
        listo = true
        setMensajes(m => ({ ...m, [p.id]: '' }))
        if (pendiente_aprobacion && estado !== 'descartado') avisar('Cambios guardados.')
        else quitar(p, estado === 'descartado' ? 'Descartado.' : 'Aprobado, ya es una venta.')
      } else {
        setMensajes(m => ({ ...m, [p.id]: 'Error: ' + res.mensaje }))
      }
    } catch (err) {
      setMensajes(m => ({ ...m, [p.id]: 'Error: ' + err.message }))
    }
    setGuardandoId(null)
    return listo
  }

  // Vuelve a describir la foto con la IA (solo cambia lo que ves en pantalla;
  // no se guarda nada hasta que des Guardar o Aprobar). La talla no se toca.
  const regenerarDescripcion = async p => {
    if (!p.imagen_url_firmada) return
    setRegenerandoId(p.id)
    try {
      const res = await fetch('/api/pedidos/sugerir-nombre', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // El texto que venía con la foto quedó guardado en notas; ahí viene la marca.
        body: JSON.stringify({ imagen_url: p.imagen_url_firmada, texto: (/Texto que venía con la foto: "([\s\S]*?)"(?: · |$)/.exec(p.notas || '') || [])[1] || '' }),
      }).then(r => r.json())
      if (res.ok && res.descripcion) {
        editarNombreTalla(p.id, { _nombre: res.descripcion })
        if (res.categoria) actualizarCampo(p.id, 'categoria', res.categoria)
        setMensajes(m => ({ ...m, [p.id]: 'Descripción regenerada con IA — revisa y da Guardar o Aprobar.' }))
      } else {
        setMensajes(m => ({ ...m, [p.id]: 'Error IA: ' + (res.mensaje || 'sin respuesta') }))
      }
    } catch (err) {
      setMensajes(m => ({ ...m, [p.id]: 'Error IA: ' + err.message }))
    }
    setRegenerandoId(null)
  }
  const aprobar = p => guardar(p, { pendiente_aprobacion: false, estado: 'comprado' })
  const editar = p => guardar(p, { pendiente_aprobacion: true })
  const descartar = async p => {
    if (!(await preguntar({ titulo: '¿Descartar este registro?', texto: 'No se borra. Queda marcado como descartado y sale de esta lista.', si: 'Descartar', peligro: true }))) return
    guardar(p, { pendiente_aprobacion: true, estado: 'descartado' })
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

  const pos = Math.max(0, visibles.findIndex(p => p.id === abierta))
  const p = visibles[pos]
  const idAbierto = p?.id
  const mover = n => setAbierta(visibles[(pos + n + visibles.length) % visibles.length].id)

  // La fila de fotos sigue a la que está abierta, sin mover la página.
  useEffect(() => {
    const c = cola.current
    const b = c?.querySelector('[aria-pressed="true"]')
    if (b) c.scrollTo({ left: b.offsetLeft - c.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' })
  }, [idAbierto])

  const entrega = entregas.find(x => String(x.id) === String(config.entrega_id))
  const marco = contenido => (embebido ? contenido : <Pantalla titulo="Por aprobar" volver>{contenido}</Pantalla>)
  if (cargando) return marco(<section className="pv-vidrio ct-nada"><p className="ct-h2">Buscando ventas de WhatsApp…</p></section>)

  return marco(
    <>
      {omitidos > 0 && (
        <div className="pd-aviso pd-mal" role="alert">
          <span><strong>{omitidos} mensaje{omitidos === 1 ? '' : 's'} de WhatsApp no se pudo procesar.</strong> Se dejaron pasar para no detener la lista, así que esa venta no está aquí: captúrala a mano o reenvíala.</span>
        </div>
      )}
      {enEspera > 0 && (
        <div className="pd-aviso" role="status">
          <span><strong>{enEspera} mensaje{enEspera === 1 ? '' : 's'} todavía en cola.</strong> Las ventas se arman en el orden en que las mandaste. Dale unos segundos y refresca.</span>
          <button type="button" className="pv-claro" onClick={cargar}>Refrescar</button>
        </div>
      )}

      {/* Datos del día: aplican a todo lo que se apruebe en esta pasada. */}
      <section className="pv-vidrio pd-barra">
        {datosAbiertos ? (
          <>
            <div className="pd-fila">
              <h2 style={{ fontSize: 17, fontWeight: 800 }}>Datos del día</h2>
              <span className="pv-suave" style={{ fontSize: 14 }}>Aplican a todo lo que apruebes</span>
              <button type="button" className="pv-claro pd-fin" onClick={() => setDatosAbiertos(false)}><Check size={18} aria-hidden />Listo</button>
            </div>
            {/* Todas las entregas, de la más reciente a la más antigua: las que ya
                pasaron sirven para registrar ventas atrasadas (se confirma al aprobar). */}
            <DatosDelDia config={config} setConfig={setConfig} lugares={lugares}
              entregas={[...entregas].sort((a, b) => String(b.fecha_entrega).localeCompare(String(a.fecha_entrega)))}
              onTienda={n => setLugares(l => (l.includes(n) ? l : [n, ...l]))} />
          </>
        ) : (
          <div className="pd-fila">
            <div className="pd-dia-r">
              <div><small>Tipo de cambio</small>{config.tipo_cambio ? `$${config.tipo_cambio}` : 'Falta'}</div>
              <div><small>Impuesto</small>{config.impuesto_pct}%</div>
              <div><small>Tienda</small>{config.lugar_compra}</div>
              <div><small>Compra</small>{fecha(config.fecha_compra)}</div>
              <div><small>Entrega</small>{entrega ? nombreEntrega(entrega) : 'Falta'}</div>
            </div>
            <button type="button" className="pv-claro pd-fin" onClick={() => setDatosAbiertos(true)}>Cambiar</button>
          </div>
        )}
      </section>

      <div className="pd-fila">
        {/* Una pestaña por bitácora, solo si hay más de una conversación. */}
        {bitacoras.length > 1 && ['todas', ...bitacoras].map(op => (
          <button key={op} type="button" className="ct-cat" aria-pressed={filtro === op} onClick={() => setBitacora(op)}>
            {op === 'todas' ? 'Todas' : op} {op === 'todas' ? pedidos.length : pedidos.filter(x => etiquetaDe(x) === op).length}
          </button>
        ))}
        <button type="button" className="ct-liga pd-fin" aria-expanded={ayudaAbierta} onClick={() => setAyudaAbierta(v => !v)}>¿Cómo emparejar mejor al cliente?</button>
      </div>
      {/* En una ráfaga de reenvío el texto del cliente llega antes que su foto, así
          que el orden no alcanza. Responder a la foto sí: WhatsApp manda su id. */}
      {ayudaAbierta && <p className="pd-nota">En WhatsApp, desliza sobre la foto y escribe ahí el cliente. Respondiendo a la foto el enlace es exacto, sin importar en qué orden lleguen los mensajes.</p>}

      {!p ? (
        <section className="pv-vidrio ct-nada">
          <p className="ct-h2">{filtro === 'todas' ? 'No hay nada pendiente de aprobar' : `Terminaste con ${filtro}`}</p>
          <p style={{ marginTop: 6 }}>Aquí aparecen solas las ventas que mandas por WhatsApp.</p>
        </section>
      ) : (
        <>
          <section key={p.id} ref={tarjeta} className="pv-vidrio pd-una pd-va">
            <div className="pd-gf">
              {p.imagen_url_firmada
                ? <button type="button" aria-label="Ver la foto en grande" onClick={() => setFotoModal({ url: p.imagen_url_firmada, descripcion: p.descripcion || 'Foto' })}><Foto url={p.imagen_url_firmada} /></button>
                : <Foto />}
              <div className="pd-sellos">
                {/* "Por orden" es una deducción y puede estar mal; "exacto" es un
                    enlace que mandó WhatsApp. */}
                {p.emparejado_por === 'respuesta' && <span className="pd-sello pd-azul" title="El cliente se escribió respondiendo a esta foto: el enlace es exacto.">Cliente exacto</span>}
                {p.emparejado_por === 'orden' && <span className="pd-sello pd-b" title="El cliente se dedujo del orden de llegada. Para que sea exacto, responde a la foto en WhatsApp.">Cliente por orden</span>}
                {filtro === 'todas' && p.bitacora_etiqueta && <span className="pd-sello pd-b">{p.bitacora_etiqueta}</span>}
                <span className="pd-sello pd-b">{fmtFechaCorta(p.creado_en)}</span>
              </div>
            </div>

            <div className="pd-form">
              <div className="pd-arr">
                <div>
                  <h2>{pos + 1} de {visibles.length}</h2>
                  <Estado faltan={faltantes(p)} />
                </div>
                {visibles.length > 1 && (
                  <div className="pd-fle">
                    <button type="button" aria-label="Anterior" onClick={() => mover(-1)}><ChevronLeft size={22} aria-hidden /></button>
                    <button type="button" aria-label="Siguiente" onClick={() => mover(1)}><ChevronRight size={22} aria-hidden /></button>
                  </div>
                )}
              </div>

              <div>
                <div className="pd-ent pd-c">
                  <label htmlFor="pd-nombre">Descripción</label>
                  {p.imagen_url_firmada && <button type="button" className="ct-liga" disabled={regenerandoId === p.id} onClick={() => regenerarDescripcion(p)}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Sparkles size={15} aria-hidden />{regenerandoId === p.id ? 'Pensando…' : 'Regenerar con IA'}</span></button>}
                </div>
                <div className="pd-dt">
                  <div className="pd-c"><textarea id="pd-nombre" rows={3} value={p._nombre ?? p.descripcion ?? ''} onChange={e => editarNombreTalla(p.id, { _nombre: e.target.value })} /></div>
                  <div className={`pd-c ${lleva_talla(p) && !String(p._talla || '').trim() ? 'pd-falta' : ''}`}>
                    <input className="pd-talla" aria-label="Talla" placeholder="Talla" value={p._talla || ''} onChange={e => editarNombreTalla(p.id, { _talla: e.target.value })} />
                  </div>
                </div>
                {tallasRapidas(p).length > 0 && (
                  <div className="pd-tallas" style={{ marginTop: 8 }}>
                    {tallasRapidas(p).map(t => <button key={t} type="button" aria-pressed={p._talla === t} onClick={() => editarNombreTalla(p.id, { _talla: p._talla === t ? '' : t })}>{t}</button>)}
                  </div>
                )}
              </div>

              <BuscaCliente clientes={clientes} clienteId={p.cliente_id} falta nota={p.notas}
                onElegir={id => actualizarCampo(p.id, 'cliente_id', id)} onCreado={c => setClientes(l => [...l, { rol: 'cliente', ...c }])} />

              {/* Aquí se captura POR PIEZA; el total de abajo es lo que se guarda. */}
              <div className="pd-d3">
                <Numero et="Venta por pieza, pesos" falta={!p.precio_venta} valor={p.precio_venta} onCambiar={v => actualizarCampo(p.id, 'precio_venta', v)} />
                <Numero et="Costo por pieza, dólares" falta={!p.precio_usd} valor={p.precio_usd} onCambiar={v => actualizarCampo(p.id, 'precio_usd', v)} />
                <Numero et="Piezas" valor={p.cantidad ?? 1} onCambiar={v => actualizarCampo(p.id, 'cantidad', v)} />
              </div>
              <Cuenta c={calcular(p)} unitario={p.precio_venta} sinTc={!config.tipo_cambio} />
              {mensajes[p.id] && <p className={`pd-msg ${mensajes[p.id].startsWith('Error') ? 'pd-mal' : ''}`} role="status">{mensajes[p.id]}</p>}

              <div className="pd-botones">
                <button type="button" className="pv-claro pd-quita" disabled={guardandoId === p.id} onClick={() => descartar(p)}>Descartar</button>
                <button type="button" className="pv-claro" disabled={guardandoId === p.id} onClick={() => editar(p)}>Guardar</button>
                <button type="button" className="pv-btn" disabled={guardandoId === p.id} onClick={() => aprobar(p)}><Check size={20} aria-hidden />{guardandoId === p.id ? 'Guardando…' : 'Aprobar'}</button>
              </div>
            </div>
          </section>

          <section className="pv-vidrio pd-barra">
            <div className="pd-fila" style={{ fontWeight: 700 }}>
              <span>{visibles.length === 1 ? 'Falta 1' : `Faltan ${visibles.length}`}, {listas} {listas === 1 ? 'lista' : 'listas'} para aprobar</span>
              {revisados > 0 && <span className="pv-suave pd-fin">{revisados} {revisados === 1 ? 'revisado' : 'revisados'}</span>}
            </div>
            <div className="pd-avance"><b style={{ width: `${revisados / (revisados + visibles.length) * 100}%` }} /></div>
            <div className="pd-cola" ref={cola}>
              {visibles.map(x => {
                const f = faltantes(x)
                return (
                  <button key={x.id} type="button" aria-pressed={x.id === p.id} aria-label={`${x._nombre || 'Sin descripción'}${f.length ? `, falta ${f.join(', ')}` : ', listo'}`} onClick={() => setAbierta(x.id)}>
                    <Foto url={x.imagen_url_firmada} /><i className={f.length ? 'pd-f' : ''} aria-hidden>{f.length ? '!' : '✓'}</i>
                  </button>
                )
              })}
            </div>
          </section>
        </>
      )}

      {fotoModal && <FotoGrande foto={fotoModal} onCerrar={() => setFotoModal(null)} />}
      {avisos}
    </>
  )
}

function Estado({ faltan }) {
  return faltan.length
    ? <span className="pd-sello pd-ojo">Falta {faltan.join(', ')}</span>
    : <span className="pd-sello pd-ok"><Check size={14} aria-hidden />Listo</span>
}

// Con más de una pieza se enseña la multiplicación, para que nadie apruebe un
// renglón creyendo que $320 era el total cuando eran dos.
function Cuenta({ c, unitario, sinTc }) {
  return (
    <div className={`pd-cuenta ${c.utilidad == null ? 'pd-ojo' : ''}`}>
      {sinTc && <span>Falta el tipo de cambio del día</span>}
      {c.cant > 1 && c.venta > 0 && <span>Total <b>${fmt(c.venta)}</b> ({c.cant} × ${fmt(unitario)})</span>}
      <span>Te cuesta <b>{c.costo_mxn != null ? `$${fmt(c.costo_mxn)}` : 'sin dato'}</b></span>
      {c.utilidad != null && <span className={c.utilidad >= 0 ? 'pd-g' : 'pd-pierde'}>{c.utilidad >= 0 ? 'Ganas' : 'Pierdes'} <b>${fmt(Math.abs(c.utilidad))}</b></span>}
    </div>
  )
}
