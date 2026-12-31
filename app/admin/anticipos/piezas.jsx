'use client'
import { useState, useEffect, useRef } from 'react'
import { paraWaMe } from '@/lib/whatsapp/telefono'
import { leerDestino } from '@/lib/comprobantes/destino'
import { useReparto, Reparto, PasarAFavor } from './Reparto'

// Piezas de Anticipos que comparten las dos pestañas (Pedidos y Apartados).

export const MESES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
export const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`
export const fmtCorto = (n) => { const v = Number(n || 0); return v >= 1000 ? `$${(v / 1000).toFixed(1).replace('.0','')}k` : `$${v.toLocaleString('es-MX')}` }
export const fechaEntrega = (f) => { if (!f) return ''; const d = new Date(f + 'T12:00:00'); return `${d.getDate()} ${MESES[d.getMonth()]}` }
export const fechaCorta = (f) => { if (!f) return ''; const d = new Date(f); return `${d.getDate()} ${MESES[d.getMonth()].slice(0,3).toLowerCase()}` }
export const hoyISO = () => { const h = new Date(); return new Date(h.getTime() - h.getTimezoneOffset() * 60000).toISOString().split('T')[0] }
export const iniciales = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()

// Paleta de estado, validada contra la superficie oscura: separación para
// daltonismo ΔE 10 entre verde y ámbar y contraste ≥ 3:1 en los tres.
// tono = relleno (barras, puntos); tinta = texto. Se separan porque en el
// tema claro el gris que funciona como relleno no tiene contraste para leerse.
export const ESTADO = {
  liquidado:    { tono: 'var(--verde)', tinta: 'var(--verde)',  suave: 'var(--verde-suave)', borde: 'var(--verde-borde)', et: 'Liquidado' },
  parcial:      { tono: 'var(--ambar)', tinta: 'var(--ambar)',  suave: 'var(--ambar-suave)', borde: 'var(--ambar-borde)', et: 'Parcial' },
  a_favor:      { tono: 'var(--azul)',  tinta: 'var(--azul)',   suave: 'var(--azul-suave)',  borde: 'var(--azul-borde)',  et: 'A favor' },
  sin_anticipo: { tono: 'var(--gris)',  tinta: 'var(--gris-t)', suave: 'var(--gris-suave)',  borde: 'var(--gris-borde)',  et: 'Sin anticipo' },
}
export const MARCA = 'var(--marca)'

export const card = { background: 'var(--sup)', border: '1px solid var(--w07)', borderRadius: 16 }
export const input = { background: 'var(--w05)', border: '1px solid var(--w12)', borderRadius: 9, padding: '9px 11px', color: 'var(--tinta)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }
export const tenue = 'var(--w38)'

// La bandeja de comprobantes de WhatsApp. Es la misma en las dos pestañas; lo
// que cambia es a qué se aplica cada comprobante, y eso lo decide `pintar`.
export function Bandeja({ total, visibles, filtros, filtro, onFiltrar, busqueda, onBuscar, pintar }) {
  return (
    <div style={{ ...card, padding: 16, position: 'sticky', top: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
        <div style={{ color: 'var(--tinta)', fontSize: 14, fontWeight: 700 }}>Comprobantes de WhatsApp</div>
        {total > 0 && (
          <span style={{ background: 'rgba(193,85,58,0.2)', color: 'var(--marca-t)', fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 20 }}>
            {total}
          </span>
        )}
      </div>
      <div style={{ color: tenue, fontSize: 11, marginBottom: 11, lineHeight: 1.45 }}>
        Sin aplicar, ordenados por urgencia. Al aceptarlos se crea el anticipo aquí.
      </div>

      <input
        value={busqueda}
        onChange={e => onBuscar(e.target.value)}
        placeholder="Buscar transferencia por nombre o teléfono…"
        style={{ ...input, width: '100%', marginBottom: 8, fontSize: 12 }}
      />

      {/* Filtros: con 119 sin aplicar, poder aislar los 22 que urgen es
          la diferencia entre una lista que se usa y una que se abandona. */}
      <div style={{ display: 'flex', gap: 5, marginBottom: 12 }}>
        {filtros.map(([v, t, n, tono]) => {
          const on = filtro === v
          return (
            <button key={v} onClick={() => onFiltrar(v)} disabled={n === 0 && v !== 'todos'}
              style={{
                flex: 1, padding: '7px 6px', borderRadius: 8, fontSize: 10.5, cursor: n === 0 && v !== 'todos' ? 'default' : 'pointer',
                border: `1px solid ${on ? 'var(--w22)' : 'var(--w07)'}`,
                background: on ? 'var(--w07)' : 'transparent',
                color: on ? 'var(--tinta)' : 'var(--w40)', fontWeight: on ? 700 : 500,
                opacity: n === 0 && v !== 'todos' ? 0.35 : 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
              }}>
              {t}
              <span style={{ color: tono, fontWeight: 800 }}>{n}</span>
            </button>
          )
        })}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 'calc(100vh - 240px)', overflowY: 'auto', overflowX: 'hidden', paddingRight: 4, marginRight: -4 }}>
        {visibles.length === 0 && (
          <div style={{ padding: 30, textAlign: 'center', color: 'var(--w25)', fontSize: 12 }}>
            {total === 0 ? 'Todo aplicado ✓'
              : busqueda.trim() ? `Ninguna transferencia coincide con “${busqueda.trim()}”`
              : 'Nada con este filtro'}
          </div>
        )}
        {visibles.map(pintar)}
      </div>
    </div>
  )
}

export function Cifra({ etiqueta, valor, tono }) {
  return (
    <div>
      <div style={{ color: 'var(--w34)', fontSize: 9.5, textTransform: 'uppercase', letterSpacing: 1.1, fontWeight: 700 }}>{etiqueta}</div>
      <div className="cifra-valor" style={{ color: tono || 'var(--tinta)', fontSize: 22, fontWeight: 800, marginTop: 5, letterSpacing: -0.6 }}>{valor}</div>
    </div>
  )
}

// Cuánto del dinero de esta entrega ya entró. Una barra, dos segmentos con
// separador de 2px, cada uno con su etiqueta y su cifra abajo.
export function BarraDinero({ cobrado, porCobrar, titulo = 'Dinero de la entrega', etCobrado = 'Cobrado' }) {
  const total = Math.max(cobrado + porCobrar, 0.01)
  const pct = Math.max(0, Math.min(100, (cobrado / total) * 100))
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 9 }}>
        <span style={{ color: 'var(--w55)', fontSize: 11.5, fontWeight: 600 }}>{titulo}</span>
        <span style={{ color: ESTADO.liquidado.tono, fontSize: 12, fontWeight: 800 }}>{pct.toFixed(1)}% {etCobrado.toLowerCase()}</span>
      </div>
      <div style={{ display: 'flex', gap: 2, height: 12 }}>
        <div style={{ width: `${pct}%`, background: ESTADO.liquidado.tono, borderRadius: '6px 2px 2px 6px', minWidth: pct > 0 ? 4 : 0, transition: 'width .35s' }} />
        <div style={{ flex: 1, background: 'rgba(234,179,8,0.35)', borderRadius: '2px 6px 6px 2px' }} />
      </div>
      <div style={{ display: 'flex', gap: 18, marginTop: 10 }}>
        <Leyenda tono={ESTADO.liquidado.tono} texto={etCobrado} valor={fmtCorto(cobrado)} />
        <Leyenda tono="rgba(234,179,8,0.55)" texto="Por cobrar" valor={fmtCorto(porCobrar)} />
      </div>
    </div>
  )
}

// Cómo va la captura, por persona. Cada segmento y cada leyenda filtran la
// lista al hacer clic — el gráfico no solo informa, también navega.
export function BarraEstados({ conteos, total, filtro, onFiltrar }) {
  const t = Math.max(total, 1)
  const segs = [
    ['liquidado', conteos.liquidado],
    ['parcial', conteos.parcial],
    ['sin_anticipo', conteos.sin_anticipo],
  ].filter(([, n]) => n > 0)

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 9 }}>
        <span style={{ color: 'var(--w55)', fontSize: 11.5, fontWeight: 600 }}>Avance de captura</span>
        <span style={{ color: 'var(--w40)', fontSize: 11.5 }}>{conteos.liquidado} de {total} listos</span>
      </div>
      <div style={{ display: 'flex', gap: 2, height: 12 }}>
        {segs.length === 0 && <div style={{ flex: 1, background: 'var(--w05)', borderRadius: 6 }} />}
        {segs.map(([k, n], i) => (
          <div key={k} onClick={() => onFiltrar(filtro === k ? 'todos' : k)} title={`${ESTADO[k].et}: ${n}`}
            style={{
              width: `${(n / t) * 100}%`, background: ESTADO[k].tono, cursor: 'pointer',
              borderTopLeftRadius: i === 0 ? 6 : 2, borderBottomLeftRadius: i === 0 ? 6 : 2,
              borderTopRightRadius: i === segs.length - 1 ? 6 : 2, borderBottomRightRadius: i === segs.length - 1 ? 6 : 2,
              opacity: filtro === 'todos' || filtro === k ? 1 : 0.35, transition: 'opacity .15s',
            }} />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
        {['liquidado','parcial','sin_anticipo'].map(k => (
          <div key={k} onClick={() => onFiltrar(filtro === k ? 'todos' : k)} style={{ cursor: 'pointer' }}>
            <Leyenda tono={ESTADO[k].tono} texto={ESTADO[k].et} valor={conteos[k]} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function Leyenda({ tono, texto, valor }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ width: 8, height: 8, borderRadius: 2, background: tono, flexShrink: 0 }} />
      <span style={{ color: 'var(--w42)', fontSize: 11 }}>{texto}</span>
      <span style={{ color: 'var(--w80)', fontSize: 11.5, fontWeight: 700 }}>{valor}</span>
    </div>
  )
}

export function Modal({ titulo, children, onCerrar }) {
  return (
    <div onClick={onCerrar} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ ...card, background: 'var(--sup-modal)', padding: 22, width: '100%', maxWidth: 430, boxShadow: 'var(--sombra)' }}>
        <div style={{ color: 'var(--tinta)', fontSize: 15, fontWeight: 700, marginBottom: 13 }}>{titulo}</div>
        {children}
      </div>
    </div>
  )
}

// Renglón de una persona. Cerrado es un resumen con su barra de avance;
// abierto es el capturador, con el saldo ya escrito.
export function Renglon({ r, entregaId, abierto, onAbrir, onGuardar, onLigar, onCancelar, onDescartar, roster, comprobantes }) {
  const est = ESTADO[r.estado]
  const [monto, setMonto] = useState('')
  const [metodo, setMetodo] = useState('Transferencia')
  const [fecha, setFecha] = useState(hoyISO())
  // Un abono que llegó antes de recoger y un cobro hecho en el mostrador son
  // dos cosas distintas en Reportes. Antes todo lo capturado aquí entraba como
  // anticipo, aunque el cliente estuviera enfrente pagando.
  const [enMostrador, setEnMostrador] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const ref = useRef(null)

  // Arranca vacío a propósito: lo normal es teclear una cantidad distinta al
  // saldo. Para el caso de liquidar completo está el botón verde, que no pide
  // teclear nada.
  useEffect(() => { if (abierto) { setMonto(''); setTimeout(() => ref.current?.focus(), 50) } }, [abierto])

  const registrar = async (importe) => {
    const valor = Number(importe ?? monto)
    if (!valor || valor <= 0) return
    setGuardando(true)
    const ok = await onGuardar({
      cliente_id: r.cliente_id, entrega_id: entregaId, monto: valor, metodo,
      tipo: enMostrador ? 'Venta Liquidación' : 'Anticipo',
      creado_en: `${fecha}T${new Date().toLocaleTimeString('es-MX', { hour12: false })}.000Z`,
    })
    setGuardando(false)
    if (ok) setMonto('')
  }

  const pct = r.total > 0 ? Math.max(0, Math.min(100, (r.pagado / r.total) * 100)) : 0

  return (
    <div style={{
      ...card,
      borderColor: abierto ? 'rgba(193,85,58,0.45)' : 'var(--w06)',
      background: abierto ? 'var(--sup-activa)' : 'var(--sup)',
      overflow: 'hidden', transition: 'border-color .15s',
    }} className="fila">
      <div onClick={onAbrir} style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '13px 15px', cursor: 'pointer' }}>
        <div style={{
          width: 34, height: 34, borderRadius: 10, flexShrink: 0,
          background: est.suave, border: `1px solid ${est.borde}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: est.tinta, fontSize: 11.5, fontWeight: 800, letterSpacing: 0.3,
        }}>{iniciales(r.nombre)}</div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: 'var(--tinta)', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.nombre}</span>
            {comprobantes.length > 0 && (
              <span style={{ background: 'rgba(193,85,58,0.22)', color: 'var(--marca-t)', fontSize: 9, padding: '2px 6px', borderRadius: 5, fontWeight: 800, flexShrink: 0 }}>
                {comprobantes.length} comprobante{comprobantes.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>
          <div style={{ color: 'var(--w30)', fontSize: 11, marginTop: 3 }}>
            {r.articulos} artículo{r.articulos !== 1 ? 's' : ''} · {fmt(r.total)}
            {r.envio > 0 && <span style={{ color: 'var(--marca-t)' }}> (incluye {fmt(r.envio)} de envío)</span>}
            {' · abonado '}{fmt(r.pagado)}
            {r.entregado_en && (
              <span style={{ color: 'var(--verde)', fontWeight: 600 }}> · recogió {fechaCorta(r.entregado_en)}</span>
            )}
          </div>
          <div style={{ height: 3, background: 'var(--w06)', borderRadius: 2, marginTop: 7, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: est.tono, borderRadius: 2, transition: 'width .3s' }} />
          </div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div className="monto" style={{ color: est.tinta, fontSize: 16.5, fontWeight: 800, letterSpacing: -0.3 }}>{fmt(Math.abs(r.saldo))}</div>
          <div style={{ color: est.tinta, fontSize: 9, textTransform: 'uppercase', letterSpacing: 0.7, opacity: 0.75, fontWeight: 700, marginTop: 1 }}>{est.et}</div>
        </div>
      </div>

      <PasarAFavor r={r} entregaId={entregaId} />

      {abierto && (
        <div style={{ padding: '13px 15px 15px', borderTop: '1px solid var(--w06)', background: 'var(--hueco)' }}>
          {/* Dos renglones a propósito: arriba los datos, abajo las acciones.
              Antes se envolvían solos y el botón verde quedaba huérfano. */}
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', width: 132 }}>
              <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: monto ? '#10b981' : 'var(--w30)', fontSize: 14, fontWeight: 700, pointerEvents: 'none' }}>$</span>
              <input ref={ref} type="number" placeholder="0.00" value={monto}
                onChange={e => setMonto(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && registrar()}
                style={{ ...input, width: '100%', paddingLeft: 24, fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} />
            </div>
            <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} style={{ ...input, width: 145 }} />
            <div style={{ display: 'flex', gap: 3, background: 'var(--w03)', padding: 3, borderRadius: 10 }}>
              {['Efectivo','Transferencia','Terminal'].map(m => (
                <button key={m} onClick={() => setMetodo(m)}
                  style={{ padding: '6px 11px', borderRadius: 7, fontSize: 11, cursor: 'pointer', border: 'none',
                    background: metodo === m ? 'rgba(193,85,58,0.28)' : 'transparent',
                    color: metodo === m ? 'var(--marca-t)' : 'var(--w40)',
                    fontWeight: metodo === m ? 700 : 500 }}>{m}</button>
              ))}
            </div>
          </div>

          {/* De dónde viene el dinero. Decide si el renglón se guarda como
              anticipo o como cobro del mostrador, que es lo que separa las dos
              barras de Reportes. */}
          <div style={{ display: 'flex', gap: 3, background: 'var(--w03)', padding: 3, borderRadius: 10, marginTop: 8, width: 'fit-content' }}>
            {[
              { v: false, et: 'Abono anticipado' },
              { v: true, et: 'Cobro en mostrador' },
            ].map(o => (
              <button key={o.et} onClick={() => setEnMostrador(o.v)}
                style={{ padding: '6px 12px', borderRadius: 7, fontSize: 11, cursor: 'pointer', border: 'none',
                  background: enMostrador === o.v ? 'rgba(15,138,99,0.24)' : 'transparent',
                  color: enMostrador === o.v ? 'var(--verde)' : 'var(--w40)',
                  fontWeight: enMostrador === o.v ? 700 : 500 }}>{o.et}</button>
            ))}
          </div>

          {/* Naranja = abonar lo que tecleaste. Verde = liquidar todo el saldo,
              sin teclear. Colores distintos para que no se confundan. */}
          <div style={{ display: 'flex', gap: 7, marginTop: 9 }}>
            <button className="btn btn-abono" onClick={() => registrar()} disabled={guardando || !Number(monto)}>
              {guardando ? '…' : (Number(monto) ? `${enMostrador ? 'Cobrar' : 'Abonar'} ${fmt(monto)}` : (enMostrador ? 'Cobrar' : 'Abonar'))}
            </button>
            {r.saldo > 0 && (
              <button className="btn btn-liquidar" onClick={() => registrar(r.saldo)} disabled={guardando}>
                Liquidar todo · {fmt(r.saldo)}
              </button>
            )}
          </div>

          {/* Los comprobantes que apuntan a esta persona, con la MISMA tarjeta
              de la bandeja de la derecha: si vas a abonarle, lo primero que
              quieres ver es la transferencia que mandó. Antes aquí sólo decía
              "2 comprobantes" y había que ir a buscarlos a la otra columna.

              No hay que sincronizar nada entre las dos listas: aplicar o
              descartar recarga los datos de la pantalla, así que el
              comprobante desaparece de los dos lados solo. */}
          {comprobantes.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ color: 'var(--w40)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, marginBottom: 8 }}>
                {comprobantes.length === 1
                  ? 'Transferencia que mandó'
                  : `${comprobantes.length} transferencias que mandó`}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {comprobantes.map(b => (
                  <Comprobante key={b.id} b={b} entregaId={entregaId} roster={roster} dentroDeCliente
                    onGuardar={onGuardar} onLigar={onLigar} onDescartar={() => onDescartar(b.id)} />
                ))}
              </div>
            </div>
          )}

          {/* Qué se le está cobrando. Con domicilio o envío foráneo hay más
              de un concepto y hay que verlos separados: mercancía, envío. */}
          {(r.envio > 0 || r.envio_foraneo > 0) && (
            <div style={{ marginTop: 4, marginBottom: 4, background: 'var(--w03)', border: '1px solid var(--w06)', borderRadius: 10, padding: '9px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--w45)' }}>
                <span>Mercancía</span><span className="monto">{fmt(r.mercancia)}</span>
              </div>
              {r.envio > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--marca-t)', marginTop: 3 }}>
                  <span>🛵 Envío a domicilio</span><span className="monto">{fmt(r.envio)}</span>
                </div>
              )}
              {r.envio_foraneo > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--marca-t)', marginTop: 3 }}>
                  <span>📦 Envío foráneo</span><span className="monto">{fmt(r.envio_foraneo)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700, color: 'var(--tinta)', marginTop: 5, paddingTop: 5, borderTop: '1px solid var(--w06)' }}>
                <span>Total a pagar</span><span className="monto">{fmt(r.total)}</span>
              </div>
            </div>
          )}

          {/* Anticipos y cobro final van separados: al consultar una cuenta lo
              que se pregunta es "cuanto habia abonado" y "cuanto pago al
              recoger", y en una sola lista revuelta eso no se ve. */}
          {r.pagos.length > 0 && (
            <div style={{ marginTop: 13, display: 'flex', flexDirection: 'column', gap: 11 }}>
              {[
                { et: 'Anticipos', lista: r.pagos.filter(p => p.tipo === 'Anticipo'), suma: r.anticipos },
                { et: 'Cobro final al recoger', lista: r.pagos.filter(p => p.tipo !== 'Anticipo' && p.tipo !== 'Envío' && p.tipo !== 'Envío Foráneo'), suma: r.cobro_final },
                { et: 'Envío a domicilio', lista: r.pagos.filter(p => p.tipo === 'Envío'), suma: r.pagos.filter(p => p.tipo === 'Envío').reduce((a, p) => a + Number(p.monto || 0), 0) },
                { et: 'Envío foráneo', lista: r.pagos.filter(p => p.tipo === 'Envío Foráneo'), suma: r.pagos.filter(p => p.tipo === 'Envío Foráneo').reduce((a, p) => a + Number(p.monto || 0), 0) },
              ].filter(g => g.lista.length > 0).map(g => (
                <div key={g.et}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                    <span style={{ color: 'var(--w28)', fontSize: 9.5, textTransform: 'uppercase', letterSpacing: 0.9, fontWeight: 600 }}>{g.et}</span>
                    <span className="monto" style={{ color: 'var(--w33)', fontSize: 11, fontWeight: 700 }}>{fmt(g.suma)}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {g.lista.map(p => (
                      <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--w03)', border: '1px solid var(--w04)', borderRadius: 9, padding: '8px 11px' }}>
                        <span className="monto" style={{ color: ESTADO.liquidado.tono, fontSize: 12.5, fontWeight: 800, width: 82 }}>{fmt(p.monto)}</span>
                        <span style={{ color: 'var(--w33)', fontSize: 11, flex: 1 }}>
                          {fechaCorta(p.creado_en)} · {p.metodo}{p.pendiente_id ? ' · desde comprobante' : ''}
                        </span>
                        <button className="btn btn-cancelar" onClick={() => onCancelar(p)}>Cancelar</button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {r.entregado_en && (
                <div style={{ color: 'var(--w28)', fontSize: 10.5 }}>
                  Mercancía entregada el <span style={{ color: 'var(--verde)', fontWeight: 700 }}>{fechaCorta(r.entregado_en)}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Tarjeta de comprobante. Un clic hace las dos cosas que antes eran dos:
// crear el pago y cerrar el comprobante. El botón verde abre la conversación
// de WhatsApp de donde salió, para verificarlo contra lo que escribió.
// `dentroDeCliente` es true cuando la tarjeta se pinta DENTRO del renglón de
// una persona. Ahí el selector de "aplicar a" sobra —ya sabemos de quién es—
// y además es peligroso: desde el renglón de Abigail se podría aplicar la
// transferencia a otra persona sin darse cuenta.
// `apartados` cambia el destino: en vez de la entrega, el dinero se aplica a
// un artículo apartado de esa persona (roster trae entonces sus `items`).
export function Comprobante({ b, entregaId, roster, onGuardar, onLigar, onDescartar, dentroDeCliente = false, apartados = false }) {
  const [monto, setMonto] = useState(b.monto ? String(b.monto) : '')
  const [cliente, setCliente] = useState(() => {
    const id = b.cliente_sugerido?.id || ''
    // En Apartados sólo cuenta quien tiene algo apartado; si no, se elige.
    return apartados && !roster.some(x => x.cliente_id === id) ? '' : id
  })
  const [apartadoElegido, setApartadoElegido] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [modoLigar, setModoLigar] = useState(false)
  const [pagoElegido, setPagoElegido] = useState('')

  // Pagos de esa persona que todavia no tienen comprobante. Son los
  // candidatos cuando el dinero ya entro por otra via.
  const filaCliente = roster.find(x => x.cliente_id === cliente)
  const pagosSinComprobante = (filaCliente?.pagos || []).filter(p => !p.pendiente_id)

  // Con un solo artículo con saldo no hay nada que elegir.
  const conSaldo = apartados ? (filaCliente?.items || []).filter(a => a.saldo > 0.5) : []
  const articulo = conSaldo.find(a => a.id === apartadoElegido) || (conSaldo.length === 1 ? conSaldo[0] : null)
  const pasaDelSaldo = !!articulo && Number(monto) > articulo.saldo + 0.01

  // Si debe en más de un lado (pedido y apartados, o varios apartados), la
  // transferencia se reparte aquí mismo.
  const { destinosDe, onRepartir, tienePedido, entregaId: entregaReparto } = useReparto()
  const destinos = cliente ? destinosDe(cliente) : []
  const reparte = destinos.some(d => d.tipo === 'apartado') && (destinos.length > 1 || !apartados)
  const repartir = async (partes, a_favor) => {
    setGuardando(true)
    await onRepartir({ pendiente_id: b.id, cliente_id: cliente, entrega_id: entregaReparto, a_favor,
      partes: partes.map(({ tipo, apartado_id, monto }) => ({ tipo, apartado_id, monto })) })
    setGuardando(false)
  }

  const ligarAhora = async () => {
    if (!pagoElegido) return
    setGuardando(true)
    await onLigar(b.id, pagoElegido)
    setGuardando(false)
  }

  const aplicar = async () => {
    if (!cliente || !Number(monto)) return
    setGuardando(true)
    await onGuardar({
      ...(apartados ? { apartado_id: articulo.id } : { cliente_id: cliente, entrega_id: entregaId }), monto: Number(monto),
      metodo: 'Transferencia', pendiente_id: b.id, creado_en: b.creado_en,
    })
    setGuardando(false)
  }

  const wa = b.telefono_whatsapp ? `https://wa.me/${paraWaMe(b.telefono_whatsapp)}` : null
  const alerta = b.huerfano_resuelto
  const listo = !!cliente && !!Number(monto) && (!apartados || (!!articulo && !pasaDelSaldo))
  const borde = alerta ? 'rgba(var(--rojo-rgb),0.4)'
    : b.vencido ? 'rgba(var(--rojo-rgb),0.3)'
    : b.posible_duplicado ? 'rgba(234,179,8,0.4)' : 'var(--w07)'

  return (
    // flexShrink:0 es obligatorio: la bandeja es un contenedor flex con altura
    // maxima, y sin esto cada tarjeta se comprime y se le corta el contenido.
    <div className="tarjeta" style={{ ...card, padding: 0, borderColor: borde, overflow: 'hidden', flexShrink: 0 }}>
      {(alerta || b.vencido || b.posible_duplicado) && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {(alerta || b.vencido) && (
            <div style={{
              padding: '7px 12px', fontSize: 9.5, fontWeight: 800, letterSpacing: 0.4, lineHeight: 1.3,
              background: 'rgba(var(--rojo-rgb),0.12)', color: 'var(--rojo-t)',
            }}>
              {alerta ? '⚠ ATENDIDO SIN PAGO REGISTRADO' : `⚠ ${b.dias} DÍAS SIN APLICAR`}
            </div>
          )}
          {b.posible_duplicado && (
            <div style={{
              padding: '7px 12px', fontSize: 9.5, fontWeight: 800, letterSpacing: 0.4, lineHeight: 1.3,
              background: 'rgba(234,179,8,0.12)', color: '#eab308',
            }}>
              ⚠ YA HAY UN PAGO IGUAL EN ESTOS DÍAS
            </div>
          )}
        </div>
      )}

      <div style={{ padding: 12 }}>
        <div style={{ display: 'flex', gap: 11 }}>
          {b.imagen_url && (
            <a href={b.imagen_url} target="_blank" rel="noreferrer" style={{ flexShrink: 0 }} title="Ver el comprobante completo">
              <img src={b.imagen_url} alt="comprobante"
                style={{ width: 58, height: 58, objectFit: 'cover', borderRadius: 9, border: '1px solid var(--w10)', display: 'block' }} />
            </a>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: 'var(--tinta)', fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                {b.cliente_sugerido?.nombre || b.nombre_whatsapp || 'Desconocido'}
              </span>
              {wa && (
                <a href={wa} target="_blank" rel="noreferrer" title="Abrir la conversación de WhatsApp"
                  style={{
                    flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4,
                    background: 'rgba(37,211,102,0.12)', border: '1px solid rgba(37,211,102,0.35)',
                    borderRadius: 6, padding: '2px 7px', color: 'var(--wa)', fontSize: 10,
                    fontWeight: 700, textDecoration: 'none',
                  }}>
                  <IconoWhatsApp /> Chat
                </a>
              )}
            </div>
            {/* Sin la leyenda gris del resumen: repetía lo que ya dicen las
                etiquetas (Lalo, 29 dic 2026: "para tenerlo lo más limpio"). */}
            <EtiquetasComprobante b={b} />
            {reparte && (
              <div style={{ color: ESTADO.liquidado.tono, fontSize: 10.5, marginTop: 4, fontWeight: 600 }}>
                Debe {fmt(destinos.reduce((s, d) => s + d.saldo, 0))} {destinos.length > 1 ? `entre ${destinos.length} cuentas` : 'en apartados'}
              </div>
            )}
            {!reparte && apartados && filaCliente && (
              <div style={{ color: ESTADO.liquidado.tono, fontSize: 10.5, marginTop: 4, fontWeight: 600 }}>
                Debe {fmt(filaCliente.saldo)} en apartados
              </div>
            )}
            {!reparte && !apartados && b.en_esta_entrega && b.saldo_en_esta_entrega != null && (
              <div style={{ color: ESTADO.liquidado.tono, fontSize: 10.5, marginTop: 4, fontWeight: 600 }}>
                Debe {fmt(b.saldo_en_esta_entrega)} en esta entrega
              </div>
            )}
            {!b.cliente_sugerido && (
              <div style={{ color: ESTADO.parcial.tono, fontSize: 10.5, marginTop: 4 }}>Sin cliente ligado — elígelo abajo</div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, marginTop: 11 }}>
          <div style={{ width: 96, flexShrink: 0 }}>
            <Micro>Monto</Micro>
            <input type="number" value={monto} onChange={e => setMonto(e.target.value)}
              style={{ ...input, width: '100%', height: 33, fontSize: 12.5, fontWeight: 700, padding: '0 9px' }} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Micro>Aplicar a</Micro>
            {dentroDeCliente ? (
              <div style={{ ...input, height: 33, fontSize: 11.5, padding: '0 9px', display: 'flex', alignItems: 'center',
                            color: 'var(--w60)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {b.cliente_sugerido?.nombre || 'esta persona'}
              </div>
            ) : (
              <select value={cliente} onChange={e => setCliente(e.target.value)}
                style={{ ...input, width: '100%', maxWidth: '100%', height: 33, fontSize: 11.5, padding: '0 7px' }}>
                <option value="">-- elige cliente --</option>
                {reparte && !filaCliente && <option value={cliente}>{b.cliente_sugerido?.nombre}</option>}
                {roster.map(r => <option key={r.cliente_id} value={r.cliente_id}>{r.nombre}</option>)}
              </select>
            )}
          </div>
        </div>

        {reparte && <Reparto key={cliente} aceptaSobra={tienePedido(cliente)} total={Number(monto) || 0} destinos={destinos} guardando={guardando} onAplicar={repartir} onDescartar={onDescartar} />}

        {!reparte && apartados && cliente && (
          <div style={{ marginTop: 7 }}>
            <Micro>Artículo apartado</Micro>
            <select aria-label="Artículo apartado" value={articulo?.id || ''} onChange={e => setApartadoElegido(e.target.value)}
              style={{ ...input, width: '100%', maxWidth: '100%', height: 33, fontSize: 11.5, padding: '0 7px' }}>
              <option value="">{conSaldo.length ? '-- elige artículo --' : 'Todo está liquidado'}</option>
              {conSaldo.map(a => <option key={a.id} value={a.id}>{a.nombre_producto} · debe {fmt(a.saldo)}</option>)}
            </select>
            {pasaDelSaldo && <div style={{ color: 'var(--ambar)', fontSize: 10.5, marginTop: 4, fontWeight: 600 }}>Pasa del saldo del artículo ({fmt(articulo.saldo)})</div>}
          </div>
        )}

        {!reparte && <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <button className="btn btn-aplicar" onClick={aplicar} disabled={guardando || !listo} style={{ flex: 1 }}>
            {guardando ? '…' : (apartados ? 'Aplicar al apartado' : 'Aplicar a esta entrega')}
          </button>
          <button className="btn btn-neutro" onClick={onDescartar} title="La IA no debió generar esto">No era</button>
        </div>}

        {/* Tercera salida: el dinero ya está capturado y este comprobante es
            el respaldo de ese pago. Ligarlo no crea dinero nuevo. */}
        {onLigar && cliente && (
          <div style={{ marginTop: 7 }}>
            {!modoLigar ? (
              <button onClick={() => setModoLigar(true)}
                style={{ background: 'transparent', border: 'none', color: 'var(--w40)', fontSize: 10.5, cursor: 'pointer', padding: '2px 0', textDecoration: 'underline' }}>
                Este dinero ya estaba cobrado
              </button>
            ) : pagosSinComprobante.length === 0 ? (
              <div style={{ color: 'var(--w35)', fontSize: 10.5, lineHeight: 1.45 }}>
                Esta persona no tiene ningún pago sin comprobante en esta entrega.{' '}
                <button onClick={() => setModoLigar(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--marca-t)', fontSize: 10.5, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>cancelar</button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <select value={pagoElegido} onChange={e => setPagoElegido(e.target.value)}
                  style={{ ...input, flex: 1, minWidth: 150, height: 31, fontSize: 11, padding: '0 7px' }}>
                  <option value="">-- ¿cuál pago? --</option>
                  {pagosSinComprobante.map(p => (
                    <option key={p.id} value={p.id}>{fmt(p.monto)} · {fechaCorta(p.creado_en)} · {p.metodo}</option>
                  ))}
                </select>
                <button className="btn btn-neutro" onClick={ligarAhora} disabled={guardando || !pagoElegido}>Ligar</button>
                <button className="btn btn-cancelar" onClick={() => setModoLigar(false)}>Cancelar</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// Etiquetas chicas de color para revisar una transferencia sin abrir la foto
// (Lalo, 29 dic 2026): fecha del comprobante, quién la recibió (Andrea o
// Eduardo, cada quien con su color), el banco donde llegó (con el color del
// banco) y la cantidad. Si quién recibió o el banco no se alcanzan a leer, no
// se inventa: sale "ver foto" en su lugar, que abre el comprobante.
export function EtiquetasComprobante({ b }) {
  const { persona, banco } = leerDestino(b.detalle)
  const cantidad = Number(b.monto) || 0
  const base = {
    display: 'inline-flex', alignItems: 'center', gap: 4, height: 20, padding: '0 8px',
    borderRadius: 999, fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap', lineHeight: 1,
  }
  const solido = (color) => ({ ...base, background: color, color: '#fff', border: `1px solid ${color}` })
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
      <span style={{ ...base, background: 'var(--w06)', color: 'var(--tinta)', border: '1px solid var(--w10)' }}
        title="Fecha del comprobante">
        📅 {fechaCorta(b.creado_en)}
      </span>
      {persona && (
        <span style={solido(persona.color)} title={`Lo recibió ${persona.nombre}`}>
          👤 {persona.corto}
        </span>
      )}
      {banco && (
        <span style={solido(banco.color)} title={`Llegó a ${banco.nombre}`}>
          🏦 {banco.nombre}
        </span>
      )}
      {cantidad > 0 && (
        <span style={solido('#0F8A63')} title="Cantidad">{fmt(cantidad)}</span>
      )}
      {(!persona || !banco) && b.imagen_url && (
        <a href={b.imagen_url} target="_blank" rel="noreferrer"
          title={!persona && !banco ? 'No se alcanzó a leer quién recibió ni el banco' : !persona ? 'No se alcanzó a leer quién recibió' : 'No se alcanzó a leer el banco'}
          style={{ ...base, background: 'transparent', color: 'var(--w45)', border: '1px dashed var(--w20)', textDecoration: 'none', fontWeight: 600 }}>
          ver foto
        </a>
      )}
    </div>
  )
}

export function IconoWhatsApp() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.65-2.05-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.42-.07-.13-.27-.2-.57-.35zM12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.87 9.87 0 004.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0012.04 2z"/>
    </svg>
  )
}


export function Micro({ children }) {
  return (
    <div style={{ color: 'var(--w30)', fontSize: 9, textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 600, marginBottom: 3 }}>
      {children}
    </div>
  )
}
