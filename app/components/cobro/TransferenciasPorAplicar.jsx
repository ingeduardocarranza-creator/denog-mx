'use client'
import { useEffect, useState } from 'react'

// Transferencias que el cliente ya mandó por WhatsApp y que todavía no se
// aplicaron, dentro del cobro de una entrega o domicilio. Un toque (con
// confirmación) las aplica a la entrega, igual que la bandeja de Anticipos,
// y el total a cobrar baja solo.
//
// Solo la ve el dueño: el servidor contesta 403 a cualquier otra sesión y en
// ese caso este bloque no se pinta. No hay ninguna regla de "quién la ve" en
// el navegador: la decide /api/cobro/transferencias.
//
// entregas: [{ id, etiqueta, pendiente }] — a cuál se puede aplicar. Se
// propone la primera que todavía debe algo.
export default function TransferenciasPorAplicar({ clienteId, nombreCliente, entregas = [], onAplicado }) {
  const [lista, setLista] = useState(null)
  const [cargando, setCargando] = useState(false)

  const cargar = async () => {
    if (!clienteId) { setLista(null); return }
    setCargando(true)
    try {
      const res = await fetch(`/api/cobro/transferencias?cliente_id=${encodeURIComponent(clienteId)}`, { cache: 'no-store' })
      if (!res.ok) { setLista(null); return }
      const d = await res.json()
      setLista(d.ok ? (d.transferencias || []) : null)
    } catch {
      setLista(null)
    } finally {
      setCargando(false)
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar() }, [clienteId])

  if (!lista || lista.length === 0 || entregas.length === 0) return null

  return (
    <div style={{ background: 'rgba(59,130,246,0.07)', border: '1px solid rgba(59,130,246,0.3)', borderRadius: 14, padding: '10px 12px', marginBottom: 14 }}>
      <div style={{ color: 'var(--azul-t, #60a5fa)', fontSize: 11, fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 8 }}>
        📱 Transferencias sin aplicar ({lista.length})
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {lista.map(t => (
          <Fila key={t.id} t={t} clienteId={clienteId} nombreCliente={nombreCliente}
            entregas={entregas} deshabilitado={cargando}
            onListo={async () => { await cargar(); onAplicado && onAplicado() }} />
        ))}
      </div>
      <div style={{ color: 'var(--w35)', fontSize: 10.5, marginTop: 8, lineHeight: 1.4 }}>
        Solo tú ves esto. Queda igual que aplicarla en Anticipos.
      </div>
    </div>
  )
}

const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX')}`
const fechaCorta = (iso) => {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Hermosillo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  } catch { return '' }
}

function Fila({ t, clienteId, nombreCliente, entregas, deshabilitado, onListo }) {
  const propuesta = entregas.find(e => Number(e.pendiente) > 0) || entregas[0]
  const [entregaId, setEntregaId] = useState(propuesta?.id || '')
  const [monto, setMonto] = useState(t.monto ? String(t.monto) : '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const entrega = entregas.find(e => e.id === entregaId)
  const valor = Number(monto)
  const listo = !!entregaId && valor > 0

  const enviar = async (confirmar) => {
    const res = await fetch('/api/cobro/transferencias', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pendiente_id: t.id, cliente_id: clienteId, entrega_id: entregaId, monto: valor, confirmar_duplicado: confirmar }),
    })
    return res.json().catch(() => ({ ok: false, mensaje: 'Sin respuesta del servidor' }))
  }

  const aplicar = async () => {
    if (!listo || guardando) return
    const pregunta = `¿Aplicar la transferencia de ${fmt(valor)} (${fechaCorta(t.creado_en)})`
      + `${nombreCliente ? ` de ${nombreCliente}` : ''} a la entrega ${entrega?.etiqueta || ''}?`
    if (!window.confirm(pregunta)) return
    setGuardando(true); setError('')
    try {
      let r = await enviar(false)
      if (r.requiere_confirmacion) {
        if (!window.confirm(r.mensaje + '\n\n¿La aplico de todos modos?')) return
        r = await enviar(true)
      }
      if (!r.ok) { setError(r.mensaje || 'No se pudo aplicar'); return }
      await onListo()
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div style={{ background: 'var(--w04)', border: '1px solid var(--w10)', borderRadius: 12, padding: 10 }}>
      {t.posible_duplicado && (
        <div style={{ color: '#eab308', fontSize: 10.5, fontWeight: 800, marginBottom: 6 }}>⚠ Ya hay un pago igual en esos días</div>
      )}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        {t.imagen_url && (
          <a href={t.imagen_url} target="_blank" rel="noreferrer" style={{ flexShrink: 0 }} title="Ver el comprobante">
            <img src={t.imagen_url} alt="comprobante" style={{ width: 46, height: 46, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--w10)', display: 'block' }} />
          </a>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: 'var(--tinta)', fontSize: 15, fontWeight: 800 }}>{t.monto ? fmt(t.monto) : 'Sin monto leído'}</div>
          <div style={{ color: 'var(--w40)', fontSize: 11, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {fechaCorta(t.creado_en)}{t.resumen ? ` · ${t.resumen}` : ''}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
        <input type="number" inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)} aria-label="Monto"
          style={{ width: 92, flexShrink: 0, background: 'var(--w06)', border: '1px solid var(--w12)', borderRadius: 10, padding: '9px 10px', color: 'var(--tinta)', fontSize: 14, fontWeight: 700, outline: 'none', fontFamily: 'monospace' }} />
        {entregas.length > 1 ? (
          <select value={entregaId} onChange={e => setEntregaId(e.target.value)} aria-label="Entrega"
            style={{ flex: 1, minWidth: 0, background: 'var(--w06)', border: '1px solid var(--w12)', borderRadius: 10, padding: '9px 8px', color: 'var(--tinta)', fontSize: 12.5 }}>
            {entregas.map(e => <option key={e.id} value={e.id}>{e.etiqueta}{Number(e.pendiente) > 0 ? ` · debe ${fmt(e.pendiente)}` : ''}</option>)}
          </select>
        ) : (
          <div style={{ flex: 1, minWidth: 0, color: 'var(--w50)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Entrega {entregas[0]?.etiqueta}
          </div>
        )}
        <button onClick={aplicar} disabled={!listo || guardando || deshabilitado}
          style={{ flexShrink: 0, background: listo ? '#1e3a8a' : 'var(--w05)', border: `1px solid ${listo ? 'rgba(96,165,250,0.5)' : 'var(--w10)'}`, borderRadius: 10, padding: '9px 14px', color: listo ? '#bfdbfe' : 'var(--w30)', fontSize: 13, fontWeight: 800, cursor: listo ? 'pointer' : 'not-allowed' }}>
          {guardando ? '…' : 'Aplicar'}
        </button>
      </div>
      {error && <div style={{ color: 'var(--rojo-t)', fontSize: 11.5, marginTop: 6 }}>{error}</div>}
    </div>
  )
}
