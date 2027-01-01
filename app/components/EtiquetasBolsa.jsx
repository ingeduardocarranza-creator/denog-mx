'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import { Check, ImageIcon, Minus, Plus, Printer, Truck } from 'lucide-react'
import { Caja, Sello } from './domicilios/Partes'
import { normalizar } from '../../lib/zonas'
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
  return <div className="em-vista"><canvas ref={ref} /></div>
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
    const q = normalizar(busca).trim()
    if (!q) return clientes
    return clientes.filter(c => normalizar(c.nombre).includes(q) || (c.telefono || '').includes(q))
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

  const n = nombres.length, varias = `${n} etiqueta${n === 1 ? '' : 's'}`
  return (
    <Caja titulo="Etiquetas para bolsas" onCerrar={onCerrar}>
      <p className="cj-su">{nombreEntrega}, 57 x 32 mm. Quien lleva frágiles sale con dos: una para la bolsa y otra para lo frágil.</p>
      <Vista nombre={vista} />
      <div className="ct-cats">
        {FILTROS.map(f => <button key={f.key} type="button" className="ct-cat" onClick={() => filtrar(f.key)}>{f.label}</button>)}
      </div>
      <input className="dm-tx" type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente" aria-label="Buscar cliente" />

      <div className="em-lista">
        {visibles.map(c => {
          const k = copias[c.cliente_id] || 0
          return (
            <div key={c.cliente_id} className={`em-et ${k ? '' : 'no'}`} onClick={() => setVista(c.nombre)}>
              <div className="dm-q">
                <b>{c.nombre}</b>
                <span className="dm-ses">
                  {c.status === 'empacado' ? <Sello tono="ok"><Check size={15} aria-hidden />Empacado</Sello> : c.status === 'entregado' ? <Sello tono="az"><Truck size={15} aria-hidden />Entregado</Sello> : c.status === 'nada' ? <Sello>Nada por empacar</Sello> : <Sello>Por empacar</Sello>}
                  {c.fragilItems.length > 0 && <Sello tono="ojo">Con frágiles</Sello>}
                </span>
              </div>
              <span className={`ct-paso ${k ? '' : 'ct-cero'}`} onClick={e => e.stopPropagation()}>
                <button type="button" aria-label={`Una etiqueta menos para ${c.nombre}`} disabled={k === 0} onClick={() => cambiar(c.cliente_id, -1)}><Minus size={19} aria-hidden /></button>
                <b>{k}</b>
                <button type="button" aria-label={`Una etiqueta más para ${c.nombre}`} onClick={() => cambiar(c.cliente_id, +1)}><Plus size={19} aria-hidden /></button>
              </span>
            </div>
          )
        })}
        {visibles.length === 0 && <p className="ct-nada">Nadie con ese nombre</p>}
      </div>

      {estado.fase === 'error' && <p className="em-avi ro" role="alert">{estado.error}</p>}
      {estado.nota && <p className="em-avi">{estado.nota}</p>}
      {estado.fase === 'listo' ? (
        <>
          <button type="button" className="pv-btn dm-g ve" onClick={enviar}><Printer size={22} aria-hidden />Imprimir {varias} (PDF)</button>
          <button type="button" className="pv-claro dm-g" onClick={enviarImagenes}><ImageIcon size={20} aria-hidden />Mejor como fotos</button>
        </>
      ) : (
        <button type="button" className="pv-btn dm-g" disabled={!n || estado.fase === 'generando'} onClick={generar}>
          {estado.fase === 'generando' ? `Preparando ${estado.hechas || 0} de ${n}…` : `Generar PDF, ${varias} de ${nClientes} cliente${nClientes === 1 ? '' : 's'}`}
        </button>
      )}
      <button type="button" className="dm-liga" aria-expanded={verAyuda} onClick={() => setVerAyuda(x => !x)}>{verAyuda ? 'Ocultar ayuda' : 'Cómo configurar la impresora'}</button>
      {verAyuda && (
        <div className="dm-cta" style={{ padding: 15, lineHeight: 1.5 }}>
          Una sola vez. En <b>Jadens Printer</b>: papel personalizado de <b>57 x 32 mm</b> y densidad media.<br />
          En <b>Shipping Printer</b>: Paper width <b>57</b>, Paper height <b>32</b> y Density <b>6</b>. Si te pide recortar, pasa con la flecha sin mover nada.
        </div>
      )}
    </Caja>
  )
}
