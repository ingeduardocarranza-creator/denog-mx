'use client'
import { useState } from 'react'
import { bolsaDe } from '../../../lib/domicilios/bolsas'

// Preparación de un domicilio dentro de su tarjeta. Quien empaca ve primero un
// resumen corto (estado, piezas, bolsa de cada entrega y avisos) y, si quiere,
// abre la lista de piezas por entrega. El admin solo agenda.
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

const pildora = (bg, color) => ({ background: bg, color, fontSize: 13, fontWeight: 700, padding: '4px 11px', borderRadius: 999, whiteSpace: 'nowrap' })

// Una pieza: foto (solo si hay), nombre y, solo cuando aplica, sus avisos.
function Fila({ it }) {
  const n = it.cantidad || 1
  const [fotoFalla, setFotoFalla] = useState(false)   // si la foto no carga, no deja un cuadro vacío
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: '1px solid var(--w06)' }}>
      {it.foto && !fotoFalla && (
        <div style={{ position: 'relative', flex: 'none', width: 56, height: 56, borderRadius: 12, overflow: 'hidden', background: 'var(--w05)' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.foto} alt="" onError={() => setFotoFalla(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15.5, fontWeight: 600, color: 'var(--tinta)', lineHeight: 1.3 }}>
          {n > 1 && <span style={{ color: 'var(--marca-t)', fontWeight: 800 }}>{n}× </span>}{it.nombre}
        </div>
        {(it.fragil || !it.empacado) && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {it.fragil && <span style={pildora('rgba(251,191,36,0.2)', 'var(--ambar-t)')}>⚠ Frágil</span>}
            {!it.empacado && <span style={pildora('rgba(248,113,113,0.15)', 'var(--rojo-t)')}>Falta empacar</span>}
          </div>
        )}
      </div>
    </div>
  )
}

export default function PrepararDomicilio({ preparado, items, onMarcar }) {
  const [abierto, setAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  if (!items) return null
  const piezas = piezasDe(items)
  const fragiles = piezasDe(items.filter(i => i.fragil))
  const sinEmpacar = piezasDe(items.filter(i => !i.empacado))
  const grupos = agrupar(items)
  const conFecha = grupos.filter(g => g.fecha)

  const marcar = async (v) => {
    setGuardando(true)
    try { await onMarcar(v) } finally { setGuardando(false) }
  }

  const colorBorde = preparado ? 'rgba(74,222,128,0.4)' : 'rgba(251,191,36,0.45)'
  const colorFondo = preparado ? 'rgba(74,222,128,0.07)' : 'rgba(251,191,36,0.07)'

  return (
    <div style={{ border: `1px solid ${colorBorde}`, background: colorFondo, borderRadius: 14, padding: 14, marginBottom: 10 }}>

      {/* Resumen: estado, piezas, bolsa de cada entrega y avisos */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontSize: 16, fontWeight: 800, color: preparado ? 'var(--verde)' : 'var(--ambar)' }}>
          {preparado ? '✓ Preparado' : '⏳ Por preparar'}
        </span>
        <button type="button" onClick={() => setAbierto(a => !a)}
          style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: '1px solid var(--w15)', background: 'var(--w04)', color: 'var(--tinta)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          {abierto ? 'Ocultar piezas ▴' : 'Ver piezas ▾'}
        </button>
      </div>

      <div style={{ fontSize: 15, color: 'var(--tinta)', marginTop: 8 }}>
        <b>{plural(piezas, 'pieza', 'piezas')}</b>{grupos.length > 1 ? ` en ${grupos.length} entregas` : ''}
      </div>

      {conFecha.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          {conFecha.map(g => {
            const t = bolsaDe(g.items)
            return t
              ? <span key={g.k} style={pildora(t.fondo, t.color)}>{diaMes(g.fecha)} · {t.icon} {t.label}</span>
              : <span key={g.k} style={pildora('var(--w05)', 'var(--w50)')}>{diaMes(g.fecha)} · sin bolsa</span>
          })}
        </div>
      )}

      {(fragiles > 0 || (!preparado && sinEmpacar > 0)) && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8, fontSize: 14, fontWeight: 700 }}>
          {fragiles > 0 && <span style={{ color: 'var(--ambar-t)' }}>⚠ {plural(fragiles, 'frágil', 'frágiles')}</span>}
          {!preparado && sinEmpacar > 0 && <span style={{ color: 'var(--rojo-t)' }}>{sinEmpacar} sin empacar</span>}
        </div>
      )}

      {/* Lista por entrega */}
      {abierto && (
        <div style={{ marginTop: 12 }}>
          {items.length === 0 && <div style={{ color: 'var(--w40)', fontSize: 14, padding: '6px 0' }}>Este domicilio no tiene piezas por preparar.</div>}
          {grupos.map(g => {
            const ordenados = [...g.items.filter(i => i.fragil), ...g.items.filter(i => !i.fragil)]
            const sin = piezasDe(g.items.filter(i => !i.empacado))
            const t = g.fecha ? bolsaDe(g.items) : null
            return (
              <div key={g.k} style={{ background: 'var(--sup, #fffaf3)', border: '1px solid var(--w10)', borderRadius: 14, padding: '12px 14px', marginTop: 10 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--tinta)' }}>{g.titulo}</span>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: sin > 0 ? 'var(--rojo-t)' : 'var(--verde)' }}>
                    {plural(piezasDe(g.items), 'pieza', 'piezas')} · {sin > 0 ? `${sin} sin empacar` : '✓ empacado'}
                  </span>
                </div>
                {g.fecha && (
                  t ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, padding: '10px 12px', borderRadius: 12, background: t.fondo }}>
                      <span style={{ fontSize: 30, lineHeight: 1 }}>{t.icon}</span>
                      <div>
                        <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--tinta)', lineHeight: 1.15 }}>Bolsa {t.label.toLowerCase()}</div>
                        <div style={{ fontSize: 13, color: 'var(--w60)' }}>{t.sub}</div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ marginTop: 10, fontSize: 13.5, color: 'var(--w50)' }}>❔ Sin tipo de bolsa (se elige en Empacado)</div>
                  )
                )}
                <div style={{ marginTop: 6 }}>
                  {ordenados.map(it => <Fila key={it.clave} it={it} />)}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <button type="button" disabled={guardando} onClick={() => marcar(!preparado)}
        style={{ width: '100%', minHeight: 52, marginTop: 12, borderRadius: 12, cursor: 'pointer', fontSize: 16, fontWeight: 800, opacity: guardando ? 0.6 : 1,
          border: preparado ? '1px solid var(--w10)' : '1px solid rgba(74,222,128,0.5)',
          background: preparado ? 'var(--w04)' : 'rgba(74,222,128,0.2)', color: preparado ? 'var(--w50)' : 'var(--verde)' }}>
        {guardando ? 'Guardando…' : preparado ? 'Deshacer: volver a "Por preparar"' : '✓ Marcar como preparado'}
      </button>
    </div>
  )
}
