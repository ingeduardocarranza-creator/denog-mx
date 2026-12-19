'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import { clay } from '../../lib/theme/colors'
import { dibujarEtiqueta, generarPdfEtiquetas, generarPngsEtiquetas, compartirPdf, compartirArchivos, limpiarNombre } from '../../lib/etiquetas/etiquetaBolsa'

// Ventana para imprimir las etiquetas de las bolsas de una entrega en la
// térmica (JADENS + app Shipping Printer en el iPhone).
//
// Paso 1: escoger clientes y cuántas etiquetas lleva cada uno.
// Paso 2: "Generar PDF" arma un PDF con una página por etiqueta.
// Paso 3: "Enviar a la impresora" abre Compartir del iPhone → Shipping Printer.
// Son dos toques separados a propósito: Safari sólo deja abrir Compartir
// justo después de un toque, no al terminar un proceso que tardó.

const FILTROS = [
  { key: 'conArticulos', label: 'Con artículos' },
  { key: 'empacados', label: 'Empacados' },
  { key: 'todos', label: 'Todos' },
  { key: 'ninguno', label: 'Ninguno' },
]

function Vista({ nombre }) {
  const ref = useRef(null)
  useEffect(() => {
    let vivo = true
    const t = setTimeout(() => {
      if (vivo && ref.current) dibujarEtiqueta(nombre, { canvas: ref.current }).catch(() => {})
    }, 150)
    return () => { vivo = false; clearTimeout(t) }
  }, [nombre])
  return (
    <div style={{ background: '#f7c8d6', borderRadius: 10, padding: 6, display: 'inline-block', boxShadow: '0 4px 14px rgba(0,0,0,0.12)' }}>
      <canvas ref={ref} style={{ width: 180, height: 101, display: 'block', mixBlendMode: 'multiply', borderRadius: 4 }} />
    </div>
  )
}

export default function EtiquetasBolsa({ clientes, nombreEntrega, onCerrar }) {
  const tieneArticulos = (c) => c.items.length + c.fragilItems.length > 0
  const copiasIniciales = (c) => (tieneArticulos(c) ? 1 + (c.fragilItems.length > 0 ? 1 : 0) : 0)

  // copias[cliente_id] = número de etiquetas (0 = no se imprime)
  const [copias, setCopias] = useState(() => Object.fromEntries(clientes.map(c => [c.cliente_id, copiasIniciales(c)])))
  const [busca, setBusca] = useState('')
  const [vista, setVista] = useState(() => clientes.find(tieneArticulos)?.nombre || 'Cliente')
  const [estado, setEstado] = useState({ fase: 'escoger' }) // escoger | generando | listo | error
  const pdfRef = useRef(null)
  const pngsRef = useRef(null)
  const [verAyuda, setVerAyuda] = useState(false)

  const filtrar = (key) => {
    setCopias(Object.fromEntries(clientes.map(c => {
      if (key === 'ninguno') return [c.cliente_id, 0]
      if (key === 'todos') return [c.cliente_id, Math.max(1, copiasIniciales(c))]
      if (key === 'empacados') return [c.cliente_id, c.status === 'empacado' ? Math.max(1, copiasIniciales(c)) : 0]
      return [c.cliente_id, copiasIniciales(c)]
    })))
    invalidar()
  }
  const cambiar = (id, delta) => {
    setCopias(prev => ({ ...prev, [id]: Math.max(0, Math.min(9, (prev[id] || 0) + delta)) }))
    invalidar()
  }
  const invalidar = () => { pdfRef.current = null; pngsRef.current = null; setEstado({ fase: 'escoger' }) }

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return clientes
    return clientes.filter(c => c.nombre.toLowerCase().includes(q) || (c.telefono || '').includes(q))
  }, [clientes, busca])

  const nombres = useMemo(() => clientes.flatMap(c => Array(copias[c.cliente_id] || 0).fill(limpiarNombre(c.nombre))), [clientes, copias])
  const nClientes = clientes.filter(c => (copias[c.cliente_id] || 0) > 0).length

  const generar = async () => {
    if (nombres.length === 0) return
    setEstado({ fase: 'generando', hechas: 0 })
    try {
      const blob = await generarPdfEtiquetas(nombres, { onProgreso: (hechas) => setEstado({ fase: 'generando', hechas: Math.floor(hechas / 2) }) })
      pdfRef.current = blob
      pngsRef.current = await generarPngsEtiquetas(nombres, { onProgreso: (hechas) => setEstado({ fase: 'generando', hechas: Math.floor((nombres.length + hechas) / 2) }) })
      setEstado({ fase: 'listo' })
    } catch (e) {
      setEstado({ fase: 'error', error: e?.message || 'No se pudo generar el PDF' })
    }
  }

  const archivo = `etiquetas-${(nombreEntrega || 'entrega').toLowerCase().replace(/[^a-z0-9áéíóúñ]+/gi, '-').replace(/^-|-$/g, '')}.pdf`
  const enviar = async () => {
    if (!pdfRef.current) return
    const r = await compartirPdf(pdfRef.current, archivo)
    if (r === 'descargado') setEstado({ fase: 'listo', nota: 'Se descargó el PDF. Ábrelo y compártelo a Shipping Printer.' })
  }
  const enviarImagenes = async () => {
    if (!pngsRef.current) return
    const r = await compartirArchivos(pngsRef.current)
    if (r === 'descargado') setEstado({ fase: 'listo', nota: 'Se descargaron las imágenes.' })
  }

  const btn = (activo) => ({
    border: '1px solid var(--w14)', background: activo ? clay[500] : 'var(--w05)', color: activo ? '#fff' : 'var(--tinta)',
    borderRadius: 999, padding: '7px 13px', fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none',
  })

  return (
    <div onClick={onCerrar} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()}
        style={{ background: 'var(--sup-modal)', color: 'var(--tinta)', width: '100%', maxWidth: 560, maxHeight: '92vh', borderRadius: '20px 20px 0 0', display: 'flex', flexDirection: 'column', boxShadow: 'var(--sombra)', margin: '0 auto' }}>

        {/* Encabezado */}
        <div style={{ padding: '16px 18px 10px', borderBottom: '1px solid var(--w08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>🏷️ Etiquetas para bolsas</div>
              <div style={{ fontSize: 13, color: 'var(--w55)' }}>{nombreEntrega} · 57 × 32 mm</div>
            </div>
            <button onClick={onCerrar} aria-label="Cerrar" style={{ border: 'none', background: 'var(--w05)', borderRadius: 999, width: 36, height: 36, fontSize: 18, cursor: 'pointer', color: 'var(--tinta)' }}>✕</button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
            <Vista nombre={vista} />
          </div>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginTop: 10, paddingBottom: 2 }}>
            {FILTROS.map(f => <button key={f.key} onClick={() => filtrar(f.key)} style={btn(false)}>{f.label}</button>)}
          </div>
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente…"
            style={{ marginTop: 10, width: '100%', boxSizing: 'border-box', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--w14)', background: 'var(--w05)', color: 'var(--tinta)', fontSize: 16 }} />
        </div>

        {/* Lista de clientes */}
        <div style={{ overflowY: 'auto', padding: '6px 10px', flex: 1, WebkitOverflowScrolling: 'touch' }}>
          {visibles.map(c => {
            const n = copias[c.cliente_id] || 0
            return (
              <div key={c.cliente_id} onClick={() => setVista(c.nombre)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 8px', borderBottom: '1px solid var(--w06, rgba(0,0,0,0.05))', opacity: n > 0 ? 1 : 0.5 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.nombre}</div>
                  <div style={{ fontSize: 12, color: 'var(--w50)' }}>
                    {c.status === 'empacado' ? '✅ Empacado' : c.status === 'entregado' ? '🚚 Entregado' : c.status === 'sin_llegar' ? '❌ Sin llegar' : '⏳ Por empacar'}
                    {c.fragilItems.length > 0 ? ' · ⚠️ con frágiles' : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={e => e.stopPropagation()}>
                  <button onClick={() => cambiar(c.cliente_id, -1)} disabled={n === 0} aria-label="Menos"
                    style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid var(--w14)', background: 'var(--w05)', fontSize: 20, fontWeight: 800, color: 'var(--tinta)', cursor: 'pointer' }}>−</button>
                  <div style={{ minWidth: 26, textAlign: 'center', fontSize: 18, fontWeight: 900 }}>{n}</div>
                  <button onClick={() => cambiar(c.cliente_id, +1)} aria-label="Más"
                    style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid var(--w14)', background: 'var(--w05)', fontSize: 20, fontWeight: 800, color: 'var(--tinta)', cursor: 'pointer' }}>+</button>
                </div>
              </div>
            )
          })}
          {visibles.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: 'var(--w45)' }}>Nadie con ese nombre.</div>}
        </div>

        {/* Acciones */}
        <div style={{ padding: '12px 16px calc(14px + env(safe-area-inset-bottom))', borderTop: '1px solid var(--w08)', maxHeight: '45vh', overflowY: 'auto' }}>
          {estado.fase === 'error' && <div style={{ color: 'var(--rojo)', fontSize: 14, fontWeight: 700, marginBottom: 8 }}>⚠️ {estado.error}</div>}
          {estado.nota && <div style={{ color: 'var(--w60)', fontSize: 13, marginBottom: 8 }}>{estado.nota}</div>}
          {estado.fase === 'listo' ? (
            <button onClick={enviar}
              style={{ width: '100%', padding: '15px 16px', borderRadius: 14, border: 'none', background: 'var(--verde)', color: '#fff', fontSize: 17, fontWeight: 800, cursor: 'pointer' }}>
              🖨️ Imprimir {nombres.length} etiqueta{nombres.length === 1 ? '' : 's'} (PDF)
            </button>
          ) : null}
          {estado.fase === 'listo' ? (
            <button onClick={enviarImagenes}
              style={{ width: '100%', marginTop: 8, padding: '12px 16px', borderRadius: 14, border: '1px solid var(--w14)', background: 'var(--w05)', color: 'var(--tinta)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
              🖼️ Mejor como fotos
            </button>
          ) : (
            <button onClick={generar} disabled={nombres.length === 0 || estado.fase === 'generando'}
              style={{ width: '100%', padding: '15px 16px', borderRadius: 14, border: 'none', background: nombres.length === 0 ? 'var(--gris)' : clay[500], color: '#fff', fontSize: 17, fontWeight: 800, cursor: nombres.length === 0 ? 'default' : 'pointer' }}>
              {estado.fase === 'generando'
                ? `Preparando… ${estado.hechas || 0} de ${nombres.length}`
                : `Generar PDF · ${nombres.length} etiqueta${nombres.length === 1 ? '' : 's'} (${nClientes} cliente${nClientes === 1 ? '' : 's'})`}
            </button>
          )}
          <div style={{ fontSize: 12, color: 'var(--w50)', marginTop: 8, textAlign: 'center' }}>
            Los clientes con frágiles llevan 2 etiquetas (bolsa + frágil).{' '}
            <button onClick={() => setVerAyuda(v => !v)} style={{ border: 'none', background: 'none', color: clay[500], fontWeight: 700, fontSize: 12, padding: 0, cursor: 'pointer', textDecoration: 'underline' }}>
              {verAyuda ? 'Ocultar ayuda' : 'Cómo configurar Shipping Printer'}
            </button>
          </div>
          {verAyuda && (
            <div style={{ fontSize: 13, color: 'var(--w70)', marginTop: 8, background: 'var(--w05)', borderRadius: 12, padding: '10px 12px', lineHeight: 1.45 }}>
              Una sola vez, en Shipping Printer → <b>Print</b> (ajustes de impresión):<br />
              • <b>Paper width: 57</b> y <b>Paper height: 32</b> (vienen en 100 × 150).<br />
              • <b>Density</b>: 6 ya sale bien; súbela a 8–10 solo si el negro se ve disparejo.<br />
              • <b>Automatic scale image</b> puede quedarse prendido: la etiqueta ya mide justo 57 × 32 mm, así que no se agranda ni se corta.<br />
              Si te pide recortar, el recuadro ya toma la etiqueta completa: solo pasa con la flecha → sin mover nada.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
