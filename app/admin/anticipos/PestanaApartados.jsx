'use client'
import { useState, useMemo, useEffect, useRef } from 'react'
import { Clock, ShoppingBag } from 'lucide-react'
import HistorialApartados from './HistorialApartados'
import ProductoFoto from '@/app/components/pos/ProductoFoto'
import { diasApartado, venceAviso, DIAS_PARA_LIBERAR } from '@/lib/pos/apartadosUtils'
import {
  fmt, fechaCorta, hoyISO, iniciales, ESTADO, MARCA, card, input, tenue,
  Cifra, BarraDinero, BarraEstados, Bandeja, Comprobante,
} from './piezas'

// Anticipos de artículos apartados en tienda. Misma forma de trabajar que
// Pedidos (lista alfabética a la izquierda, comprobantes a la derecha), pero
// sin entrega: el dinero se liga a cada artículo. Apartar, quitar y liberar
// siguen en su sección, /admin/apartados.
export default function PestanaApartados({ clienteInicial, onError, apartados, bandeja, onGuardar, onCancelar, onDescartar }) {
  const [historial, setHistorial] = useState(null)
  const [verHistorial, setVerHistorial] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [abierto, setAbierto] = useState(clienteInicial || null)
  const [filtroBandeja, setFiltroBandeja] = useState('todos')
  const [busquedaBandeja, setBusquedaBandeja] = useState('')

  const roster = useMemo(() => {
    const m = {}
    for (const a of apartados || []) {
      const c = (m[a.cliente_id] ||= { cliente_id: a.cliente_id, nombre: a.cliente_nombre || 'Sin nombre', items: [], total: 0, pagado: 0 })
      c.items.push({ ...a, saldo: Math.max(0, Math.round((a.total - a.anticipado) * 100) / 100) })
      c.total += a.total
      c.pagado += a.anticipado
    }
    return Object.values(m).map(c => {
      const saldo = Math.round((c.total - c.pagado) * 100) / 100
      return { ...c, saldo, vencidos: c.items.filter(a => venceAviso(a)).length,
        estado: c.pagado <= 0 ? 'sin_anticipo' : saldo > 0.5 ? 'parcial' : 'liquidado' }
    }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [apartados])

  const total = roster.reduce((s, r) => s + r.total, 0)
  const anticipado = roster.reduce((s, r) => s + r.pagado, 0)
  const vencidos = roster.reduce((s, r) => s + r.vencidos, 0)
  const conteos = {
    liquidado: roster.filter(r => r.estado === 'liquidado').length,
    parcial: roster.filter(r => r.estado === 'parcial').length,
    sin_anticipo: roster.filter(r => r.estado === 'sin_anticipo').length,
  }

  const visibles = roster.filter(r => {
    const q = busqueda.trim().toLowerCase()
    if (q && !r.nombre.toLowerCase().includes(q) && !r.items.some(a => (a.nombre_producto || '').toLowerCase().includes(q))) return false
    if (filtro === 'con_saldo') return r.saldo > 0.5
    if (filtro === 'vencidos') return r.vencidos > 0
    if (filtro === 'todos') return true
    return r.estado === filtro
  })

  const ids = useMemo(() => new Set(roster.map(r => r.cliente_id)), [roster])
  const conApartado = bandeja.filter(b => ids.has(b.cliente_sugerido?.id))
  const bandejaVisible = bandeja.filter(b => {
    if (filtroBandeja === 'apartados' && !ids.has(b.cliente_sugerido?.id)) return false
    if (filtroBandeja === 'vencidos' && !b.vencido) return false
    const q = busquedaBandeja.trim().toLowerCase()
    return !q || [b.cliente_sugerido?.nombre, b.nombre_whatsapp, b.telefono_whatsapp].some(t => String(t || '').toLowerCase().includes(q))
  }).sort((a, b) => ids.has(b.cliente_sugerido?.id) - ids.has(a.cliente_sugerido?.id))

  // Se pide cada vez que se abre: así trae lo que se acaba de entregar.
  const abrirHistorial = async () => {
    setVerHistorial(true)
    const r = await fetch('/api/apartados?historial=1').then(r => r.json()).catch(() => ({ ok: false }))
    if (r.ok) setHistorial(r.apartados)
    else { setVerHistorial(false); onError(r.mensaje || 'No se pudo cargar el historial') }
  }

  if (!apartados) return <div style={{ ...card, padding: 34, textAlign: 'center', color: 'var(--w60)', fontSize: 13 }}>Cargando…</div>

  return (
    <div className="contenido-pestana">
      <div className="vista-apartados" role="group" aria-label="Qué ver">
        <button type="button" aria-pressed={!verHistorial} onClick={() => setVerHistorial(false)}><ShoppingBag size={17} aria-hidden /> Vigentes</button>
        <button type="button" aria-pressed={verHistorial} onClick={abrirHistorial}><Clock size={17} aria-hidden /> Historial</button>
      </div>
      {verHistorial ? <HistorialApartados lista={historial} /> : <>
      <div style={{ ...card, marginBottom: 16, overflow: 'hidden' }}>
        <div className="cifras">
          <Cifra etiqueta="Clientes" valor={roster.length} />
          <Cifra etiqueta="Apartado" valor={fmt(total)} />
          <Cifra etiqueta="Anticipado" valor={fmt(anticipado)} tono={ESTADO.liquidado.tono} />
          <Cifra etiqueta="Por cobrar" valor={fmt(total - anticipado)} tono={ESTADO.parcial.tono} />
          <Cifra etiqueta={`Con ${DIAS_PARA_LIBERAR} días o más`} valor={vencidos} tono={vencidos ? ESTADO.parcial.tono : undefined} />
          <Cifra etiqueta="Sin aplicar" valor={bandeja.length} tono={bandeja.length ? MARCA : ESTADO.liquidado.tono} />
        </div>
        <div className="graficos" style={{ padding: '20px 22px 22px', borderTop: '1px solid var(--w06)' }}>
          <BarraDinero titulo="Dinero de los apartados" etCobrado="Anticipado" cobrado={anticipado} porCobrar={total - anticipado} />
          <BarraEstados conteos={conteos} total={roster.length} filtro={filtro} onFiltrar={setFiltro} />
        </div>
      </div>

      <div className="columnas">
        <div>
          <div className="buscador" style={{ display: 'flex', gap: 7, marginBottom: 12, alignItems: 'center' }}>
            <div style={{ flex: 1 }}>
              <input placeholder="Buscar por nombre o artículo…" value={busqueda} onChange={e => setBusqueda(e.target.value)} style={{ ...input, width: '100%' }} />
            </div>
            {[['todos', 'Todos'], ['con_saldo', 'Con saldo'], ['vencidos', `+${DIAS_PARA_LIBERAR} días`]].map(([v, t]) => (
              <button key={v} onClick={() => setFiltro(v)}
                style={{ padding: '9px 13px', borderRadius: 9, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap',
                  border: `1px solid ${filtro === v ? 'rgba(193,85,58,0.5)' : 'var(--w09)'}`,
                  background: filtro === v ? 'rgba(193,85,58,0.16)' : 'var(--w025)',
                  color: filtro === v ? 'var(--marca-t)' : 'var(--w60)' }}>{t}</button>
            ))}
          </div>

          {visibles.length === 0 && (
            <div style={{ ...card, padding: 44, textAlign: 'center', color: 'var(--w60)', fontSize: 13 }}>
              {roster.length === 0 ? 'Nadie tiene artículos apartados' : 'Nadie coincide con este filtro'}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {visibles.map(r => (
              <Cliente key={r.cliente_id} r={r} roster={roster} abierto={abierto === r.cliente_id} enfocar={clienteInicial === r.cliente_id}
                onAbrir={() => setAbierto(abierto === r.cliente_id ? null : r.cliente_id)}
                comprobantes={conApartado.filter(b => b.cliente_sugerido.id === r.cliente_id)}
                onGuardar={onGuardar} onCancelar={onCancelar} onDescartar={onDescartar} />
            ))}
          </div>
        </div>

        <Bandeja total={bandeja.length} visibles={bandejaVisible}
          filtro={filtroBandeja} onFiltrar={setFiltroBandeja}
          busqueda={busquedaBandeja} onBuscar={setBusquedaBandeja}
          filtros={[
            ['todos', 'Todos', bandeja.length, 'var(--w50)'],
            ['vencidos', '+2 días', bandeja.filter(b => b.vencido).length, 'var(--rojo-t)'],
            ['apartados', 'Con apartado', conApartado.length, ESTADO.liquidado.tono],
          ]}
          pintar={b => (
            <Comprobante key={b.id} b={b} roster={roster} apartados
              onGuardar={onGuardar} onDescartar={() => onDescartar(b.id)} />
          )} />
      </div>
      </>}
    </div>
  )
}

function Cliente({ r, roster, abierto, enfocar, onAbrir, comprobantes, onGuardar, onCancelar, onDescartar }) {
  const est = ESTADO[r.estado]
  const caja = useRef(null)
  // Si se llegó desde Apartados por este cliente, se trae a la vista.
  useEffect(() => { if (enfocar) caja.current?.scrollIntoView({ block: 'center' }) }, [enfocar])
  const pct = r.total > 0 ? Math.min(100, (r.pagado / r.total) * 100) : 0
  return (
    <div ref={caja} className="fila" style={{ ...card, borderColor: abierto ? 'rgba(193,85,58,0.45)' : 'var(--w06)', overflow: 'hidden' }}>
      <div onClick={onAbrir} style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '13px 15px', cursor: 'pointer' }}>
        <div style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, background: est.suave, border: `1px solid ${est.borde}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: est.tinta, fontSize: 11.5, fontWeight: 800 }}>{iniciales(r.nombre)}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: 'var(--tinta)', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span>{r.nombre}</span>
            {comprobantes.length > 0 && (
              <span style={{ background: 'rgba(193,85,58,0.22)', color: 'var(--marca-t)', fontSize: 10, padding: '2px 6px', borderRadius: 5, fontWeight: 800 }}>
                {comprobantes.length} comprobante{comprobantes.length !== 1 ? 's' : ''}
              </span>
            )}
            {r.vencidos > 0 && (
              <span style={{ background: 'var(--ambar-suave)', color: 'var(--ambar)', fontSize: 10, padding: '2px 6px', borderRadius: 5, fontWeight: 800 }}>+{DIAS_PARA_LIBERAR} días</span>
            )}
          </div>
          <div style={{ color: 'var(--w60)', fontSize: 11, marginTop: 3 }}>
            {r.items.length} artículo{r.items.length !== 1 ? 's' : ''} · {fmt(r.total)} · abonado {fmt(r.pagado)}
          </div>
          <div style={{ height: 3, background: 'var(--w06)', borderRadius: 2, marginTop: 7, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: est.tono, borderRadius: 2, transition: 'width .3s' }} />
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div className="monto" style={{ color: est.tinta, fontSize: 16.5, fontWeight: 800 }}>{fmt(r.saldo)}</div>
          <div style={{ color: est.tinta, fontSize: 9, textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: 700, marginTop: 1 }}>{est.et}</div>
        </div>
      </div>

      {abierto && (
        <div style={{ borderTop: '1px solid var(--w06)', background: 'var(--hueco)', padding: '4px 15px 15px' }}>
          {r.items.map((a, i) => <Articulo key={a.id} a={a} primero={i === 0} onGuardar={onGuardar} onCancelar={onCancelar} />)}
          {comprobantes.length > 0 && (
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ color: 'var(--w60)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700 }}>
                {comprobantes.length === 1 ? 'Transferencia que mandó' : `${comprobantes.length} transferencias que mandó`}
              </div>
              {comprobantes.map(b => (
                <Comprobante key={b.id} b={b} roster={roster} apartados dentroDeCliente
                  onGuardar={onGuardar} onDescartar={() => onDescartar(b.id)} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Articulo({ a, primero, onGuardar, onCancelar }) {
  const [abonando, setAbonando] = useState(false)
  const [monto, setMonto] = useState('')
  const [metodo, setMetodo] = useState('Transferencia')
  const [fecha, setFecha] = useState(hoyISO())
  const [guardando, setGuardando] = useState(false)
  const dias = diasApartado(a)

  const registrar = async (importe) => {
    const valor = Number(importe ?? monto)
    if (!(valor > 0) || guardando) return
    setGuardando(true)
    const ok = await onGuardar({
      apartado_id: a.id, monto: valor, metodo,
      creado_en: `${fecha}T${new Date().toLocaleTimeString('es-MX', { hour12: false })}`,
    })
    setGuardando(false)
    if (ok) { setMonto(''); setAbonando(false) }
  }

  return (
    <div style={{ padding: '13px 0', borderTop: primero ? 'none' : '1px solid var(--w06)' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <ProductoFoto imagenUrl={a.imagen_url} categoria={a.categoria} size={56} />
        <div style={{ flex: '1 1 150px', minWidth: 0 }}>
          <div style={{ color: 'var(--tinta)', fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>{a.nombre_producto} <span style={{ color: 'var(--w60)', fontWeight: 500 }}>×{a.cantidad}</span></div>
          <div style={{ color: venceAviso(a) ? 'var(--ambar)' : 'var(--w60)', fontSize: 11.5, marginTop: 3, fontWeight: venceAviso(a) ? 700 : 400 }}>
            Apartado el {fechaCorta(a.creado_en)} · {dias} día{dias !== 1 ? 's' : ''}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="monto" style={{ fontSize: 15, fontWeight: 800, color: a.saldo > 0.5 ? 'var(--tinta)' : 'var(--verde)' }}>{a.saldo > 0.5 ? `Debe ${fmt(a.saldo)}` : 'Pagado ✓'}</div>
          <div className="monto" style={{ color: 'var(--w60)', fontSize: 11.5, marginTop: 2 }}>{fmt(a.anticipado)} de {fmt(a.total)}</div>
        </div>
        {a.saldo > 0.5 && !abonando && <button className="btn btn-abono abrir-abono" onClick={() => setAbonando(true)}>Abonar</button>}
      </div>

      {abonando && (
        <div style={{ marginTop: 11, padding: 12, background: 'var(--sup)', border: '1px solid var(--w07)', borderRadius: 12 }}>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', width: 132 }}>
              <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: tenue, fontSize: 14, fontWeight: 700 }}>$</span>
              <input autoFocus type="number" placeholder="0.00" aria-label="Monto del abono" value={monto} onChange={e => setMonto(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && registrar()}
                style={{ ...input, width: '100%', paddingLeft: 24, fontSize: 15, fontWeight: 700 }} />
            </div>
            <input type="date" aria-label="Fecha del abono" value={fecha} onChange={e => setFecha(e.target.value)} style={{ ...input, width: 145 }} />
            <div style={{ display: 'flex', gap: 3, background: 'var(--w03)', padding: 3, borderRadius: 10 }}>
              {['Efectivo', 'Transferencia', 'Terminal'].map(m => (
                <button key={m} onClick={() => setMetodo(m)}
                  style={{ padding: '6px 11px', borderRadius: 7, fontSize: 11, cursor: 'pointer', border: 'none',
                    background: metodo === m ? 'rgba(193,85,58,0.28)' : 'transparent',
                    color: metodo === m ? 'var(--marca-t)' : 'var(--w60)', fontWeight: metodo === m ? 700 : 500 }}>{m}</button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 7, marginTop: 9, flexWrap: 'wrap' }}>
            <button className="btn btn-abono" disabled={guardando || !(Number(monto) > 0)} onClick={() => registrar()}>
              {guardando ? '…' : Number(monto) > 0 ? `Abonar ${fmt(monto)}` : 'Abonar'}
            </button>
            <button className="btn btn-liquidar" disabled={guardando} onClick={() => registrar(a.saldo)}>Liquidar · {fmt(a.saldo)}</button>
            <button className="btn btn-neutro" onClick={() => { setAbonando(false); setMonto('') }}>Cerrar</button>
          </div>
        </div>
      )}

      {(a.anticipos || []).length > 0 && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {a.anticipos.map(p => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--w03)', border: '1px solid var(--w04)', borderRadius: 9, padding: '7px 11px' }}>
              <span className="monto" style={{ color: 'var(--verde)', fontSize: 12.5, fontWeight: 800, width: 70 }}>{fmt(p.monto)}</span>
              <span style={{ color: 'var(--w60)', fontSize: 11, flex: 1 }}>{fechaCorta(p.creado_en)} · {p.metodo}</span>
              <button className="btn btn-cancelar" onClick={() => onCancelar(p)}>Cancelar</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
