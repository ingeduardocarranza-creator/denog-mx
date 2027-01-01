'use client'
import { useState } from 'react'
import { CircleCheck, RefreshCw } from 'lucide-react'
import { Cerrar, Foto, Paso, Ventana } from '@/app/components/catalogo/Piezas'
import { MOTIVOS } from '@/lib/inventario/cuentas'

// Al terminar: primero lo que falta, luego lo que no cuadra con su motivo.
export default function Terminar({ items, malos, admin, ocupado, onCerrar, onNoHay, onSalir, onFijar, onGuardar }) {
  const [motivos, setMotivos] = useState({}), [otro, setOtro] = useState({})
  const faltan = items.filter(p => p.esperado && p.contado === null)
  const de = id => items.find(p => p.id === id)
  const motivo = id => (motivos[id] === 'Otro' ? (otro[id] || '').trim() : motivos[id]) || ''
  const movidos = malos.filter(m => m.movido).length, sin = malos.filter(m => !motivo(m.id)).length
  const fijar = async (id, n) => { await onFijar(id, n) }
  const titulo = faltan.length ? (faltan.length === 1 ? 'Todavía falta 1' : `Todavía faltan ${faltan.length}`) : malos.length ? (malos.length === 1 ? '1 no cuadra' : `${malos.length} no cuadran`) : 'Todo cuadró'
  return (
    <Ventana titulo="Terminar conteo" onCerrar={() => { if (!ocupado) onCerrar() }}>
      <div className="dm-ven">
        <div className="dm-top"><h2>{titulo}</h2><Cerrar onClick={onCerrar} /></div>
        {faltan.length ? (
          <>
            <div className="iv-tira">{faltan.slice(0, 6).map(p => <span key={p.id} className="iv-mi" title={p.nombre}><Foto url={p.foto} /></span>)}{faltan.length > 6 && <span className="iv-mi mas">+{faltan.length - 6}</span>}</div>
            <button type="button" className="pv-btn iv-g" onClick={onCerrar}>Seguir contando</button>
            <button type="button" className="pv-claro iv-g" disabled={ocupado} onClick={() => onNoHay(faltan.map(p => p.id))}>{faltan.length === 1 ? 'Ya lo busqué, no hay' : 'Ya busqué, no hay ninguno de estos'}</button>
            <button type="button" className="pv-claro iv-g" disabled={ocupado} onClick={onSalir}>Guardar y seguir otro día</button>
          </>
        ) : (
          <>
            {malos.length ? <p className="cj-su">Búscalos una vez más. Si siguen sin cuadrar, di qué pasó.</p> : <p className="cj-bien"><CircleCheck size={24} aria-hidden />Lo que hay en la tienda es igual al sistema.</p>}
            {malos.map(m => { const p = de(m.id); return p && (
              <div key={m.id} className="iv-df">
                <span className="iv-mi gr"><Foto url={p.foto} /></span>
                <div className="dm-q"><b>{p.nombre}</b>{admin && <span className={`iv-sob ${m.contado < m.sistema ? 'ro' : ''}`}>El sistema dice {m.sistema}</span>}{p.apartadas > 0 && <span className="iv-sob az">{p.apartadas === 1 ? '1 apartada, no se cuenta' : `${p.apartadas} apartadas, no se cuentan`}</span>}</div>
                <fieldset disabled={ocupado}><Paso key={`${m.id}-${m.contado}`} valor={m.contado} nombre={p.nombre} onCambiar={n => fijar(m.id, n)} /></fieldset>
                {m.movido ? (
                  <div className="iv-mov"><span><RefreshCw size={18} aria-hidden />Hubo una venta o entrada mientras contabas. ¿Cuántas hay ahorita?</span><button type="button" className="pv-claro" disabled={ocupado} onClick={() => fijar(m.id, m.contado)}>Sí hay {m.contado}</button></div>
                ) : (
                  <div className="iv-mot" role="group" aria-label={`Qué pasó con ${p.nombre}`}>
                    {MOTIVOS.map(t => <button key={t} type="button" aria-pressed={motivos[m.id] === t} onClick={() => setMotivos({ ...motivos, [m.id]: t })}>{t}</button>)}
                    {motivos[m.id] === 'Otro' && <label className="pv-campo"><input autoFocus maxLength={200} value={otro[m.id] || ''} placeholder="¿Qué pasó?" aria-label={`Qué pasó con ${p.nombre}`} onChange={e => setOtro({ ...otro, [m.id]: e.target.value })} /></label>}
                  </div>
                )}
              </div>
            ) })}
            <div className="pv-pie"><button type="button" className="pv-btn iv-g" disabled={ocupado || movidos > 0 || sin > 0} onClick={() => onGuardar(Object.fromEntries(malos.map(m => [m.id, motivo(m.id)])))}>
              {ocupado ? 'Guardando…' : movidos ? 'Confirma cuántas hay' : sin ? `Falta decir qué pasó en ${sin}` : !malos.length ? 'Guardar conteo' : admin ? 'Guardar y ajustar piezas' : 'Mandar a revisión'}</button></div>
          </>
        )}
      </div>
    </Ventana>
  )
}
