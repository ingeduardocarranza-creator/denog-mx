'use client'
import { useEffect, useState } from 'react'
import PrepararDomicilio from './PrepararDomicilio'
import { bolsasPorEntrega } from '../../../lib/domicilios/bolsas'
import { minutosATexto } from '../../../lib/domicilios/horarios'

// Modo reparto: pantalla pensada para el iPhone, manejando. Una cosa por
// pantalla, letras grandes y botones de mínimo 64 px.
//   Pantalla 1: las paradas del día en orden de ruta, con la siguiente resaltada.
//   Pantalla 2: una sola parada, con Llamar / Navegar y un botón verde enorme
//               que cambia según el paso (en camino -> cobrar y entregar).
// No tiene lógica de dinero propia: el cobro y los cambios de estado los hace
// la página de Domicilios (props onEnCamino / onCobrar / onEntregarSinCobro).

const fmt = (n) => `$${(Number(n) || 0).toLocaleString('es-MX')}`
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fechaCorta = (f) => { if (!f) return ''; const [y, m, d] = f.split('-').map(Number); return `${d} ${MESES[m - 1]} ${y}` }

const ESTADO = {
  pendiente: { txt: 'Falta confirmar', color: 'var(--ambar)', fondo: 'rgba(251,191,36,0.2)' },
  confirmado: { txt: 'Listo para salir', color: 'var(--verde)', fondo: 'rgba(74,222,128,0.18)' },
  en_camino: { txt: 'En camino', color: 'var(--azul, #2563eb)', fondo: 'rgba(37,99,235,0.15)' },
  entregado: { txt: 'Entregado', color: 'var(--verde)', fondo: 'rgba(74,222,128,0.18)' },
}

const grande = { minHeight: 64, borderRadius: 16, fontSize: 18, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', boxSizing: 'border-box' }

export default function ModoReparto({ domicilios, prep, fecha, nombre, totalAPagar, onSalir, onEnCamino, onCobrar, onEntregarSinCobro, onMarcarPreparado }) {
  const [ruta, setRuta] = useState({ paradas: [] })
  const [selId, setSelId] = useState(null)

  useEffect(() => {
    let vivo = true
    fetch(`/api/domicilios/ruta?fecha=${fecha}`).then(r => r.json()).then(r => { if (vivo && r.ok) setRuta(r) }).catch(() => {})
    return () => { vivo = false }
  }, [fecha, domicilios.length])

  const paradaDe = Object.fromEntries((ruta.paradas || []).map(p => [p.id, p]))
  const activos = domicilios
    .filter(d => ['pendiente', 'confirmado', 'en_camino'].includes(d.estado))
    .sort((a, b) => (paradaDe[a.id]?.orden ?? 999) - (paradaDe[b.id]?.orden ?? 999))
  const hechos = domicilios.filter(d => d.estado === 'entregado')
  const total = activos.length + hechos.length
  const siguiente = activos.find(d => d.estado === 'confirmado' || d.estado === 'en_camino')
  // Cuando la parada abierta ya quedó entregada o cancelada, se regresa sola a la lista.
  const abierta = selId ? domicilios.find(d => d.id === selId) : null
  const sel = abierta && abierta.estado !== 'entregado' && abierta.estado !== 'cancelado' ? abierta : null

  const hora = (d) => d.hora_exacta ? minutosATexto(parseInt(d.hora_exacta.slice(0, 2), 10) * 60 + parseInt(d.hora_exacta.slice(3, 5), 10)) : (d.horario || '')
  const telefono = (d) => (d.celular_contacto || d.clientes?.telefono || '').replace(/\D/g, '')
  const navegar = (d) => {
    const destino = d.lat != null && d.lng != null ? `${d.lat},${d.lng}` : encodeURIComponent(`${d.direccion}, ${d.colonia}, Hermosillo, Sonora`)
    return `https://maps.apple.com/?daddr=${destino}&dirflg=d`
  }
  const bolsas = (d) => bolsasPorEntrega(prep[d.id]?.items)
  const piezas = (d) => (prep[d.id]?.items || []).reduce((s, i) => s + (i.cantidad || 1), 0)
  const fragiles = (d) => (prep[d.id]?.items || []).filter(i => i.fragil).reduce((s, i) => s + (i.cantidad || 1), 0)

  const chip = (txt, color, fondo) => <span style={{ background: fondo, color, fontSize: 14, fontWeight: 700, padding: '5px 12px', borderRadius: 999, whiteSpace: 'nowrap' }}>{txt}</span>
  const chipsBolsa = (d) => bolsas(d).map(b => b.bolsa
    ? <span key={b.fecha}>{chip(`${b.bolsa.icon} Bolsa ${b.bolsa.label.toLowerCase()}`, b.bolsa.color, b.bolsa.fondo)}</span>
    : <span key={b.fecha}>{chip('Sin tipo de bolsa', 'var(--w50)', 'var(--w05)')}</span>)

  const marco = { position: 'fixed', inset: 0, zIndex: 900, background: 'var(--sup, #fffaf3)', overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: 'calc(16px + env(safe-area-inset-top)) 14px calc(40px + env(safe-area-inset-bottom))', boxSizing: 'border-box' }

  // ───────────── Pantalla 2: una parada ─────────────
  if (sel) {
    const d = sel
    const est = ESTADO[d.estado] || ESTADO.pendiente
    const deber = totalAPagar(d)
    const p = paradaDe[d.id]
    const tel = telefono(d)
    const sinPreparar = d.estado === 'confirmado' && prep[d.id] && !prep[d.id].preparado
    const anticipadoExterno = d.es_externo && d.forma_pago_ext === 'anticipado'
    return (
      <div style={marco}>
        <button onClick={() => setSelId(null)} style={{ ...grande, minHeight: 52, width: '100%', justifyContent: 'flex-start', background: 'var(--w05)', border: '1px solid var(--w10)', color: 'var(--tinta)', fontSize: 17, padding: '0 16px', marginBottom: 14 }}>← Paradas</button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
          {chip(est.txt, est.color, est.fondo)}
          {d.es_externo && chip('🚲 Externo', 'var(--ambar)', 'rgba(251,191,36,0.2)')}
        </div>
        <div style={{ fontSize: 30, fontWeight: 900, color: 'var(--tinta)', lineHeight: 1.15 }}>{nombre(d)}</div>
        <div style={{ fontSize: 19, color: 'var(--w60)', marginTop: 6, lineHeight: 1.35 }}>📍 {d.direccion}, Col. {d.colonia}</div>
        {d.entre_calles && <div style={{ fontSize: 16, color: 'var(--w50)', marginTop: 2 }}>Entre {d.entre_calles}</div>}
        <div style={{ fontSize: 18, color: 'var(--tinta)', marginTop: 8, fontWeight: 600 }}>
          🕐 {hora(d)}{p ? ` · llegas ${minutosATexto(p.llegadaMin)}` : ''}{p?.tarde ? ' · ⚠️ vas tarde' : ''}
        </div>
        {(d.recibe_nombre || d.instrucciones_acceso || d.referencias) && (
          <div style={{ marginTop: 10, background: 'var(--w04)', border: '1px solid var(--w08)', borderRadius: 14, padding: '10px 14px', fontSize: 16, color: 'var(--tinta)', lineHeight: 1.4 }}>
            {d.recibe_nombre && <div>👤 Recibe: <b>{d.recibe_nombre}</b></div>}
            {d.instrucciones_acceso && <div>🔑 {d.instrucciones_acceso}</div>}
            {d.referencias && <div>📝 {d.referencias}</div>}
          </div>
        )}

        <div style={{ marginTop: 14, background: 'rgba(245,158,11,0.14)', borderRadius: 18, padding: '14px 16px' }}>
          <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.12em', color: 'var(--ambar)' }}>LLEVAS</div>
          {bolsas(d).length === 0 && <div style={{ fontSize: 18, color: 'var(--w50)', marginTop: 4 }}>Sin piezas de estado de cuenta</div>}
          {bolsas(d).map(b => (
            <div key={b.fecha} style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
              <div style={{ fontSize: 40, lineHeight: 1 }}>{b.bolsa ? b.bolsa.icon : '❔'}</div>
              <div>
                <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--tinta)', lineHeight: 1.1 }}>{b.bolsa ? `Bolsa ${b.bolsa.label.toLowerCase()}` : 'Sin tipo de bolsa'}</div>
                <div style={{ fontSize: 14, color: 'var(--w60)' }}>Entrega del {fechaCorta(b.fecha)}{b.bolsa ? ` · ${b.bolsa.sub}` : ''}</div>
              </div>
            </div>
          ))}
          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--tinta)', marginTop: 10 }}>
            {piezas(d)} pieza{piezas(d) === 1 ? '' : 's'}{fragiles(d) > 0 ? ` · ⚠️ ${fragiles(d)} frágil${fragiles(d) === 1 ? '' : 'es'}` : ''}
          </div>
          {sinPreparar && <div style={{ fontSize: 16, color: 'var(--rojo-t)', fontWeight: 700, marginTop: 6 }}>⚠️ Aún no está marcado como preparado</div>}
        </div>

        <div style={{ marginTop: 12, background: deber > 0 ? 'rgba(251,191,36,0.16)' : 'rgba(74,222,128,0.16)', borderRadius: 18, padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--tinta)' }}>{d.total == null ? 'Costo sin confirmar' : deber > 0 ? 'Por cobrar' : 'Ya pagado'}</div>
          {d.total != null && deber > 0 && <div style={{ fontSize: 36, fontWeight: 900, color: 'var(--tinta)' }}>{fmt(deber)}</div>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
          {tel
            ? <a href={`tel:+52${tel.slice(-10)}`} style={{ ...grande, background: 'var(--w05)', border: '1px solid var(--w15)', color: 'var(--tinta)' }}>📞 Llamar</a>
            : <div style={{ ...grande, background: 'var(--w03)', border: '1px dashed var(--w15)', color: 'var(--w40)', cursor: 'default' }}>Sin teléfono</div>}
          <a href={navegar(d)} target="_blank" rel="noreferrer" style={{ ...grande, background: 'var(--w05)', border: '1px solid var(--w15)', color: 'var(--tinta)' }}>🧭 Navegar</a>
        </div>

        {d.estado === 'pendiente' && (
          <div style={{ marginTop: 16, ...grande, background: 'rgba(251,191,36,0.18)', color: 'var(--ambar)', fontSize: 16, cursor: 'default', textAlign: 'center', padding: 12 }}>Falta confirmar el costo de envío. Se hace desde la oficina.</div>
        )}
        {d.estado === 'confirmado' && (
          <button onClick={() => onEnCamino(d.id)} style={{ ...grande, width: '100%', minHeight: 84, marginTop: 16, background: '#14532d', border: '1px solid rgba(74,222,128,0.4)', color: '#fff', fontSize: 22 }}>🚚 Marcar en camino</button>
        )}
        {d.estado === 'en_camino' && (
          <button onClick={() => (anticipadoExterno ? onEntregarSinCobro(d.id) : onCobrar(d))}
            style={{ ...grande, width: '100%', minHeight: 84, marginTop: 16, background: '#14532d', border: '1px solid rgba(74,222,128,0.4)', color: '#fff', fontSize: 22 }}>
            {anticipadoExterno || deber === 0 ? '✅ Entregar' : `💵 Cobrar ${fmt(deber)} y entregar`}
          </button>
        )}

        <details style={{ marginTop: 18 }}>
          <summary style={{ fontSize: 17, fontWeight: 700, color: 'var(--w60)', padding: '12px 0', cursor: 'pointer' }}>Ver piezas y detalles</summary>
          {prep[d.id] && <PrepararDomicilio preparado={!!prep[d.id].preparado} items={prep[d.id].items} onMarcar={(v) => onMarcarPreparado(d.id, v)} />}
          {d.notas && <div style={{ fontSize: 15, color: 'var(--w60)', marginTop: 8 }}>📝 {d.notas}</div>}
        </details>
      </div>
    )
  }

  // ───────────── Pantalla 1: paradas ─────────────
  const hecho = hechos.length
  return (
    <div style={marco}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div style={{ fontSize: 26, fontWeight: 900, color: 'var(--tinta)' }}>🚗 {total} parada{total === 1 ? '' : 's'}</div>
        <button onClick={onSalir} style={{ ...grande, minHeight: 48, padding: '0 16px', background: 'var(--w05)', border: '1px solid var(--w10)', color: 'var(--tinta)', fontSize: 16 }}>Salir</button>
      </div>
      <div style={{ fontSize: 16, color: 'var(--w60)', marginBottom: 8 }}>{hecho} entregada{hecho === 1 ? '' : 's'} · {activos.length} por hacer</div>
      <div style={{ height: 12, background: 'var(--w08)', borderRadius: 999, marginBottom: 16, overflow: 'hidden' }}>
        <div style={{ width: `${total ? Math.round((hecho / total) * 100) : 0}%`, height: '100%', background: 'var(--verde)' }} />
      </div>

      {total === 0 && <div style={{ textAlign: 'center', color: 'var(--w40)', fontSize: 18, padding: 40 }}>No hay domicilios para este día</div>}

      {activos.map(d => {
        const esSig = siguiente && d.id === siguiente.id
        const est = ESTADO[d.estado] || ESTADO.pendiente
        const deber = totalAPagar(d)
        return (
          <div key={d.id} onClick={() => setSelId(d.id)}
            style={{ background: 'var(--w03)', border: esSig ? '3px solid var(--verde)' : '1px solid var(--w10)', borderRadius: 20, padding: 16, marginBottom: 12, cursor: 'pointer' }}>
            {esSig && <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.12em', color: 'var(--verde)', marginBottom: 4 }}>SIGUIENTE</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--tinta)', lineHeight: 1.15 }}>{nombre(d)}</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--tinta)', whiteSpace: 'nowrap' }}>{hora(d).split(' - ')[0]}</div>
            </div>
            <div style={{ fontSize: 17, color: 'var(--w60)', marginTop: 4 }}>{d.direccion}, {d.colonia}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
              {chip(est.txt, est.color, est.fondo)}
              {chipsBolsa(d)}
              {piezas(d) > 0 && chip(`${piezas(d)} pza${piezas(d) === 1 ? '' : 's'}`, 'var(--w60)', 'var(--w05)')}
              {d.total != null && deber > 0 && chip(fmt(deber), 'var(--tinta)', 'rgba(251,191,36,0.2)')}
            </div>
            {esSig && <div style={{ ...grande, marginTop: 12, background: '#14532d', color: '#fff', fontSize: 19 }}>Abrir parada</div>}
          </div>
        )
      })}

      {hechos.length > 0 && (
        <>
          <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: '0.1em', color: 'var(--w40)', margin: '20px 0 8px' }}>YA ENTREGADAS</div>
          {hechos.map(d => (
            <div key={d.id} style={{ background: 'var(--w03)', border: '1px solid var(--w08)', borderRadius: 16, padding: '12px 16px', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', opacity: 0.65 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--tinta)' }}>{nombre(d)}</div>
              {chip('✅ Entregado', 'var(--verde)', 'rgba(74,222,128,0.18)')}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
