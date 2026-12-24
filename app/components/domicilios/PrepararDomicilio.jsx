'use client'
import { useState } from 'react'
import { bolsaDe } from '../../../lib/domicilios/bolsas'

// Preparación de un domicilio dentro de su tarjeta, al estilo del punto de
// venta: un bloque por entrega con su bolsa, el número de piezas y lo frágil bien
// visibles; al tocar la entrega se abren las piezas con sus fotos. El admin solo agenda.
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
    const k = it.entrega_fecha ? `e:${it.entrega_fecha}` : it.origen === 'tienda' ? 'tienda' : it.origen === 'mercadito' ? 'mercadito' : it.origen === 'apartado' ? 'apartado' : 'sin'
    if (!mapa.has(k)) mapa.set(k, { k, fecha: it.entrega_fecha || null, items: [] })
    mapa.get(k).items.push(it)
  }
  const titulo = { tienda: 'Compras de la tienda', mercadito: 'Pedido del Mercadito', apartado: 'Apartados de tienda', sin: 'Otras piezas' }
  return [...mapa.values()]
    .map(g => ({ ...g, titulo: g.fecha ? `Entrega del ${fechaLarga(g.fecha)}` : titulo[g.k] }))
    .sort((a, b) => (a.fecha && b.fecha ? a.fecha.localeCompare(b.fecha) : a.fecha ? -1 : b.fecha ? 1 : 0))
}

const pildora = (bg, color) => ({ background: bg, color, fontSize: 13, fontWeight: 800, padding: '3px 10px', borderRadius: 999, whiteSpace: 'nowrap' })

function Fila({ it }) {
  const n = it.cantidad || 1
  const [grande, setGrande] = useState(false)
  const [fotoFalla, setFotoFalla] = useState(false)   // si la foto no carga, no deja un cuadro vacío
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: '1px solid var(--w06)' }}>
      {it.foto && !fotoFalla && (
        <button type="button" onClick={() => setGrande(true)} aria-label="Ver foto grande"
          style={{ flex: 'none', width: 64, height: 64, borderRadius: 12, overflow: 'hidden', background: 'var(--w05)', border: 'none', padding: 0, cursor: 'zoom-in' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.foto} alt="" onError={() => setFotoFalla(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </button>
      )}
      {grande && (
        <div onClick={() => setGrande(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.88)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 16, cursor: 'zoom-out' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.foto} alt={it.nombre} style={{ maxWidth: '100%', maxHeight: '80vh', objectFit: 'contain', borderRadius: 14 }} />
          <div style={{ color: 'white', fontSize: 16, fontWeight: 700, marginTop: 12, textAlign: 'center' }}>{it.nombre}{(it.cantidad || 1) > 1 ? ` ×${it.cantidad}` : ''}</div>
          <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, marginTop: 6 }}>Toca para cerrar</div>
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0, fontSize: 15.5, fontWeight: 600, color: 'var(--tinta)', lineHeight: 1.3 }}>
        {it.nombre}
        {it.fragil && <div style={{ display: 'inline-block', marginTop: 6, fontSize: 14, fontWeight: 800, color: 'var(--ambar-t)', background: 'rgba(251,191,36,0.22)', border: '2px solid var(--ambar)', borderRadius: 8, padding: '3px 10px' }}>⚠ FRÁGIL</div>}
      </div>
      <div style={{ flex: 'none', minWidth: 46, textAlign: 'center', fontSize: 20, fontWeight: 900, padding: '6px 10px', borderRadius: 10,
        background: n > 1 ? 'var(--marca)' : 'var(--azul-suave)', color: n > 1 ? 'white' : 'var(--azul-t)', border: n > 1 ? '2px solid var(--marca)' : '2px solid var(--azul-borde)' }}>×{n}</div>
    </div>
  )
}

function Entrega({ g }) {
  const [abierta, setAbierta] = useState(false)
  const ordenados = [...g.items.filter(i => i.fragil), ...g.items.filter(i => !i.fragil)]
  const t = g.fecha ? bolsaDe(g.items) : null
  const piezas = piezasDe(g.items)
  const fragiles = piezasDe(g.items.filter(i => i.fragil))
  return (
    <div style={{ background: 'var(--sup, #fffaf3)', border: '1px solid var(--w10)', borderRadius: 14, marginBottom: 8, overflow: 'hidden' }}>
      <button type="button" onClick={() => setAbierta(a => !a)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        {/* Número de piezas, grande */}
        <div style={{ flex: 'none', width: 56, height: 56, borderRadius: 12, background: 'var(--w05)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 24, fontWeight: 900, lineHeight: 1, color: 'var(--tinta)' }}>{piezas}</span>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--w50)', marginTop: 1 }}>{piezas === 1 ? 'pieza' : 'piezas'}</span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--tinta)' }}>{g.fecha ? `Entrega del ${diaMes(g.fecha)}` : g.titulo}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            {t && <span style={pildora(t.fondo, t.color)}>{t.icon} {t.label}</span>}
            {fragiles > 0 && <span style={{ ...pildora('rgba(251,191,36,0.22)', 'var(--ambar-t)'), border: '2px solid var(--ambar)', borderRadius: 8 }}>⚠ {plural(fragiles, 'frágil', 'frágiles')}</span>}
          </div>
        </div>
        <span style={{ flex: 'none', fontSize: 22, color: 'var(--w40)' }}>{abierta ? '▴' : '▾'}</span>
      </button>
      {abierta && (
        <div style={{ padding: '0 14px 8px' }}>
          {ordenados.map(it => <Fila key={it.clave} it={it} />)}
        </div>
      )}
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
      {grupos.map(g => <Entrega key={g.k} g={g} />)}

      <button type="button" disabled={guardando} onClick={() => marcar(!preparado)}
        style={{ width: '100%', minHeight: 50, borderRadius: 12, cursor: 'pointer', fontSize: 16, fontWeight: 800, opacity: guardando ? 0.6 : 1,
          border: preparado ? '1px solid var(--w10)' : '1px solid rgba(74,222,128,0.5)',
          background: preparado ? 'var(--w04)' : 'rgba(74,222,128,0.2)', color: preparado ? 'var(--w50)' : 'var(--verde)' }}>
        {guardando ? 'Guardando…' : preparado ? '✓ Preparado · toca para deshacer' : '✓ Marcar como preparado'}
      </button>
    </div>
  )
}
