'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChartColumn, ChevronDown, Clock, FilePlus2, Pencil, Store, Trash2 } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { Caja, Sello } from '@/app/components/domicilios/Partes'
import { ESTADOS } from '@/app/components/pedidos/EditarPedido'
import { fecha, fmt } from '@/app/components/pedidos/Piezas'
import { FotoGrande } from '@/app/components/pos/ProductoFoto'
import { FILTROS, agrupar, grupoDe, plural, sumaVenta } from '@/lib/entregas/cuentas'
import { sugerirFechaLimite } from '@/lib/entregas/fechaLimite'

const TONO = { falta: '', entregado: 'ok', fuera: 'ojo', cancelado: 'mal' }

export function Tira({ entregas, actual, estadoDe, onElegir }) {
  return (
    <nav className="en-tira" aria-label="Fechas de entrega">
      {entregas.map(e => (
        <button key={e.id} type="button" className="en-ent" aria-pressed={e.id === actual} onClick={() => onElegir(e.id)}>
          <b>{fecha(e.fecha_entrega)}</b>
          {e.nota && <span className="cj-su">{e.nota}</span>}
          {estadoDe(e) === 'en_tienda' ? <Sello tono="ok"><Store size={15} aria-hidden />En tienda</Sello> : <Sello tono="ojo"><Clock size={15} aria-hidden />En proceso</Sello>}
        </button>
      ))}
    </nav>
  )
}

export function Detalle({ e, estado, r, ocupado, onEstado, onEditar, onEliminar }) {
  return (
    <section className="pv-vidrio cj-ta">
      <div className="en-top">
        <div className="dm-q">
          <h2>Entrega del {fecha(e.fecha_entrega)}</h2>
          {e.nota && <p className="cj-su">{e.nota}</p>}
          <p className={`cj-su ${e.fecha_limite ? '' : 'en-falta'}`}>{e.fecha_limite ? <>Se recoge hasta el <b>{fecha(e.fecha_limite)}</b></> : 'Sin fecha límite, no sale en el estado de cuenta'}</p>
        </div>
        <button type="button" className="pv-claro" onClick={onEditar}><Pencil size={18} aria-hidden />Editar</button>
        <button type="button" className="pv-claro dm-rojo" aria-label="Eliminar esta entrega" onClick={onEliminar}><Trash2 size={18} aria-hidden /></button>
      </div>
      <div className="en-int" role="group" aria-label="¿Se puede cobrar en el punto de venta?">
        <button type="button" className="ojo" aria-pressed={estado === 'futura'} disabled={ocupado} onClick={() => onEstado('futura')}><Clock size={27} aria-hidden /><span><b>En proceso</b>No se cobra todavía. Los anticipos sí se reciben.</span></button>
        <button type="button" className="ok" aria-pressed={estado === 'en_tienda'} disabled={ocupado} onClick={() => onEstado('en_tienda')}><Store size={27} aria-hidden /><span><b>En tienda</b>Se cobra en el punto de venta.</span></button>
      </div>
      {r && (
        <>
          <div className="en-num">
            <div><b>{r.clientes}</b>{r.clientes === 1 ? 'cliente' : 'clientes'}</div>
            <div><b>{r.vivos}</b>{r.vivos === 1 ? 'artículo' : 'artículos'}</div>
            <div><b>${fmt(r.venta)}</b>de venta</div>
            <div><b>{r.falta}</b>por entregar</div>
          </div>
          <div className="en-riel" role="img" aria-label={`${r.entregado} de ${r.vivos} entregados`}><i style={{ width: `${r.avance}%` }} /></div>
        </>
      )}
      <div className="cj-acc">
        <Link className="pv-claro" href="/admin/pedidos"><FilePlus2 size={19} aria-hidden />Capturar pedidos</Link>
        <Link className="pv-claro" href={`/admin/reportes#entrega=${e.id}`}><ChartColumn size={19} aria-hidden />Ver reporte</Link>
      </div>
    </section>
  )
}

// Solo se piden las fotos de los grupos abiertos: una entrega trae cientos.
function useFotos(ids) {
  const [fotos, setFotos] = useState({})
  const pedidas = useRef(new Set())
  const clave = ids.join(',')
  useEffect(() => {
    const faltan = clave.split(',').filter(id => id && !pedidas.current.has(id))
    for (let i = 0; i < faltan.length; i += 100) {
      const l = faltan.slice(i, i + 100)
      l.forEach(id => pedidas.current.add(id))
      fetch(`/api/pedidos/fotos?ids=${l.join(',')}`).then(r => r.json()).then(d => { if (!d.ok) throw 0; setFotos(f => ({ ...f, ...d.fotos })) })
        .catch(() => l.forEach(id => pedidas.current.delete(id)))
    }
  }, [clave])
  return fotos
}

const MOSTRAR = 40
export function Articulos({ pedidos, r, onEditar, onEliminar }) {
  const [por, setPor] = useState('cliente')
  const [filtro, setFiltro] = useState('todos')
  const [texto, setTexto] = useState('')
  const [abiertos, setAbiertos] = useState({})
  const [hasta, setHasta] = useState(MOSTRAR)
  const [grande, setGrande] = useState(null)
  const grupos = agrupar(pedidos, { por, filtro, texto })
  const buscando = texto.trim().length > 1
  const ver = grupos.slice(0, hasta)
  // Si se busca y salen pocos, se abren solos.
  const abierto = g => abiertos[g.clave] ?? (buscando && grupos.length <= 8)
  const fotos = useFotos(ver.filter(abierto).flatMap(g => g.items.filter(p => p.imagen_url).map(p => p.id)))
  const cambia = f => v => { f(v); setAbiertos({}); setHasta(MOSTRAR) }
  return (
    <section className="pv-vidrio cj-ta">
      <h2>Artículos</h2>
      <div className="en-busca">
        <input className="dm-tx" type="search" value={texto} onChange={e => cambia(setTexto)(e.target.value)} placeholder="Cliente, producto o tienda" aria-label="Buscar artículos" />
        <div className="pv-dosop">
          <button type="button" aria-pressed={por === 'cliente'} onClick={() => cambia(setPor)('cliente')}>Por cliente</button>
          <button type="button" aria-pressed={por === 'dia'} onClick={() => cambia(setPor)('dia')}>Por día</button>
        </div>
      </div>
      <div className="ct-cats">
        {FILTROS.filter(([k]) => k === 'todos' || r[k]).map(([k, n]) => <button key={k} type="button" className="ct-cat" aria-pressed={filtro === k} onClick={() => cambia(setFiltro)(k)}>{n} {r[k]}</button>)}
      </div>
      {!grupos.length && <p className="ct-nada">{pedidos.length ? 'Nada coincide con lo que buscas' : 'Esta entrega todavía no tiene artículos'}</p>}
      <div className="en-lis">
        {ver.map(g => {
          const listos = g.items.filter(p => grupoDe(p) === 'entregado').length
          return (
            <div key={g.clave} className="en-gr">
              <button type="button" aria-expanded={abierto(g)} onClick={() => setAbiertos(x => ({ ...x, [g.clave]: !abierto(g) }))}>
                <span className="dm-q"><b>{por === 'cliente' ? g.nombre : g.clave === 'sin' ? 'Sin fecha' : `Capturados el ${fecha(g.clave)}`}</b><span className="cj-su" style={{ display: 'block' }}>{plural(g.items.length, 'artículo', 'artículos')}{listos > 0 && (listos === g.items.length ? ', todo entregado' : `, ${listos} entregado${listos === 1 ? '' : 's'}`)}</span></span>
                <strong>${fmt(sumaVenta(g.items))}</strong><ChevronDown size={22} aria-hidden />
              </button>
              {abierto(g) && g.items.map(p => <Articulo key={p.id} p={p} foto={fotos[p.id]} conCliente={por !== 'cliente'} onFoto={() => setGrande({ url: fotos[p.id], descripcion: p.descripcion || 'Foto' })} onEditar={() => onEditar(p, fotos[p.id] || null)} onEliminar={() => onEliminar(p)} />)}
            </div>
          )
        })}
      </div>
      {grupos.length > hasta && <button type="button" className="pv-claro dm-g" onClick={() => setHasta(n => n + MOSTRAR)}>Ver {Math.min(MOSTRAR, grupos.length - hasta)} más de {grupos.length - hasta}</button>}
      {grande && <FotoGrande foto={grande} onCerrar={() => setGrande(null)} />}
    </section>
  )
}

function Articulo({ p, foto, conCliente, onFoto, onEditar, onEliminar }) {
  const n = p.cantidad || 1, g = grupoDe(p), nombre = p.descripcion || 'Sin descripción'
  return (
    <div className={`en-it ${g === 'cancelado' ? 'no' : ''}`}>
      {foto ? <button type="button" className="en-fo" aria-label={`Agrandar la foto de ${nombre}`} onClick={onFoto}><Foto url={foto} /></button> : <span className="en-fo"><Foto /></span>}
      <div className="dm-q">
        <b>{n > 1 && <span className="en-pz">×{n}</span>}{nombre}</b>
        <span className="cj-su">{[conCliente && (p.clientes?.nombre || 'Sin cliente'), p.lugar_compra, p.notas].filter(Boolean).join(', ')}</span>
        <span className="dm-ses"><Sello tono={TONO[g]}>{ESTADOS[p.estado]?.[0] || p.estado || 'Sin estado'}</Sello>{p.apartado_fragil && <Sello tono="ojo">Frágil</Sello>}</span>
      </div>
      <div className="en-pre">
        <b>{p.precio_venta == null ? 'Sin precio' : `$${fmt(p.precio_venta)}`}</b>
        {n > 1 && p.precio_venta != null && <div>${fmt(p.precio_venta / n)} por pieza</div>}
        {p.utilidad != null && <div className={p.utilidad >= 0 ? 'g' : 'p'}>{p.utilidad >= 0 ? 'Ganas' : 'Pierdes'} ${fmt(Math.abs(p.utilidad))}</div>}
      </div>
      {g !== 'entregado' && (
        <div className="en-ac">
          <button type="button" className="pd-ic" aria-label={`Editar ${nombre}`} onClick={onEditar}><Pencil size={18} aria-hidden /></button>
          <button type="button" className="pd-ic pd-quita" aria-label={`Eliminar ${nombre}`} onClick={onEliminar}><Trash2 size={18} aria-hidden /></button>
        </div>
      )}
    </div>
  )
}

export function FormaEntrega({ e, ocupado, onGuardar, onCerrar }) {
  const [f, setF] = useState({ fecha_entrega: e?.fecha_entrega || '', nota: e?.nota || '', fecha_limite: e?.fecha_limite || '' })
  // La fecha límite sigue a la entrega mientras sea la sugerida; si se puso a
  // mano, no se toca.
  const fechaEntrega = v => setF(x => ({ ...x, fecha_entrega: v, fecha_limite: (!x.fecha_limite && !e) || x.fecha_limite === sugerirFechaLimite(x.fecha_entrega) ? sugerirFechaLimite(v) || '' : x.fecha_limite }))
  const antes = f.fecha_limite && f.fecha_entrega && f.fecha_limite < f.fecha_entrega
  return (
    <Caja titulo={e ? 'Editar entrega' : 'Nueva entrega'} onCerrar={onCerrar}>
      <label className="en-et">Fecha de entrega<input className="dm-tx" type="date" value={f.fecha_entrega} onChange={x => fechaEntrega(x.target.value)} /></label>
      <label className="en-et">Nota, opcional<input className="dm-tx" value={f.nota} placeholder="Ej. Viaje Arizona mayo" onChange={x => setF({ ...f, nota: x.target.value })} /></label>
      <label className="en-et">Fecha límite para recoger<input className="dm-tx" type="date" min={f.fecha_entrega || undefined} value={f.fecha_limite} onChange={x => setF({ ...f, fecha_limite: x.target.value })} /></label>
      <div className="cj-chips">
        <button type="button" className="pv-claro" disabled={!f.fecha_entrega} onClick={() => setF({ ...f, fecha_limite: sugerirFechaLimite(f.fecha_entrega) || '' })}>Sugerir 7 días</button>
        {e && f.fecha_limite && <button type="button" className="pv-claro" onClick={() => setF({ ...f, fecha_limite: '' })}>Quitar</button>}
      </div>
      {antes ? <p className="pd-msg pd-mal" role="alert">La fecha límite no puede ser antes de la entrega.</p>
        : <p className="cj-su">Sale en el estado de cuenta del cliente. La sugerencia cuenta 7 días de lunes a sábado; si cierras algún día, córrela a mano.</p>}
      <button type="button" className="pv-btn dm-g" disabled={ocupado || !f.fecha_entrega || !!antes} onClick={() => onGuardar({ ...(e ? { id: e.id } : {}), ...f, nota: f.nota.trim() })}>{ocupado ? 'Guardando…' : e ? 'Guardar cambios' : 'Crear entrega'}</button>
    </Caja>
  )
}

export function EliminarEntrega({ e, n, ocupado, onEliminar, onCerrar }) {
  const [seguro, setSeguro] = useState(false)
  return (
    <Caja titulo={`¿Eliminar la entrega del ${fecha(e.fecha_entrega)}?`} onCerrar={onCerrar}>
      {n === null ? <p>Espera a que carguen sus artículos.</p> : n === 0 ? (
        <>
          <p>No tiene artículos. No se puede deshacer.</p>
          <button type="button" className="pv-btn ct-peligro dm-g" disabled={ocupado} onClick={() => onEliminar('soltar')}>Sí, eliminar</button>
        </>
      ) : (
        <>
          <p>Tiene {plural(n, 'artículo', 'artículos')}. ¿Qué hacemos con ellos? Si la entrega ya tiene pagos, cobros o gastos no se va a eliminar.</p>
          <button type="button" className="pv-btn dm-g" disabled={ocupado} onClick={() => onEliminar('soltar')}>Dejarlos sin entrega</button>
          <button type="button" className="pv-claro dm-rojo dm-g" disabled={ocupado} onClick={() => (seguro ? onEliminar('eliminar') : setSeguro(true))}>{seguro ? `Sí, borrar también los ${n}, sin regreso` : 'Borrar también los artículos'}</button>
        </>
      )}
      <button type="button" className="pv-claro dm-g" onClick={onCerrar}>No, dejarla como está</button>
    </Caja>
  )
}
