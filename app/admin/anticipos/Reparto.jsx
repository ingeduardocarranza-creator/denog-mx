'use client'
import { createContext, useContext, useState } from 'react'
import ProductoFoto from '@/app/components/pos/ProductoFoto'
import { fmt, input } from './piezas'

// Una sola transferencia puede traer dinero del pedido y de los apartados.
// Aquí se reparte en un paso, para que el sobrante no se quede "a favor" en la
// entrega mientras el apartado sigue debiendo (caso real, 30 dic 2026).
//
// El contexto da: destinosDe(clienteId) → [{ clave, tipo, titulo, sub, saldo }]
//                 onRepartir(cuerpo), onPasar(cuerpo)
export const RepartoCtx = createContext({ destinosDe: () => [], tienePedido: () => false })
export const useReparto = () => useContext(RepartoCtx)

const r2 = (n) => Math.round(n * 100) / 100

// Primero se cubre el pedido y luego los apartados, del más viejo al más nuevo.
function repartirSolo(total, destinos) {
  let queda = total
  const m = {}
  for (const d of destinos) { const usar = r2(Math.min(queda, d.saldo)); m[d.clave] = usar > 0 ? String(usar) : ''; queda = r2(queda - usar) }
  return m
}

export function Reparto({ aceptaSobra, total, destinos, guardando, onAplicar, onDescartar }) {
  const [aMano, setAMano] = useState(null) // null = reparto automático
  const montos = aMano || repartirSolo(total, destinos)
  const suma = r2(destinos.reduce((s, d) => s + (Number(montos[d.clave]) || 0), 0))
  const resta = r2(total - suma)
  const pasado = destinos.some(d => (Number(montos[d.clave]) || 0) > d.saldo + 0.01)
  // Sólo cuando ya no debe nada más se permite dejar dinero a favor, y se dice.
  const sobra = aceptaSobra && resta > 0.01 && destinos.every(d => Math.abs((Number(montos[d.clave]) || 0) - d.saldo) < 0.01)
  const cuadra = (Math.abs(resta) < 0.01 || sobra) && !pasado && total > 0

  return (
    <div style={{ marginTop: 10, border: '1px solid var(--verde-borde)', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 11px', background: 'var(--verde-suave)' }}>
        <span style={{ color: 'var(--verde)', fontSize: 11.5, fontWeight: 800 }}>Repartir {fmt(total)}</span>
        {aMano && <button onClick={() => setAMano(null)} style={{ background: 'none', border: 'none', color: 'var(--w60)', fontSize: 11, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>Volver al automático</button>}
      </div>
      {destinos.map(d => (
        <div key={d.clave} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 11px', borderTop: '1px solid var(--w06)' }}>
          {d.tipo === 'pedido'
            ? <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--w05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, flexShrink: 0 }}>📦</span>
            : <ProductoFoto imagenUrl={d.imagen_url} categoria={d.categoria} size={34} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: 'var(--tinta)', fontSize: 11.5, fontWeight: 700, lineHeight: 1.25 }}>{d.titulo}</div>
            <div style={{ color: 'var(--w60)', fontSize: 10.5, marginTop: 1 }}>
              Debe {fmt(d.saldo)}{Math.abs((Number(montos[d.clave]) || 0) - d.saldo) < 0.01 && <b style={{ color: 'var(--verde)' }}> · queda pagado</b>}
            </div>
          </div>
          <div style={{ position: 'relative', width: 88, flexShrink: 0 }}>
            <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--w60)', fontSize: 12, fontWeight: 700 }}>$</span>
            <input type="number" aria-label={`Monto para ${d.titulo}`} placeholder="0" value={montos[d.clave] || ''}
              onChange={e => setAMano({ ...montos, [d.clave]: e.target.value })}
              style={{ ...input, width: '100%', height: 33, padding: '0 8px 0 20px', fontSize: 12.5, fontWeight: 700 }} />
          </div>
        </div>
      ))}
      <div style={{ padding: '9px 11px 11px', borderTop: '1px solid var(--w06)' }}>
        <div role="status" style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 8, color: sobra ? 'var(--azul)' : cuadra ? 'var(--verde)' : 'var(--ambar)' }}>
          {pasado ? 'Un monto pasa de lo que se debe'
            : sobra ? `Ya no debe nada más. Sobran ${fmt(resta)}, quedan a su favor`
            : cuadra ? '✓ Todo repartido, no sobra nada'
            : resta > 0 ? `Faltan ${fmt(resta)} por repartir` : `Te pasaste ${fmt(-resta)}`}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-liquidar" style={{ flex: 1 }} disabled={!cuadra || guardando}
            onClick={() => onAplicar(destinos.map(d => ({ ...d, monto: Number(montos[d.clave]) || 0 })).filter(d => d.monto > 0), sobra ? resta : 0)}>
            {guardando ? '…' : sobra ? `Aplicar y dejar ${fmt(resta)} a favor` : 'Aplicar todo junto'}
          </button>
          <button className="btn btn-neutro" onClick={onDescartar}>No era</button>
        </div>
      </div>
    </div>
  )
}

// Para lo que ya quedó suelto: el cliente tiene dinero a favor en la entrega y
// debe un apartado. Se pasa de aquí, sin ir a la otra sección.
export function PasarAFavor({ r, entregaId }) {
  const { destinosDe, onPasar } = useReparto()
  const [guardando, setGuardando] = useState(false)
  const apartados = destinosDe(r.cliente_id).filter(d => d.tipo === 'apartado')
  if (r.saldo > -0.5 || !apartados.length) return null
  const m = repartirSolo(-r.saldo, apartados)
  const partes = apartados.map(d => ({ ...d, monto: Number(m[d.clave]) || 0 })).filter(d => d.monto > 0)
  const total = partes.reduce((s, d) => s + d.monto, 0)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 11, flexWrap: 'wrap', padding: '11px 15px', borderTop: '1px solid var(--azul-borde)', background: 'var(--azul-suave)' }}>
      <ProductoFoto imagenUrl={partes[0].imagen_url} categoria={partes[0].categoria} size={38} />
      <div style={{ flex: '1 1 180px', minWidth: 0, fontSize: 12, color: 'var(--tinta)', lineHeight: 1.4 }}>
        <b>Tiene {fmt(-r.saldo)} a favor y debe un apartado</b>
        <div style={{ color: 'var(--w60)', fontSize: 11.5 }}>{partes.map(d => `${d.titulo} · debe ${fmt(d.saldo)}`).join(' / ')}</div>
      </div>
      <button className="btn btn-liquidar" disabled={guardando}
        onClick={async () => { setGuardando(true); await onPasar({ cliente_id: r.cliente_id, entrega_id: entregaId, partes: partes.map(({ apartado_id, monto }) => ({ apartado_id, monto })) }); setGuardando(false) }}>
        Pasar {fmt(total)} al apartado
      </button>
    </div>
  )
}
