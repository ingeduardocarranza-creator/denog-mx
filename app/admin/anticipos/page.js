'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import { destinoIncompleto } from '@/lib/comprobantes/destino'
import {
  fmt, fechaEntrega, ESTADO, MARCA, card, input, tenue,
  Cifra, BarraDinero, BarraEstados, Bandeja, Modal, Renglon, Comprobante,
} from './piezas'
import PestanaApartados from './PestanaApartados'
import { RepartoCtx } from './Reparto'

// ---------------------------------------------------------------------------
// Anticipos — sesión de captura por entrega.
//
// El trabajo real es: se elige una entrega y se recorre en orden alfabético a
// quienes compraron en ella, abonando uno por uno. La pantalla es esa lista,
// no un formulario suelto. Al lado va la bandeja de comprobantes que llegaron
// por WhatsApp, para aplicarlos sin volver a teclear el monto.
//
// Reglas de la sección (es dinero, solo admin la ve):
//  · aplicar un comprobante crea el pago y cierra el comprobante en un paso;
//  · un anticipo no se borra, se cancela con motivo (queda en bitácora);
//  · un abono repetido el mismo día pide confirmación antes de guardarse.
//
// Dos pestañas: Pedidos (encargos, por entrega) y Apartados (artículos de
// tienda, sin fecha de entrega). Sus totales nunca se suman entre sí.
//
// Sobre el color: verde / ámbar / gris son estados, no series. Cada segmento
// del gráfico lleva su etiqueta y su conteo — el color nunca carga el dato solo.
// ---------------------------------------------------------------------------

export default function Anticipos() {
  const [pestana, setPestana] = useState('pedidos')
  const [apartados, setApartados] = useState(null) // null mientras carga
  const [clienteInicial, setClienteInicial] = useState(null)
  const [entregas, setEntregas] = useState([])
  const [entregaId, setEntregaId] = useState('')
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [abierto, setAbierto] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [confirmando, setConfirmando] = useState(null)
  const [cancelando, setCancelando] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [filtroBandeja, setFiltroBandeja] = useState('todos')
  // Con 159 comprobantes sin aplicar, los filtros por estado no alcanzan:
  // cuando buscas UNA transferencia de alguien, buscas por su nombre.
  const [busquedaBandeja, setBusquedaBandeja] = useState('')

  useEffect(() => {
    fetch('/api/entregas').then(r => r.json()).then(d => {
      const lista = (d.entregas || []).slice().sort((a, b) => (b.fecha_entrega || '').localeCompare(a.fecha_entrega || ''))
      setEntregas(lista)
      if (lista[0] && !entregaId) setEntregaId(lista[0].id)
    })
  }, [])

  useEffect(() => { if (entregaId) cargar() }, [entregaId])

  const cargar = async ({ callado = false } = {}) => {
    if (!callado) setCargando(true)
    const r = await fetch(`/api/anticipos/entrega?entrega_id=${entregaId}`).then(r => r.json())
    if (!callado) setCargando(false)
    if (r.ok) { setDatos(r); if (!callado) releerDestinos(r.bandeja) }
    else if (!callado) notificar('error', r.mensaje || 'No se pudo cargar la entrega')
  }

  // Comprobantes viejos que no dicen quién recibió ni en qué banco: se le
  // pide al servidor que los vuelva a leer, en segundo plano, y al terminar
  // se recarga sin parpadeo para que aparezcan las etiquetas. Cada
  // comprobante se lee una sola vez (el servidor lo marca).
  const releyendo = useRef(false)
  const releerDestinos = async (bandeja) => {
    if (releyendo.current) return
    const ids = (bandeja || [])
      .filter(b => b.imagen_url && !b.detalle?.destino_leido?.en && destinoIncompleto(b.detalle))
      .map(b => b.id)
    if (!ids.length) return
    releyendo.current = true
    try {
      let total = 0
      for (let vuelta = 0; vuelta < 8; vuelta++) {
        const res = await fetch('/api/anticipos/releer-destino', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids }),
        }).then(x => x.json()).catch(() => null)
        if (!res?.ok) break
        total += res.leidos || 0
        if (res.leidos) await cargar({ callado: true })
        if (!res.pendientes || !res.leidos) break
      }
    } finally {
      releyendo.current = false
    }
  }

  const notificar = (tipo, texto) => { setAviso({ tipo, texto }); setTimeout(() => setAviso(null), 4000) }

  // Se cargan desde el principio para que la pestaña enseñe cuántos hay.
  const cargarApartados = async () => {
    const r = await fetch('/api/apartados').then(r => r.json()).catch(() => ({ ok: false }))
    if (r.ok) setApartados(r.apartados)
    else notificar('error', r.mensaje || 'No se pudieron cargar los apartados')
  }
  useEffect(() => { cargarApartados() }, [])
  // Desde la sección Apartados se llega con ?pestana=apartados&cliente=ID.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('pestana') !== 'apartados') return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setClienteInicial(q.get('cliente')); setPestana('apartados')
  }, [])

  const guardar = async (cuerpo, { confirmar = false } = {}) => {
    const res = await fetch('/api/anticipos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...cuerpo, confirmar_duplicado: confirmar }),
    }).then(r => r.json())

    if (res.requiere_confirmacion) { setConfirmando({ cuerpo, mensaje: res.mensaje }); return false }
    if (!res.ok) { notificar('error', res.mensaje || 'No se pudo registrar'); return false }
    setConfirmando(null)
    await cargar()
    return true
  }

  // Lo mismo para un artículo apartado: el dinero se liga al artículo, no a una
  // entrega. Si viene de un comprobante, el servidor lo cierra en el mismo paso.
  const guardarApartado = async (cuerpo, { confirmar = false } = {}) => {
    const res = await fetch('/api/apartados', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...cuerpo, accion: 'anticipo', confirmar_duplicado: confirmar }),
    }).then(r => r.json()).catch(() => ({ ok: false, mensaje: 'Sin conexión' }))
    if (res.requiere_confirmacion) { setConfirmando({ cuerpo, mensaje: res.mensaje, enviar: guardarApartado }); return false }
    if (!res.ok) { notificar('error', res.mensaje || 'No se pudo registrar'); return false }
    setConfirmando(null)
    notificar('exito', `${fmt(cuerpo.monto)} abonados al apartado`)
    await Promise.all([cargarApartados(), entregaId ? cargar({ callado: true }) : null])
    return true
  }

  // "Ya estaba cobrado": el dinero de este comprobante ya entro por otra via
  // (mostrador, domicilio, venta de tienda). No se crea un pago nuevo — se le
  // pone el comprobante al que ya existe. Sin esta salida, el unico camino
  // honesto para esos casos era dejarlos en la bandeja para siempre, y el
  // atajo era marcarlos "listo" sin registrar nada, que es como se perdieron
  // $27,785.
  const ligar = async (pendiente_id, pago_id) => {
    const res = await fetch('/api/pendientes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pendiente_id, accion: 'ligar', pago_id }),
    }).then(r => r.json())
    if (!res.ok) { notificar('error', res.mensaje || 'No se pudo ligar'); return false }
    notificar('exito', 'Comprobante ligado al pago que ya existía')
    await cargar()
    return true
  }

  const cancelar = async () => {
    if (!motivo.trim()) return
    const res = await fetch('/api/anticipos', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: cancelando.id, motivo }),
    }).then(r => r.json())
    if (!res.ok) { notificar('error', res.mensaje); return }
    setCancelando(null); setMotivo('')
    notificar(res.aviso ? 'error' : 'exito', res.aviso || 'Anticipo cancelado — quedó registrado en la bitácora')
    cargar(); cargarApartados()
  }

  const descartarComprobante = async (id) => {
    const razon = prompt('¿Por qué no era un comprobante?')
    if (razon === null) return
    await fetch('/api/pendientes', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, accion: 'descartar', motivo: razon }),
    })
    cargar()
  }

  const roster = datos?.roster || []
  const visibles = useMemo(() => roster.filter(r => {
    if (busqueda && !r.nombre.toLowerCase().includes(busqueda.toLowerCase())) return false
    if (filtro === 'liquidados') return r.estado === 'liquidado' || r.estado === 'a_favor'
    if (filtro === 'parcial') return r.estado === 'parcial'
    if (filtro === 'sin_anticipo') return r.estado === 'sin_anticipo'
    if (filtro === 'con_saldo') return r.saldo > 0.5
    return true
  }), [roster, busqueda, filtro])

  const c = datos?.cuadre
  const conteos = useMemo(() => ({
    liquidado: roster.filter(r => r.estado === 'liquidado' || r.estado === 'a_favor').length,
    parcial: roster.filter(r => r.estado === 'parcial').length,
    sin_anticipo: roster.filter(r => r.estado === 'sin_anticipo').length,
  }), [roster])

  const bandeja = datos?.bandeja || []
  const bandejaVisible = useMemo(() => {
    const q = busquedaBandeja.trim().toLowerCase()
    return bandeja.filter(b => {
      if (filtroBandeja === 'huerfanos' && !b.huerfano_resuelto) return false
      if (filtroBandeja === 'entrega' && !b.en_esta_entrega) return false
      if (filtroBandeja === 'vencidos' && !b.vencido) return false
      if (!q) return true
      // Se busca por el cliente que el sistema sugirió, por el nombre con el
      // que aparece en WhatsApp (que a veces es el único dato) y por teléfono.
      const nombre = (b.cliente_sugerido?.nombre || '').toLowerCase()
      const wa = (b.nombre_whatsapp || '').toLowerCase()
      const tel = String(b.telefono_whatsapp || '')
      return nombre.includes(q) || wa.includes(q) || tel.includes(q)
    })
  }, [bandeja, filtroBandeja, busquedaBandeja])

  const entregaActual = entregas.find(e => e.id === entregaId)

  // Todo lo que debe una persona: su pedido de esta entrega y cada apartado.
  const destinosDe = (id) => {
    const fila = roster.find(x => x.cliente_id === id)
    const lista = []
    if (fila?.saldo > 0.5) lista.push({ clave: 'pedido', tipo: 'pedido', entrega_id: entregaId, titulo: `Pedido ${fechaEntrega(entregaActual?.fecha_entrega).toLowerCase()}`, saldo: fila.saldo })
    for (const a of (apartados || []).filter(a => a.cliente_id === id)) {
      const saldo = Math.round((a.total - a.anticipado) * 100) / 100
      if (saldo > 0.5) lista.push({ clave: a.id, tipo: 'apartado', apartado_id: a.id, titulo: a.nombre_producto, saldo, imagen_url: a.imagen_url, categoria: a.categoria })
    }
    return lista
  }
  const enviarReparto = (ruta, texto) => async (cuerpo, { confirmar = false } = {}) => {
    const res = await fetch(`/api/anticipos/${ruta}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cuerpo, confirmar_duplicado: confirmar }),
    }).then(r => r.json()).catch(() => ({ ok: false, mensaje: 'Sin conexión' }))
    if (res.requiere_confirmacion) { setConfirmando({ cuerpo, mensaje: res.mensaje, enviar: enviarReparto(ruta, texto) }); return false }
    if (!res.ok) { notificar('error', res.mensaje || 'No se pudo aplicar'); return false }
    setConfirmando(null)
    notificar('exito', texto)
    await Promise.all([cargarApartados(), cargar({ callado: true })])
    return true
  }

  return (
    <RepartoCtx.Provider value={{ destinosDe, entregaId, tienePedido: id => roster.some(x => x.cliente_id === id),
      onRepartir: enviarReparto('repartir', 'Transferencia repartida y aplicada'),
      onPasar: enviarReparto('pasar-a-apartado', 'El dinero a favor ya quedó en su apartado') }}>
    <div className="anticipos" style={{ minHeight: '100vh', background: 'var(--fondo)', padding: '22px 24px 60px' }}>
      <style>{`
        /* La tipografía la pone el panel entero (globals.css). Aquí sólo
           las cifras, que van con tabular-nums para alinearse en columna. */
        .cifra-valor, .monto, .anticipos input[type=number] { font-variant-numeric: tabular-nums; font-feature-settings: 'tnum' 1; }

        .cifras { display: grid; grid-template-columns: repeat(6, 1fr); }
        .cifras > div { padding: 16px 18px; border-right: 1px solid var(--w05); }
        .cifras > div:nth-child(6n) { border-right: none; }
        .graficos { display: grid; grid-template-columns: 1fr 1fr; gap: 26px; }
        @media (max-width: 1240px) {
          .cifras { grid-template-columns: repeat(3, 1fr); }
          .cifras > div:nth-child(3n) { border-right: none; }
          .cifras > div:nth-child(-n+3) { border-bottom: 1px solid var(--w05); }
          .graficos { grid-template-columns: 1fr; gap: 20px; }
        }

        .columnas { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); gap: 16px; align-items: start; }

        /* Pestañas: son dos dineros distintos, así que se ven como dos lugares
           y no como un filtro más. */
        .pestanas { display: grid; grid-template-columns: repeat(2, minmax(0, 270px)); gap: 6px; width: fit-content; max-width: 100%; padding: 5px; margin-bottom: 16px; background: var(--w05); border: 1px solid var(--w07); border-radius: 16px; }
        /* El recuadro blanco es una sola pieza que se desliza de una a otra. */
        .pestanas { position: relative; isolation: isolate; }
        .pestanas::before { content: ''; position: absolute; z-index: -1; top: 5px; bottom: 5px; left: 5px; width: calc((100% - 16px) / 2); border-radius: 12px; background: var(--sup); border: 1px solid rgba(193,85,58,0.45); box-shadow: 0 2px 8px rgba(42,33,24,0.08); transition: transform .38s cubic-bezier(.3,1.25,.5,1); }
        .pestanas[data-activa="apartados"]::before { transform: translateX(calc(100% + 6px)); }
        .contenido-pestana { animation: entra-pestana .28s ease-out; }
        @keyframes entra-pestana { from { opacity: 0; transform: translateY(8px); } }
        @media (prefers-reduced-motion: reduce) { .pestanas::before { transition: none; } .contenido-pestana { animation: none; } }
        .pestana { display: flex; align-items: center; gap: 11px; padding: 10px 14px; border-radius: 12px; border: 1px solid transparent; background: transparent; color: var(--w60); cursor: pointer; transition: background .15s, color .15s; }
        .pestana:hover { color: var(--tinta); }
        .pestana[aria-selected="true"] { color: var(--marca-t); }
        .pestana:focus-visible { outline: 2px solid var(--marca); outline-offset: 2px; }
        .pestana-titulo { display: block; font-size: 14.5px; font-weight: 800; }
        .pestana-sub { display: block; font-size: 11.5px; color: var(--w60); margin-top: 1px; }
        .pestana-n { margin-left: auto; min-width: 26px; padding: 3px 8px; border-radius: 20px; font-size: 11.5px; font-weight: 800; background: var(--w07); font-variant-numeric: tabular-nums; }
        .pestana[aria-selected="true"] .pestana-n { background: rgba(193,85,58,0.16); }
        @media (max-width: 760px) {
          div.anticipos { padding: 14px 12px 90px !important; }
          .columnas { grid-template-columns: minmax(0, 1fr); }
          .pestanas { width: 100%; grid-template-columns: 1fr 1fr; }
          .pestana { padding: 10px; gap: 8px; }
          .pestana-sub { display: none; }
          .cifras { grid-template-columns: repeat(2, 1fr) !important; }
          .cifras > div { border-right: none !important; border-bottom: 1px solid var(--w05); }
          .cifras > div:nth-child(odd) { border-right: 1px solid var(--w05) !important; }
          .cifras > div:nth-last-child(-n+2) { border-bottom: none !important; }
          .abrir-abono { flex-basis: 100%; }
          .buscador { flex-wrap: wrap; }
          .buscador > div { flex-basis: 100% !important; }
        }

        /* Botones: cada acción con su propio color, para que nunca se confunda
           abonar una parte con liquidar todo, ni aplicar con descartar. */
        .btn {
          border-radius: 9px; padding: 9px 16px; font-size: 12px; font-weight: 700;
          letter-spacing: 0.2px; cursor: pointer; border: 1px solid transparent;
          white-space: nowrap; transition: filter .15s, background .15s, border-color .15s;
        }
        .btn:hover:not(:disabled) { filter: brightness(1.14); }
        .btn:active:not(:disabled) { transform: translateY(1px); }
        .btn:disabled { opacity: .45; cursor: not-allowed; filter: none; }

        .btn-abono    { background: #c1553a; color: #fff; }
        .btn-liquidar { background: #0f9e72; color: #fff; }
        .btn-aplicar  { background: #c1553a; color: #fff; }
        .btn-neutro   { background: transparent; border-color: var(--w13); color: var(--w50); }
        .btn-neutro:hover { background: var(--w05); color: var(--w75); }
        .btn-cancelar {
          background: transparent; border-color: rgba(var(--rojo-rgb),0.28); color: #f87171;
          padding: 4px 11px; font-size: 10.5px; border-radius: 7px;
        }
        .btn-cancelar:hover { background: rgba(var(--rojo-rgb),0.12); border-color: rgba(var(--rojo-rgb),0.5); }

        /* Foco visible: es una pantalla que se opera a teclado. */
        .anticipos input:focus, .anticipos select:focus {
          border-color: rgba(193,85,58,0.65) !important;
          box-shadow: 0 0 0 3px rgba(193,85,58,0.13);
        }
        .anticipos input[type=number]::-webkit-outer-spin-button,
        .anticipos input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .anticipos input[type=number] { -moz-appearance: textfield; }

        .fila:hover { border-color: var(--w14) !important; }
      `}</style>
      <div style={{ maxWidth: 1440, margin: '0 auto' }}>

        {/* ── Encabezado ─────────────────────────────────────────────── */}
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 20, marginBottom: 16 }}>
          <div>
            <div style={{ color: 'var(--tinta)', fontSize: 25, fontWeight: 800, letterSpacing: -0.6 }}>Anticipos</div>
            <div style={{ color: tenue, fontSize: 13, marginTop: 3 }}>
              {pestana === 'pedidos' ? 'Elige la entrega y ve abonando en orden alfabético' : 'Artículos de tienda que el cliente va pagando. No dependen de una entrega'}
            </div>
          </div>
          {pestana === 'pedidos' && entregaActual && (
            <div style={{ color: tenue, fontSize: 12 }}>
              Entrega <span style={{ color: 'var(--marca-t)', fontWeight: 700 }}>{fechaEntrega(entregaActual.fecha_entrega)}</span>
            </div>
          )}
        </div>

        {/* ── Pestañas ───────────────────────────────────────────────── */}
        <div className="pestanas" data-activa={pestana} role="tablist" aria-label="Tipo de anticipo">
          {[
            ['pedidos', '📦', 'Pedidos', 'Encargos, por entrega', c?.clientes],
            ['apartados', '🛍️', 'Apartados', 'Artículos de la tienda', apartados ? new Set(apartados.map(a => a.cliente_id)).size : null],
          ].map(([v, icono, titulo, sub, n]) => (
            <button key={v} role="tab" aria-selected={pestana === v} className="pestana" onClick={() => setPestana(v)}>
              <span aria-hidden="true" style={{ fontSize: 20 }}>{icono}</span>
              <span style={{ textAlign: 'left', minWidth: 0 }}>
                <span className="pestana-titulo">{titulo}</span>
                <span className="pestana-sub">{sub}</span>
              </span>
              {n != null && <span className="pestana-n" title={`${n} clientes`}>{n}</span>}
            </button>
          ))}
        </div>

        {aviso && (
          <div style={{ ...card, borderColor: aviso.tipo === 'error' ? 'rgba(var(--rojo-rgb),0.3)' : 'rgba(16,185,129,0.3)', background: aviso.tipo === 'error' ? 'rgba(var(--rojo-rgb),0.08)' : 'rgba(16,185,129,0.08)', padding: '11px 15px', color: aviso.tipo === 'error' ? 'var(--rojo-t)' : '#10b981', fontSize: 13, marginBottom: 14 }}>
            {aviso.texto}
          </div>
        )}

        {pestana === 'apartados' && (
          <PestanaApartados clienteInicial={clienteInicial} apartados={apartados} bandeja={bandeja}
            onGuardar={guardarApartado}
            onCancelar={p => { setCancelando(p); setMotivo('') }}
            onDescartar={descartarComprobante} />
        )}

        {pestana === 'pedidos' && <div className="contenido-pestana">
        {/* ── Selector de entrega ────────────────────────────────────── */}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 16 }}>
          {entregas.map(e => {
            const activa = entregaId === e.id
            return (
              <button key={e.id} onClick={() => { setEntregaId(e.id); setAbierto(null); setFiltro('todos'); setBusqueda('') }}
                style={{
                  padding: '9px 15px', borderRadius: 11, cursor: 'pointer', fontSize: 12,
                  fontWeight: activa ? 700 : 500, letterSpacing: 0.2, transition: 'all .15s',
                  border: `1px solid ${activa ? 'rgba(193,85,58,0.65)' : 'var(--w09)'}`,
                  background: activa ? 'rgba(193,85,58,0.22)' : 'var(--w025)',
                  color: activa ? 'var(--marca-t)' : 'var(--w50)',
                  boxShadow: activa ? '0 0 0 3px rgba(193,85,58,0.10)' : 'none',
                }}>
                {fechaEntrega(e.fecha_entrega)}
              </button>
            )
          })}
        </div>

        {/* ── Panel de cuadre ────────────────────────────────────────── */}
        {c && (
          <div style={{ ...card, padding: 0, marginBottom: 16, overflow: 'hidden' }}>

            <div className="cifras">
              <Cifra etiqueta="Clientes" valor={c.clientes} />
              <Cifra etiqueta="Vendido" valor={fmt(c.vendido)} />
              <Cifra etiqueta="Cobrado" valor={fmt(c.cobrado)} tono={ESTADO.liquidado.tono} />
              <Cifra etiqueta="Por cobrar" valor={fmt(c.saldo)} tono={c.saldo > 0 ? ESTADO.parcial.tono : ESTADO.liquidado.tono} />
              <Cifra etiqueta="Liquidados" valor={`${c.liquidados} / ${c.clientes}`} />
              <Cifra etiqueta="Sin aplicar" valor={c.comprobantes_sin_aplicar}
                tono={c.comprobantes_sin_aplicar > 0 ? MARCA : ESTADO.liquidado.tono} />
            </div>

            <div className="graficos" style={{ padding: '20px 22px 22px', borderTop: '1px solid var(--w06)' }}>
              <BarraDinero cobrado={c.cobrado} porCobrar={c.saldo} />
              <BarraEstados conteos={conteos} total={c.clientes} filtro={filtro} onFiltrar={setFiltro} />
            </div>

            {c.huerfanos > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, background: 'rgba(var(--rojo-rgb),0.07)', borderTop: '1px solid rgba(var(--rojo-rgb),0.2)', padding: '12px 22px', color: 'var(--rojo-t)', fontSize: 12.5, lineHeight: 1.5 }}>
                <span style={{ fontSize: 16 }}>⚠️</span>
                <span>
                  {c.huerfanos === 1
                    ? 'Un comprobante quedó marcado como atendido pero nunca generó pago. Está en la bandeja, marcado en rojo — aplícalo para recuperar ese dinero.'
                    : `${c.huerfanos} comprobantes quedaron marcados como atendidos pero nunca generaron pago. Están en la bandeja, marcados en rojo — aplícalos para recuperar ese dinero.`}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="columnas">

          {/* ── Lista alfabética ─────────────────────────────────────── */}
          <div>
            <div className="buscador" style={{ display: 'flex', gap: 7, marginBottom: 12, alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--w25)', fontSize: 13 }}>⌕</span>
                <input placeholder="Buscar por nombre…" value={busqueda} onChange={e => setBusqueda(e.target.value)}
                  style={{ ...input, width: '100%', paddingLeft: 30 }} />
              </div>
              {[['todos','Todos'],['con_saldo','Con saldo'],['liquidados','Liquidados']].map(([v, t]) => (
                <button key={v} onClick={() => setFiltro(v)}
                  style={{ padding: '9px 13px', borderRadius: 9, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap',
                    border: `1px solid ${filtro === v ? 'rgba(193,85,58,0.5)' : 'var(--w09)'}`,
                    background: filtro === v ? 'rgba(193,85,58,0.16)' : 'var(--w025)',
                    color: filtro === v ? 'var(--marca-t)' : 'var(--w45)' }}>{t}</button>
              ))}
            </div>

            {['parcial','sin_anticipo'].includes(filtro) && (
              <div style={{ marginBottom: 10, fontSize: 12, color: tenue }}>
                Filtrando por <b style={{ color: ESTADO[filtro].tono }}>{ESTADO[filtro].et}</b>{' · '}
                <span onClick={() => setFiltro('todos')} style={{ cursor: 'pointer', textDecoration: 'underline' }}>quitar</span>
              </div>
            )}

            {cargando && <div style={{ ...card, padding: 34, textAlign: 'center', color: 'var(--w30)', fontSize: 13 }}>Cargando…</div>}

            {!cargando && visibles.length === 0 && (
              <div style={{ ...card, padding: 44, textAlign: 'center', color: 'var(--w28)', fontSize: 13 }}>
                {roster.length === 0 ? 'Nadie compró en esta entrega todavía' : 'Nadie coincide con este filtro'}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {visibles.map(r => (
                <Renglon key={r.cliente_id} r={r} entregaId={entregaId}
                  abierto={abierto === r.cliente_id}
                  onAbrir={() => setAbierto(abierto === r.cliente_id ? null : r.cliente_id)}
                  onGuardar={guardar}
                  onCancelar={p => { setCancelando(p); setMotivo('') }}
                  onDescartar={descartarComprobante}
                  roster={roster}
                  onLigar={ligar}
                  comprobantes={bandeja.filter(b => b.cliente_sugerido?.id === r.cliente_id)} />
              ))}
            </div>
          </div>

          {/* ── Bandeja de comprobantes ──────────────────────────────── */}
          <Bandeja total={bandeja.length} visibles={bandejaVisible}
            filtro={filtroBandeja} onFiltrar={setFiltroBandeja}
            busqueda={busquedaBandeja} onBuscar={setBusquedaBandeja}
            filtros={[
              ['todos', 'Todos', bandeja.length, 'var(--w50)'],
              ['huerfanos', 'Sin pago', c?.huerfanos || 0, 'var(--rojo-t)'],
              ['vencidos', '+2 días', c?.comprobantes_vencidos || 0, 'var(--rojo-t)'],
              ['entrega', 'De esta entrega', c?.comprobantes_de_esta_entrega || 0, ESTADO.liquidado.tono],
            ]}
            pintar={b => (
              <Comprobante key={b.id} b={b} entregaId={entregaId} roster={roster}
                onGuardar={guardar} onLigar={ligar} onDescartar={() => descartarComprobante(b.id)} />
            )} />
        </div>
        </div>}
      </div>

      {confirmando && (
        <Modal titulo="⚠️ Posible duplicado" onCerrar={() => setConfirmando(null)}>
          <div style={{ color: 'var(--w70)', fontSize: 13, lineHeight: 1.55, marginBottom: 16 }}>{confirmando.mensaje}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setConfirmando(null)} style={{ flex: 1, ...input, cursor: 'pointer', textAlign: 'center', color: 'var(--w60)' }}>No, cancelar</button>
            <button onClick={() => (confirmando.enviar || guardar)(confirmando.cuerpo, { confirmar: true })}
              style={{ flex: 1, background: MARCA, border: 'none', borderRadius: 9, padding: '10px', color: 'var(--tinta)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              Sí, son dos abonos
            </button>
          </div>
        </Modal>
      )}

      {cancelando && (
        <Modal titulo="Cancelar anticipo" onCerrar={() => setCancelando(null)}>
          <div style={{ color: 'var(--w60)', fontSize: 13, marginBottom: 13, lineHeight: 1.5 }}>
            {fmt(cancelando.monto)} · {cancelando.metodo}. No se borra: queda en la bitácora con tu motivo.
          </div>
          <input autoFocus placeholder="Motivo (ej. capturado dos veces)" value={motivo}
            onChange={e => setMotivo(e.target.value)} style={{ ...input, width: '100%', marginBottom: 12 }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setCancelando(null)} style={{ flex: 1, ...input, cursor: 'pointer', textAlign: 'center', color: 'var(--w60)' }}>Volver</button>
            <button onClick={cancelar} disabled={!motivo.trim()}
              style={{ flex: 1, background: motivo.trim() ? 'var(--rojo)' : 'var(--w06)', border: 'none', borderRadius: 9, padding: '10px', color: 'var(--tinta)', fontSize: 13, fontWeight: 700, cursor: motivo.trim() ? 'pointer' : 'not-allowed' }}>
              Cancelar anticipo
            </button>
          </div>
        </Modal>
      )}
    </div>
    </RepartoCtx.Provider>
  )
}
