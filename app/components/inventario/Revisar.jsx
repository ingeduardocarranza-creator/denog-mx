'use client'
import { ArrowRight, ChevronDown, RotateCcw } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { redondo } from '@/lib/catalogo/costo'
import { DE_NUEVO, VOLVER, dia, fecha, plural } from '@/lib/inventario/cuentas'

const costo = x => Number(x.producto?.costo) || 0

// ── Diferencias que espera aceptar el admin ──────────────────────────────
export function Revisar({ lista, ocupado, onResolver }) {
  if (!lista.length) return <section className="pv-vidrio cj-espera">Nada por revisar.</section>
  const faltan = lista.filter(x => x.diferencia < 0), sinCosto = faltan.filter(x => !costo(x)).length
  return (
    <>
      <section className="pv-vidrio iv-av">
        <div className="dm-dt"><small>Faltan</small><b>{plural(-faltan.reduce((s, x) => s + x.diferencia, 0), 'pieza', 'piezas')}</b></div>
        <div className="dm-dt"><small>A costo</small><b>{redondo(-faltan.reduce((s, x) => s + x.diferencia * costo(x), 0))}</b>{sinCosto > 0 && <small>{plural(sinCosto, 'artículo', 'artículos')} sin costo</small>}</div>
        <p className="cj-su iv-der">Las piezas cambian hasta que tú lo aceptes.</p>
      </section>
      <div className="iv-revs">{lista.map(x => {
        const d = x.diferencia, n = Math.abs(d), hoy = Number(x.producto?.stock) || 0, queda = hoy + d, movido = hoy !== x.stock_sistema
        return (
          <article key={x.id} className="pv-vidrio cj-ta">
            <div className="iv-cab"><span className="iv-mi gr"><Foto url={x.producto?.imagen_url} /></span><div className="dm-q"><h2>{x.producto?.nombre || 'Artículo'}</h2><p className="cj-su">{x.contador?.nombre || 'Alguien'}, {fecha(x.contado_en)}</p></div></div>
            <div className="iv-comp"><div><small>Sistema</small><b>{x.stock_sistema}</b></div><ArrowRight size={24} aria-hidden /><div><small>Contó</small><b>{x.cantidad_contada}</b></div><span className={`dm-se ${d < 0 ? 'mal' : 'ojo'}`}>{d < 0 ? (n > 1 ? 'Faltan' : 'Falta') : n > 1 ? 'Sobran' : 'Sobra'} {n}</span></div>
            <p className="iv-mo"><b>{x.justificacion}</b><span className="cj-su">{costo(x) ? `${d < 0 ? 'Pierdes' : 'Recuperas'} ${redondo(n * costo(x))}` : 'Sin costo guardado'}</span></p>
            {movido && <p className="iv-nota">Después del conteo el sistema cambió a {hoy}, por una venta o entrada.</p>}
            <div className="iv-bot">
              <button type="button" className="pv-btn iv-g" disabled={ocupado || queda < 0} onClick={() => onResolver(x, true)}>{queda < 0 ? 'Ya no cuadra, pide contarlo' : `Aceptar y dejar en ${queda}`}</button>
              <button type="button" className="pv-claro iv-g" disabled={ocupado} onClick={() => onResolver(x, false)}><RotateCcw size={19} aria-hidden />Pedir que lo cuenten otra vez</button>
            </div>
          </article>
        )
      })}</div>
    </>
  )
}

const ESTADO = f => (f.estado === 'pendiente' ? 'Por revisar' : f.estado === 'rechazado' ? (f.nota === DE_NUEVO ? DE_NUEVO : f.nota === VOLVER ? 'Hay que contarlo otra vez' : 'No se aceptó') : '')

// ── Conteos terminados ───────────────────────────────────────────────────
export function Historial({ conteos, admin }) {
  if (!conteos.length) return <section className="pv-vidrio cj-espera">Todavía no se termina ningún conteo.</section>
  const d = conteos.flatMap(c => c.diferencias).filter(f => f.estado !== 'rechazado'), arts = conteos.reduce((s, c) => s + c.articulos, 0)
  const menos = d.filter(f => f.contado < f.sistema).reduce((s, f) => s + (f.sistema - f.contado) * f.costo, 0)
  return (
    <>
      <section className="pv-vidrio iv-av">
        {admin && <div className="dm-dt"><small>Faltante a costo</small><b>{redondo(menos)}</b></div>}
        <div className="dm-dt"><small>Cuadraron</small><b>{arts - conteos.reduce((s, c) => s + c.diferencias.length, 0)} de {arts}</b></div>
        <div className="dm-dt"><small>Secciones contadas</small><b>{new Set(conteos.map(c => c.categoria)).size}</b></div>
      </section>
      <section className="pv-vidrio cj-ta">{conteos.map(c => (
        <details key={c.id} className="iv-hi">
          <summary><span className="dm-q"><b>{c.categoria}</b><span className="cj-su">{c.quien || 'Alguien'}, {dia(c.en)}, {plural(c.articulos, 'artículo', 'artículos')}</span></span><span className={`dm-se ${c.diferencias.length ? 'ojo' : 'ok'}`}>{c.diferencias.length ? plural(c.diferencias.length, 'diferencia', 'diferencias') : 'Todo cuadró'}</span><ChevronDown size={22} aria-hidden /></summary>
          {c.diferencias.map(f => <div key={f.id} className="dm-li"><span>{f.nombre}<small className="cj-su">{[f.motivo, ESTADO(f)].filter(Boolean).join('. ')}</small></span><span>Había {f.sistema}, se contó {f.contado}</span></div>)}
          {!c.diferencias.length && <p className="cj-su">No hubo diferencias.</p>}
        </details>
      ))}</section>
    </>
  )
}
