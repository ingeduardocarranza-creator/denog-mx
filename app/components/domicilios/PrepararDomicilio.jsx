'use client'
import { useState } from 'react'
import { bolsaDe } from '../../../lib/domicilios/bolsas'

// Preparación de un domicilio dentro de su tarjeta, al estilo del punto de
// venta: un bloque por entrega con su bolsa, sus piezas y lo frágil. Sin avisos
// extra. El admin solo agenda.
// `items` vienen de /api/domicilios/carga; `onMarcar(true|false)` guarda.

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const diaMes = (f) => { if (!f) return ''; const [, m, d] = f.split('-').map(Number); return `${d} ${MESES[m - 1]}` }
const fechaLarga = (f) => { if (!f) return ''; const [y, m, d] = f.split('-').map(Number); return `${d} ${MESES[m - 1]} ${y}` }
const piezasDe = (arr) => arr.reduce((s, i) => s + (i.cantidad || 1), 0)
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

// Agrupa las piezas por entrega (la más antigua primero); lo que no viene de
// un estado de cuenta va en sus propios grupos al final.
function agrupar(items) {
  const mapa = new Map()
  for (const it of items) {
    const k = it.entrega_fecha ? `e:${it.entrega_fecha}` : it.origen === 'tienda' ? 'tienda' : it.origen === 'mercadito' ? 'mercadito' : 'sin'
    if (!mapa.has(k)) mapa.set(k, { k, fecha: it.entrega_fecha || null, items: [] })
    mapa.get(k).items.push(it)
  }
  const titulo = { tienda: 'Compras de la tienda', mercadito: 'Pedido del Mercadito', sin: 'Otras piezas' }
  return [...mapa.values()]
    .map(g => ({ ...g, titulo: g.fecha ? `Entrega del ${fechaLarga(g.fecha)}` : titulo[g.k] }))
    .sort((a, b) => (a.fecha && b.fecha ? a.fecha.localeCompare(b.fecha) : a.fecha ? -1 : b.fecha ? 1 : 0))
}

function Fila({ it }) {
  const n = it.cantidad || 1
  const [fotoFalla, setFotoFalla] = useState(false)   // si la foto no carga, no deja un cuadro vacío
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: '1px solid var(--w06)' }}>
      {it.foto && !fotoFalla && (
        <div style={{ flex: 'none', width: 52, height: 52, borderRadius: 10, overflow: 'hidden', background: 'var(--w05)' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.foto} alt="" onError={() => setFotoFalla(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0, fontSize: 15.5, fontWeight: 600, color: 'var(--tinta)', lineHeight: 1.3 }}>
        {it.nombre}
        {it.fragil && <span style={{ marginLeft: 8, fontSize: 12.5, fontWeight: 800, color: 'var(--ambar-t)' }}>⚠ Frágil</span>}
      </div>
      <div style={{ flex: 'none', fontSize: 16, fontWeight: 800, color: 'var(--tinta)' }}>×{n}</div>
    </div>
  )
}

export default function PrepararDomicilio({ preparado, items, onMarcar }) {
  const [guardando, setGuardando] = useState(false)
  if (!items) return null
  const grupos = agrupar(items)

  const marcar = async (v) => {
    setGuardando(true)
    try { await onMarcar(v) } finally { setGuardando(false) }
  }

  return (
    <div style={{ marginBottom: 10 }}>
      {items.length === 0 && <div style={{ color: 'var(--w40)', fontSize: 14, padding: '6px 0' }}>Este domicilio no tiene piezas por preparar.</div>}

      {grupos.map(g => {
        const ordenados = [...g.items.filter(i => i.fragil), ...g.items.filter(i => !i.fragil)]
        const t = g.fecha ? bolsaDe(g.items) : null
        const piezas = piezasDe(g.items)
        const fragiles = piezasDe(g.items.filter(i => i.fragil))
        return (
          <div key={g.k} style={{ background: 'var(--sup, #fffaf3)', border: '1px solid var(--w10)', borderRadius: 14, padding: '12px 14px', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--tinta)' }}>{g.fecha ? `Entrega del ${diaMes(g.fecha)}` : g.titulo}</span>
              {t && <span style={{ fontSize: 13.5, fontWeight: 700, padding: '4px 11px', borderRadius: 999, background: t.fondo, color: t.color }}>{t.icon} Bolsa {t.label.toLowerCase()}</span>}
            </div>
            <div style={{ fontSize: 14, color: 'var(--w60)', marginTop: 4 }}>
              {plural(piezas, 'pieza', 'piezas')}{fragiles > 0 && <span style={{ color: 'var(--ambar-t)', fontWeight: 700 }}> · ⚠ {plural(fragiles, 'frágil', 'frágiles')}</span>}
            </div>
            <div style={{ marginTop: 8 }}>
              {ordenados.map(it => <Fila key={it.clave} it={it} />)}
            </div>
          </div>
        )
      })}

      <button type="button" disabled={guardando} onClick={() => marcar(!preparado)}
        style={{ width: '100%', minHeight: 52, borderRadius: 12, cursor: 'pointer', fontSize: 16, fontWeight: 800, opacity: guardando ? 0.6 : 1,
          border: preparado ? '1px solid var(--w10)' : '1px solid rgba(74,222,128,0.5)',
          background: preparado ? 'var(--w04)' : 'rgba(74,222,128,0.2)', color: preparado ? 'var(--w50)' : 'var(--verde)' }}>
        {guardando ? 'Guardando…' : preparado ? '✓ Preparado · toca para deshacer' : '✓ Marcar como preparado'}
      </button>
    </div>
  )
}
