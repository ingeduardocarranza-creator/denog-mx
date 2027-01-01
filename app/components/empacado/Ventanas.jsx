'use client'
// Ventanas de Empacado: equipos, lista de clientes, opciones y foto grande.
import { useState } from 'react'
import { ChevronLeft, ChevronRight, CircleX, Footprints, Minus, Package, Pause, Plus, TriangleAlert, Undo2, User } from 'lucide-react'
import { Foto, Interruptor } from '@/app/components/catalogo/Piezas'
import { pesos } from '@/app/components/caja/Piezas'
import { Caja, Sello } from '@/app/components/domicilios/Partes'
import { BotonListo, EstadoCliente, FilaCliente, Por, Talla } from './Partes'
import { buscar, contadasDe, hechoEstado, piezasDe, plural, quien, tramoDe } from '@/lib/empacado/cuentas'
import { separarTalla } from '@/lib/tallas'
import { zonaDe } from '@/lib/zonas'

const ROLES = [['empacador', 'Empaco', Package], ['recolector', 'Recojo', Footprints]]
export function Equipos({ pareja, plan, equipo, yo, clientes, onPlan, onElegir, onCerrar }) {
  const [cambiar, setCambiar] = useState(null)
  return (
    <Caja titulo="¿Cómo van a empacar?" onCerrar={onCerrar}>
      <h3>¿Cuántos equipos?</h3>
      <p className="cj-su">En cada uno, una persona empaca y otra recoge.</p>
      <div className="em-nn">
        {[1, 2, 3, 4].map(n => (
          <button key={n} type="button" className="ct-cat" aria-pressed={plan === n} onClick={() => {
            if (plan === n) { setCambiar(null); return }
            // Cambiarlo mueve los clientes de todos: se pide un segundo toque.
            if (plan && cambiar !== n) { setCambiar(n); return }
            setCambiar(null); onPlan(n)
          }}>{n}</button>
        ))}
      </div>
      {cambiar && <p className="em-avi am" role="status">Toca otra vez el {cambiar}. Se reparten de nuevo los clientes de todos.</p>}
      {plan > 0 && <h3>¿En cuál estás y qué haces?</h3>}
      {Array.from({ length: plan || 0 }, (_, i) => i + 1).map(k => {
        const t = tramoDe(k, plan, clientes.length)
        const suyos = clientes.slice(t.desde - 1, t.hasta).filter(c => c.status !== 'nada')
        const gente = equipo.filter(e => e.equipo === k && e.nombre !== yo)
        return (
          <div key={k} className="em-te">
            <div><b>Equipo {k}</b><span className="cj-su">{t.hasta < t.desde ? 'Sin clientes' : `Clientes ${t.desde} al ${t.hasta}, ${suyos.filter(c => c.status !== 'pendiente').length} de ${suyos.length} listos`}</span>
              {gente.length > 0 && <div className="cj-su">Ya está {gente.map(e => `${quien(e)} (${e.rol === 'recolector' ? 'recoge' : 'empaca'})`).join(' y ')}</div>}
            </div>
            <div className="em-rol">
              {ROLES.map(([r, t, Icono]) => <button key={r} type="button" aria-pressed={pareja.elegido && pareja.equipo === k && pareja.rol === r} onClick={() => onElegir({ equipo: k, rol: r })}><Icono size={22} aria-hidden />{t}</button>)}
            </div>
          </div>
        )
      })}
      <button type="button" className="pv-claro dm-g" onClick={() => onElegir({ equipo: null, rol: 'empacador' })}><User size={21} aria-hidden />Trabajo solo, con toda la lista</button>
    </Caja>
  )
}

export function Lista({ clientes, v, actual, ocultar, onOcultar, onElegir, onCerrar }) {
  const [q, setQ] = useState('')
  const r = buscar(clientes, q)
  const n = s => clientes.filter(c => c.status === s).length
  return (
    <Caja titulo="Clientes de la entrega" onCerrar={onCerrar}>
      <input className="dm-tx" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Cliente, teléfono o artículo" aria-label="Buscar cliente, teléfono o artículo" />
      {!r && (
        <>
          <div className="dm-ses">
            <Sello>{n('pendiente')} por empacar</Sello><Sello tono="ok">{plural(n('empacado'), 'empacado', 'empacados')}</Sello><Sello tono="az">{plural(n('entregado'), 'entregado', 'entregados')}</Sello><Sello tono="ojo">{n('nada')} sin llegar o pendientes</Sello>
          </div>
          <Interruptor titulo="Ocultar los ya entregados" detalle="Los que tienen algo pendiente o sin llegar se quedan" puesto={ocultar} onCambiar={onOcultar} />
        </>
      )}
      <div className="em-lista">
        {(r ? r.clientes : clientes).map(c => <FilaCliente key={c.cliente_id} c={c} v={v} actual={c.cliente_id === actual} onElegir={() => onElegir(c.cliente_id)}><EstadoCliente c={c} /></FilaCliente>)}
        {r?.articulos.map(({ it, cliente: c }) => {
          const { nombre, talla } = separarTalla(it.descripcion)
          return (
            <button key={it.id} type="button" className="em-fi" onClick={() => onElegir(c.cliente_id)}>
              <span className="dm-num">{v.numero(c)}</span>
              <span className="dm-q"><b>{nombre}{talla && `, talla ${talla}`}{piezasDe(it) > 1 && `, ${piezasDe(it)} piezas`}</b><span className="cj-su">{c.nombre}, {zonaDe(it).nombre.toLowerCase()}</span></span>
              {it.estado === 'empacado' ? <Sello tono="ok">Empacado</Sello> : it.estado === 'pendiente' ? <Sello tono="ojo">Pendiente</Sello> : it.estado === 'no_llego' ? <Sello tono="mal">No llegó</Sello> : it.estado === 'Entregado' ? <Sello tono="az">Entregado</Sello> : null}
            </button>
          )
        })}
        {r && !r.clientes.length && !r.articulos.length && <p className="ct-nada">Nada coincide con “{q.trim()}”</p>}
      </div>
    </Caja>
  )
}

// Foto completa. Otro toque la acerca más, para ver una marca o un color.
export function FotoGrande({ it, lista, v, acc, onCambiar, onCerrar }) {
  const [cerca, setCerca] = useState(null)
  const { nombre } = separarTalla(it.descripcion)
  const i = lista.findIndex(x => x.id === it.id), url = v.foto(it)
  const ir = k => { setCerca(null); onCambiar(lista[i + k].id) }
  const acercar = e => {
    if (!url) return
    if (cerca) { setCerca(null); return }
    const caja = e.currentTarget, m = caja.getBoundingClientRect()
    const x = (e.clientX - m.left) / m.width, y = (e.clientY - m.top) / m.height
    setCerca(it.id)
    requestAnimationFrame(() => { caja.scrollLeft = x * caja.scrollWidth - m.width / 2; caja.scrollTop = y * caja.scrollHeight - m.height / 2 })
  }
  return (
    <Caja titulo={nombre || 'Foto'} ancha onCerrar={onCerrar}>
      <div className={`em-zoom ${cerca ? 'cerca' : ''}`} onClick={acercar}><Foto url={url}>{it.imagen_url ? 'La foto no se pudo cargar' : 'Este artículo no tiene foto'}</Foto></div>
      <div className="em-pz"><Talla it={it} /><Por it={it} />{it.apartado_fragil && <Sello tono="ojo"><TriangleAlert size={15} aria-hidden />Frágil, va aparte</Sello>}{url && <span className="cj-su">{cerca ? 'Toca para alejar' : 'Toca la foto para acercarla más'}</span>}</div>
      {i >= 0 && (
        <div className="em-zp">
          <button type="button" className="pv-claro" aria-label="Foto anterior" disabled={i === 0} onClick={() => ir(-1)}><ChevronLeft size={26} aria-hidden /></button>
          <BotonListo it={it} v={v} acc={acc} />
          <button type="button" className="pv-claro" aria-label="Foto siguiente" disabled={i === lista.length - 1} onClick={() => ir(1)}><ChevronRight size={26} aria-hidden /></button>
        </div>
      )}
    </Caja>
  )
}

export function Opciones({ it, v, acc, onCerrar }) {
  const n = piezasDe(it)
  const [nombre, setNombre] = useState(it.descripcion || '')
  const [pz, setPz] = useState(String(n))
  const [seguro, setSeguro] = useState(false)
  const [error, setError] = useState('')
  const nueva = Number(pz), valida = Number.isInteger(nueva) && nueva >= 1 && nueva <= 99, cambia = valida && nueva !== n
  const pon = x => { setPz(String(x)); setSeguro(false); setError('') }
  const hacer = (accion, valor) => async () => { if (await acc.marcar(accion, it, valor)) onCerrar() }
  const guardar = async () => {
    if (!nombre.trim()) { setError('Escribe el nombre del producto'); return }
    if (!valida) { setError('Pon un número de piezas de 1 a 99'); return }
    // Cambiar piezas mueve venta y costo: el primer toque solo pregunta.
    if (cambia && !seguro) { setSeguro(true); return }
    if (nombre.trim() !== it.descripcion && !await acc.marcar('nombre', it, nombre.trim())) return
    if (cambia && !await acc.piezas(it, nueva)) return
    onCerrar()
  }
  const total = (nom, t) => t != null && <div className="dm-li"><span>{nom}, {pesos(t / n)} por pieza</span><span>{pesos(t)} a {pesos(t / n * nueva)}</span></div>
  return (
    <Caja titulo={separarTalla(it.descripcion).nombre || 'Artículo'} onCerrar={onCerrar}>
      <div className="em-ops">
        {!v.recolector && <button type="button" className="dm-op" aria-pressed={!!it.apartado_fragil} disabled={v.ocupado} onClick={hacer('fragil', !it.apartado_fragil)}><b><TriangleAlert size={21} aria-hidden />{it.apartado_fragil ? 'Ya no es frágil' : 'Es frágil'}</b>{it.apartado_fragil ? 'Regresa a la bolsa' : 'Va aparte de la bolsa'}</button>}
        <button type="button" className="dm-op" disabled={v.ocupado} onClick={hacer('pendiente')}><b><Pause size={21} aria-hidden />Pendiente</b>Se entrega después</button>
        <button type="button" className="dm-op" disabled={v.ocupado} onClick={hacer('no_llego')}><b><CircleX size={21} aria-hidden />No llegó</b>Se pasa a Sin llegar</button>
      </div>
      {!v.recolector && !hechoEstado(it) && contadasDe(it, v.conteo) > 0 && <button type="button" className="pv-claro dm-g" onClick={() => { acc.contar(it, contadasDe(it, v.conteo) - 1); onCerrar() }}><Undo2 size={20} aria-hidden />Sacar una pieza de la bolsa</button>}
      <h3>Piezas</h3>
      <div className="em-pzn">
        <button type="button" aria-label="Una pieza menos" onClick={() => pon(Math.max(1, (valida ? nueva : n) - 1))}><Minus size={24} aria-hidden /></button>
        <input className="dm-tx" type="number" inputMode="numeric" min={1} max={99} aria-label="Número de piezas" value={pz} onChange={e => pon(e.target.value)} />
        <button type="button" aria-label="Una pieza más" onClick={() => pon(Math.min(99, (valida ? nueva : n) + 1))}><Plus size={24} aria-hidden /></button>
      </div>
      {cambia && <div className="dm-cta">{total('Venta', it.precio_venta)}{total('Costo', it.costo_mxn)}</div>}
      {cambia && it.estado === 'empacado' && <p className="em-avi am">Ya estaba empacado. Habrá que contar sus piezas otra vez.</p>}
      <h3>Nombre</h3>
      <textarea className="dm-tx" rows={2} style={{ padding: '11px 15px' }} aria-label="Nombre del producto" value={nombre} onChange={e => { setNombre(e.target.value); setError('') }} />
      {error && <p className="em-avi ro" role="alert">{error}</p>}
      {seguro && <p className="em-avi am" role="status">Vas a cambiar de {plural(n, 'pieza', 'piezas')} a {nueva}, con su venta, costo y utilidad.</p>}
      <button type="button" className="pv-btn dm-g" disabled={v.ocupado || (!cambia && valida && nombre.trim() === (it.descripcion || ''))} onClick={guardar}>{v.ocupado ? 'Guardando…' : seguro ? `Sí, son ${plural(nueva, 'pieza', 'piezas')}` : 'Guardar cambios'}</button>
    </Caja>
  )
}
