'use client'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, Camera, Check, ScanBarcode, Search } from 'lucide-react'
import CamaraLector from '@/app/components/CamaraLector'
import { Foto } from '@/app/components/catalogo/Piezas'
import { mismoCodigo } from '@/lib/catalogo/costo'
import { dia, plural } from '@/lib/inventario/cuentas'

const sinAcentos = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const inventado = c => !c || /^GEN-/i.test(c)   // código interno: no viene impreso en el producto

export function Mas({ p, n, onSumar, grande, ocupado }) {
  return (
    <span className={`iv-paso ${grande ? 'gr' : ''}`}>
      <button type="button" aria-label={`Quitar una pieza de ${p.nombre}`} disabled={!n || ocupado} onClick={() => onSumar(-1)}>−</button>
      <b aria-live={grande ? 'polite' : undefined}>{n}</b>
      <button type="button" aria-label={`Sumar una pieza de ${p.nombre}`} disabled={ocupado} onClick={() => onSumar(1)}>+</button>
    </span>
  )
}

const Apartadas = ({ n }) => (n ? <span className="dm-se az iv-apa"><Bookmark size={15} aria-hidden />{n === 1 ? '1 pieza apartada: no la cuentes' : `${n} piezas apartadas: no las cuentes`}</span> : null)
const Sobra = ({ p }) => (p.esperado ? null : <span className="iv-sob">El sistema decía que no había</span>)

// ── Qué sección se va a contar ───────────────────────────────────────────
export function Secciones({ datos, admin, ocupado, onAbrir, onRecontar }) {
  const abiertas = datos.secciones.filter(s => s.abierto), otras = datos.secciones.filter(s => !s.abierto)
  return (
    <>
      {abiertas.map(s => (
        <section key={s.categoria} className="pv-vidrio iv-toca">
          <div className="dm-q"><span className="iv-et">Empezada</span><h2>{s.categoria}</h2><p className="cj-su">{s.abierto.van} de {plural(s.abierto.total, 'artículo', 'artículos')}, desde el {dia(s.abierto.en)}</p></div>
          <button type="button" className="pv-btn" disabled={ocupado} onClick={() => onAbrir(s.categoria)}>Seguir contando<ArrowRight size={21} aria-hidden /></button>
        </section>
      ))}
      {datos.regresados.length > 0 && (
        <section className="pv-vidrio cj-ta"><h2>Cuenta otra vez</h2><p className="cj-su">Un administrador pidió revisar {datos.regresados.length === 1 ? 'este artículo' : 'estos artículos'}.</p>
          {datos.regresados.map(r => <Regresado key={r.id} r={r} ocupado={ocupado} onGuardar={n => onRecontar(r, n)} />)}
        </section>
      )}
      {otras.length > 0 && (
        <section className="pv-vidrio cj-ta"><h2>{abiertas.length ? 'Empezar otra sección' : '¿Qué vas a contar?'}</h2>
          <div className="iv-secs">{otras.map(s => (
            <button key={s.categoria} type="button" disabled={ocupado} onClick={() => onAbrir(s.categoria)}>
              <span className="dm-q"><b>{s.categoria}</b><span className="cj-su">{plural(s.articulos, 'artículo', 'artículos')}{admin && `, ${plural(s.piezas, 'pieza', 'piezas')}`}</span></span>
              <span className={`dm-se ${s.ultima ? 'ok' : 'ojo'}`}>{s.ultima ? `Contada el ${dia(s.ultima)}` : 'Sin contar'}</span>
            </button>
          ))}</div>
        </section>
      )}
      {!datos.secciones.length && <section className="pv-vidrio cj-espera">No hay artículos a la venta en el catálogo.</section>}
    </>
  )
}

function Regresado({ r, ocupado, onGuardar }) {
  const [n, setN] = useState('')
  return (
    <form className="iv-reg" onSubmit={e => { e.preventDefault(); if (n !== '') onGuardar(Number(n)) }}>
      <span className="iv-mi"><Foto url={r.producto.imagen_url} /></span>
      <span className="dm-q"><b>{r.producto.nombre}</b><span className="cj-su">{r.producto.categoria}</span></span>
      <label className="pv-campo"><input type="number" inputMode="numeric" min="0" step="1" value={n} placeholder="¿Cuántas hay?" aria-label={`Cuántas piezas hay de ${r.producto.nombre}`} onChange={e => setN(e.target.value)} /></label>
      <button className="pv-btn" disabled={ocupado || n === ''}>Guardar</button>
    </form>
  )
}

// ── Contar una sección ───────────────────────────────────────────────────
export function Contar({ categoria, items, ultimo, ocupado, onSumar, onCodigo, onSalir, onTerminar }) {
  const [q, setQ] = useState(''), [camara, setCamara] = useState(false)
  const cod = useRef(null)
  const van = items.filter(p => p.contado !== null), esperados = items.filter(p => p.esperado), faltan = esperados.filter(p => p.contado === null)
  // Al buscar salen también los que el sistema cree agotados: pueden aparecer.
  const ver = q.trim() ? items.filter(p => p.contado === null && sinAcentos(`${p.nombre} ${p.codigo}`).includes(sinAcentos(q).trim())) : faltan
  const u = items.find(p => p.id === ultimo && p.contado !== null)

  // La pistola escribe donde esté el cursor. Si no hay ningún campo elegido, su
  // primera letra ya cae en el del código.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) cod.current?.focus()
    const f = e => {
      if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target.closest?.('input, textarea, select, [role=dialog]') || document.querySelector('.ct-velo')) return
      cod.current?.focus()
    }
    document.addEventListener('keydown', f)
    return () => document.removeEventListener('keydown', f)
  }, [])

  const leer = e => { e.preventDefault(); const t = cod.current.value.trim(); cod.current.value = ''; if (t) onCodigo(t) }
  const enBuscar = e => { if (e.key === 'Enter' && items.some(p => mismoCodigo(p.codigo, q))) { e.preventDefault(); onCodigo(q.trim()); setQ('') } }

  return (
    <>
      <section className="pv-vidrio iv-av">
        <button type="button" className="pv-claro" onClick={onSalir}><ArrowLeft size={20} aria-hidden />Secciones</button>
        <div className="iv-bar"><b>{categoria}: {esperados.length - faltan.length} de {plural(esperados.length, 'artículo', 'artículos')}</b><i><s style={{ width: `${esperados.length ? (1 - faltan.length / esperados.length) * 100 : 100}%` }} /></i></div>
        <button type="button" className="pv-btn" disabled={ocupado} onClick={onTerminar}><Check size={21} aria-hidden />Terminar</button>
      </section>
      <div className="iv-dos">
        <div className="cj-col">
          <section className="pv-vidrio cj-ta">
            <form className="iv-lee" onSubmit={leer}>
              <label className="pv-campo"><ScanBarcode size={28} aria-hidden /><input ref={cod} autoComplete="off" enterKeyHint="done" placeholder="Escanea el código" aria-label="Código de barras" /></label>
              <button type="button" className="pv-btn" aria-label={camara ? 'Cerrar cámara' : 'Cámara'} aria-pressed={camara} onClick={() => setCamara(!camara)}><Camera size={23} aria-hidden /><span>Cámara</span></button>
            </form>
            <CamaraLector abiertaExterna={camara} alCambiar={setCamara} pausa={1500} claseCerrar="pv-claro" onLeer={textos => onCodigo(textos[0], textos)} />
            {u && (
              <div className="iv-ult"><span className="iv-gra"><Foto url={u.foto} /></span>
                <div className="dm-q"><span className="iv-et">Lo último</span><h2>{u.nombre}</h2><Apartadas n={u.apartadas} /><Sobra p={u} /><Mas grande p={u} n={u.contado} onSumar={n => onSumar(u, n)} /></div>
              </div>
            )}
          </section>
          <section className="pv-vidrio cj-ta">
            <div className="iv-top"><div><h2>{faltan.length ? (faltan.length === 1 ? 'Falta 1' : `Faltan ${faltan.length}`) : 'Ya no falta ninguno'}</h2><p className="cj-su">{faltan.length ? '¿Sin código? Toca la foto y se suma una pieza.' : 'Si encuentras algo más, escanéalo o búscalo.'}</p></div>
              <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" value={q} placeholder="Buscar" aria-label="Buscar artículo" onChange={e => setQ(e.target.value)} onKeyDown={enBuscar} /></label></div>
            {ver.length > 0 && <div className="iv-mosa">{ver.map(p => (
              <button key={p.id} type="button" onClick={() => onSumar(p, 1)} aria-label={`Sumar una pieza de ${p.nombre}`}>
                <span className="iv-fo"><Foto url={p.foto} />{(p.apartadas > 0 || inventado(p.codigo)) && <em>{p.apartadas > 0 ? plural(p.apartadas, 'apartada', 'apartadas') : 'Sin código'}</em>}</span><b>{p.nombre}</b>
              </button>
            ))}</div>}
            {q.trim() && !ver.length && <p className="iv-vac">{items.some(p => p.contado !== null && sinAcentos(p.nombre).includes(sinAcentos(q).trim())) ? 'Ese ya está contado.' : 'Ninguno coincide en esta sección.'}</p>}
          </section>
        </div>
        <aside className="pv-vidrio cj-ta iv-ya"><h2>Ya contados</h2>
          {van.length ? <div className="iv-rol">{[...van].sort((a, b) => String(b.en).localeCompare(String(a.en))).map(p => (
            <div key={p.id} className="iv-art"><span className="iv-mi"><Foto url={p.foto} /></span><span className="dm-q"><b>{p.nombre}</b><Sobra p={p} />{p.apartadas > 0 && <span className="iv-sob az">{plural(p.apartadas, 'apartada', 'apartadas')}</span>}</span><Mas p={p} n={p.contado} onSumar={n => onSumar(p, n)} /></div>
          ))}</div> : <p className="cj-su">Aquí aparece lo que vayas contando.</p>}
        </aside>
      </div>
    </>
  )
}
