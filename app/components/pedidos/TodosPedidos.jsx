'use client'
import { useCallback, useEffect, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Cerrar, Foto, Interruptor, Ventana } from '@/app/components/catalogo/Piezas'
import { FotoGrande } from '@/app/components/pos/ProductoFoto'
import { Campo, Numero, fecha, fmt, nombreEntrega } from './Piezas'

const POR_PAGINA = 30
const LUGARES = ['Ross', 'Walmart', 'Target', 'Costco', 'Amazon', 'Burlington', 'TJ Maxx', 'Otro']
// Todos los estados que existen en la base. A_MANO son los que se pueden
// poner desde aquí; los demás los pone Empacado.
const ESTADOS = {
  comprado: ['Comprado', 'pd-azul'], camino: ['En camino', 'pd-ojo'], listo: ['Listo', 'pd-azul'], pendiente: ['Pendiente', 'pd-ojo'],
  empacado: ['Empacado', 'pd-azul'], no_llego: ['No llegó', 'pd-mal'], Entregado: ['Entregado', 'pd-ok'], Cancelado: ['Cancelado', ''],
}
const A_MANO = ['comprado', 'camino', 'listo', 'Entregado', 'Cancelado']
const LIMPIO = { cliente: '', producto: '', fecha: '', estado: 'Todos', entrega: '', categoria: '' }
const conActual = (lista, v) => (v && !lista.includes(v) ? [v, ...lista] : lista)

export default function TodosPedidos({ clientes, entregas, vendedores, categorias, avisar, preguntar }) {
  const [pedidos, setPedidos] = useState(null)
  const [fil, setFil] = useState(LIMPIO)
  const [pagina, setPagina] = useState(1)
  const [editando, setEditando] = useState(null)
  const [foto, setFoto] = useState(null)

  const cargar = useCallback(async () => {
    try {
      const data = await fetch('/api/reportes/pedidos').then(r => r.json())
      if (!data.ok) throw new Error(data.mensaje)
      setPedidos((data.pedidos || []).sort((a, b) => (b.fecha_compra || '').localeCompare(a.fecha_compra || '')))
    } catch (e) {
      setPedidos(l => l || [])
      avisar('No se pudieron cargar los pedidos: ' + (e.message || 'sin conexión'), true)
    }
  }, [avisar])
  useEffect(() => { const t = setTimeout(cargar, 0); return () => clearTimeout(t) }, [cargar])

  const filtra = campo => e => { const v = e.target ? e.target.value : e; setFil(x => ({ ...x, [campo]: v })); setPagina(1) }
  const visibles = (pedidos || []).filter(p => {
    if (fil.cliente && !p.clientes?.nombre?.toLowerCase().includes(fil.cliente.toLowerCase())) return false
    if (fil.producto && !p.descripcion?.toLowerCase().includes(fil.producto.toLowerCase())) return false
    if (fil.fecha && p.fecha_compra !== fil.fecha) return false
    if (fil.estado !== 'Todos' && p.estado !== fil.estado) return false
    if (fil.entrega === 'sin_entrega' && p.entrega_id) return false
    if (fil.entrega && fil.entrega !== 'sin_entrega' && String(p.entrega_id) !== String(fil.entrega)) return false
    if (fil.categoria && p.categoria !== fil.categoria) return false
    return true
  })
  const paginas = Math.max(1, Math.ceil(visibles.length / POR_PAGINA))
  const desde = (pagina - 1) * POR_PAGINA
  const lista = visibles.slice(desde, desde + POR_PAGINA)

  const eliminar = async p => {
    if (!(await preguntar({ titulo: '¿Eliminar este pedido?', texto: `«${p.descripcion || 'Sin descripción'}» de ${p.clientes?.nombre || 'sin cliente'}. Esta acción no se puede deshacer.`, si: 'Eliminar', peligro: true }))) return
    const data = await fetch('/api/pedidos/actualizar-pedido', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }),
    }).then(r => r.json()).catch(() => ({ ok: false, mensaje: 'sin conexión' }))
    if (data.ok) { avisar('Pedido eliminado.'); cargar() } else avisar('No se eliminó: ' + data.mensaje, true)
  }

  const cambio = (
    <div className="pd-pag">
      <button type="button" className="pv-claro" disabled={pagina === 1} onClick={() => setPagina(n => n - 1)}>Anterior</button>
      <span>{pagina} de {paginas}</span>
      <button type="button" className="pv-claro" disabled={pagina >= paginas} onClick={() => setPagina(n => n + 1)}>Siguiente</button>
    </div>
  )

  return (
    <>
      <section className="pv-vidrio pd-barra">
        <div className="pd-filtros">
          <Campo et="Cliente"><input value={fil.cliente} placeholder="Buscar" onChange={filtra('cliente')} /></Campo>
          <Campo et="Producto"><input value={fil.producto} placeholder="Buscar" onChange={filtra('producto')} /></Campo>
          <Campo et="Entrega">
            <select value={fil.entrega} onChange={filtra('entrega')}>
              <option value="">Todas</option>
              <option value="sin_entrega">Sin entrega asignada</option>
              {entregas.map(e => <option key={e.id} value={e.id}>{nombreEntrega(e)}</option>)}
            </select>
          </Campo>
          <Campo et="Fecha de compra"><input type="date" value={fil.fecha} onChange={filtra('fecha')} /></Campo>
          <Campo et="Categoría">
            <select value={fil.categoria} onChange={filtra('categoria')}>
              <option value="">Todas</option>
              {categorias.map(c => <option key={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
        </div>
        <div className="pd-chips">
          {[['Todos', 'Todos'], ...Object.entries(ESTADOS).map(([k, v]) => [k, v[0]])].map(([k, n]) => (
            <button key={k} type="button" className="ct-cat" aria-pressed={fil.estado === k} onClick={() => filtra('estado')(k)}>{n}</button>
          ))}
          <button type="button" className="ct-liga pd-fin" onClick={() => { setFil(LIMPIO); setPagina(1) }}>Limpiar filtros</button>
          <button type="button" className="ct-liga" onClick={cargar}>Recargar</button>
        </div>
      </section>

      {!pedidos ? <section className="pv-vidrio ct-nada"><p className="ct-h2">Cargando pedidos…</p></section>
        : !lista.length ? <section className="pv-vidrio ct-nada"><p className="ct-h2">Sin resultados con esos filtros</p></section>
          : (
            <>
              <div className="pd-fila pd-cuantos"><span>{desde + 1} a {desde + lista.length} de {visibles.length.toLocaleString('es-MX')} pedidos</span></div>
              <section className="pv-vidrio" style={{ padding: 10 }}>
                <div className="pd-ren pd-enc2" aria-hidden>
                  <span /><span>Cliente</span><span className="pd-de">Producto</span><span className="pd-r pd-s pd-oc">Piezas</span><span className="pd-r pd-s pd-oc">Costo</span><span className="pd-r">Venta</span><span>Estado</span><span />
                </div>
                {lista.map(p => {
                  const [nombre, tono] = ESTADOS[p.estado] || [p.estado || '—', '']
                  return (
                    <div key={p.id} className="pd-ren">
                      {p.imagen_url_firmada
                        ? <button type="button" className="pd-foto" aria-label="Ver la foto en grande" onClick={() => setFoto({ url: p.imagen_url_firmada, descripcion: p.descripcion || 'Foto' })}><Foto url={p.imagen_url_firmada} /></button>
                        : <span className="pd-foto"><Foto /></span>}
                      <div><b>{p.clientes?.nombre || '—'}</b><small>{fecha(p.fecha_compra)}</small></div>
                      <div className="pd-de">{p.descripcion || '—'}{p.apartado_fragil && <> <span className="pd-sello pd-ojo">Apartado / frágil</span></>}</div>
                      <div className="pd-r pd-s pd-oc">{p.cantidad ?? 1}</div>
                      <div className="pd-r pd-s pd-oc">{p.precio_usd != null ? `US$${fmt(p.precio_usd)}` : '—'}</div>
                      <div className="pd-r pd-v">{p.precio_venta != null ? `$${fmt(p.precio_venta)}` : '—'}</div>
                      <div className="pd-es"><span className={`pd-sello ${tono}`}>{nombre}</span></div>
                      <div className="pd-ac">
                        <button type="button" className="pd-ic" aria-label={`Editar ${p.descripcion || 'pedido'}`} onClick={() => setEditando(p)}><Pencil size={18} aria-hidden /></button>{' '}
                        <button type="button" className="pd-ic pd-quita" aria-label={`Eliminar ${p.descripcion || 'pedido'}`} onClick={() => eliminar(p)}><Trash2 size={18} aria-hidden /></button>
                      </div>
                    </div>
                  )
                })}
              </section>
              {paginas > 1 && cambio}
            </>
          )}

      {editando && <Editar key={editando.id} p={editando} clientes={clientes} entregas={entregas} vendedores={vendedores} categorias={categorias} onCerrar={() => setEditando(null)} onGuardado={() => { setEditando(null); avisar('Cambios guardados.'); cargar() }} />}
      {foto && <FotoGrande foto={foto} onCerrar={() => setFoto(null)} />}
    </>
  )
}

function Editar({ p, clientes, entregas, vendedores, categorias, onCerrar, onGuardado }) {
  const impInicial = parseFloat(p.impuesto_pct) || 0
  const tipoInicial = Math.abs(impInicial - 8.6) < 0.01 ? 'arizona' : Math.abs(impInicial - 7.75) < 0.01 ? 'california' : 'denog'
  const [taxTipo, setTaxTipo] = useState(tipoInicial)
  const [taxPct, setTaxPct] = useState(tipoInicial === 'denog' && impInicial > 0 ? String(impInicial) : '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [f, setF] = useState({
    cliente_id: p.cliente_id || '',
    entrega_id: p.entrega_id || '',
    descripcion: p.descripcion || '',
    lugar_compra: p.lugar_compra || '',
    cantidad: p.cantidad ?? 1,
    fecha_compra: p.fecha_compra || '',
    precio_usd: p.precio_usd ?? '',
    tipo_cambio: p.tipo_cambio ?? '',
    impuesto_pct: p.impuesto_pct ?? '',
    costo_mxn: p.costo_mxn ?? '',
    precio_venta: p.precio_venta ?? '',
    utilidad: p.utilidad ?? '',
    notas: p.notas || '',
    estado: p.estado || '',
    vendedor_id: p.vendedor_id || '',
    categoria: p.categoria || '',
    apartado_fragil: p.apartado_fragil || false,
    imagen_url: p.imagen_url || '',
    devuelto: p.devuelto || false,
    devuelto_motivo: p.devuelto_motivo || '',
    reembolso_usd: p.reembolso_usd ?? '',
    reembolso_en: p.reembolso_en ? p.reembolso_en.slice(0, 10) : '',
  })

  const usd = parseFloat(f.precio_usd) || 0
  const tcVal = parseFloat(f.tipo_cambio) || 0
  const impPct = parseFloat(f.impuesto_pct) || 0
  const imp = impPct / 100
  const costoCalc = usd > 0 && tcVal > 0 ? usd * (1 + imp) * tcVal : parseFloat(f.costo_mxn) || 0
  const venta = parseFloat(f.precio_venta) || 0
  const util = venta - costoCalc
  const margen = venta > 0 ? (util / venta) * 100 : 0

  const setTax = (tipo) => {
    const pct = tipo === 'arizona' ? 8.6 : tipo === 'california' ? 7.75 : parseFloat(taxPct) || 0
    const newImp = pct / 100
    const newCosto = usd > 0 && tcVal > 0 ? usd * (1 + newImp) * tcVal : parseFloat(f.costo_mxn) || 0
    const newUtil = venta - newCosto
    setTaxTipo(tipo)
    setF(prev => ({ ...prev, impuesto_pct: pct, costo_mxn: newCosto, utilidad: newUtil }))
  }

  const handleUsd = (val) => {
    const newUsd = parseFloat(val) || 0
    const newCosto = newUsd > 0 && tcVal > 0 ? newUsd * (1 + imp) * tcVal : 0
    const newUtil = venta - newCosto
    setF(prev => ({ ...prev, precio_usd: val, costo_mxn: newCosto || prev.costo_mxn, utilidad: newUtil }))
  }

  const handleTc = (val) => {
    const newTc = parseFloat(val) || 0
    const newCosto = usd > 0 && newTc > 0 ? usd * (1 + imp) * newTc : 0
    const newUtil = venta - newCosto
    setF(prev => ({ ...prev, tipo_cambio: val, costo_mxn: newCosto || prev.costo_mxn, utilidad: newUtil }))
  }

  const handleDenogPct = (val) => {
    setTaxPct(val)
    const pct = parseFloat(val) || 0
    const newImp = pct / 100
    const newCosto = usd > 0 && tcVal > 0 ? usd * (1 + newImp) * tcVal : parseFloat(f.costo_mxn) || 0
    const newUtil = venta - newCosto
    setF(prev => ({ ...prev, impuesto_pct: pct, costo_mxn: newCosto, utilidad: newUtil }))
  }

  const handleVenta = (val) => {
    const newVenta = parseFloat(val) || 0
    const newUtil = newVenta - costoCalc
    setF(prev => ({ ...prev, precio_venta: val, utilidad: newUtil }))
  }

  const guardar = async () => {
    setGuardando(true)
    setError('')
    const data = await fetch('/api/pedidos/actualizar-pedido', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      // El servidor escribe todo el renglón: el empaque va incluido para que no
      // se borre, y lo que quedó vacío va como nulo, no como texto vacío.
      body: JSON.stringify({ id: p.id, tipo_empaque: p.tipo_empaque, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === '' ? null : v])) }),
    }).then(r => r.json()).catch(() => ({ ok: false, mensaje: 'Sin conexión. Intenta otra vez.' }))
    setGuardando(false)
    if (data.ok) onGuardado()
    else setError(data.mensaje || 'No se guardó.')
  }

  const pon = campo => v => setF(x => ({ ...x, [campo]: v }))
  const de = campo => e => pon(campo)(e.target.value)
  return (
    <Ventana ancha titulo="Editar pedido" onCerrar={onCerrar}>
      <div className="pd-editar">
        <div className="pd-top"><h2 className="ct-h2">Editar pedido</h2><Cerrar onClick={onCerrar} /></div>

        <div className="pd-grupo">
          <div className="pd-e-foto" style={{ display: 'flex', gap: 14 }}>
            <Foto url={p.imagen_url_firmada} />
            <Campo et="Descripción" clase="pd-crece"><textarea rows={3} value={f.descripcion} onChange={de('descripcion')} /></Campo>
          </div>
          <div className="pd-d2">
            <Campo et="Cliente"><select value={f.cliente_id} onChange={de('cliente_id')}><option value="">Elige al cliente</option>{clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Campo>
            <Campo et="Entrega"><select value={f.entrega_id} onChange={de('entrega_id')}><option value="">Sin entrega</option>{entregas.map(e => <option key={e.id} value={e.id}>{nombreEntrega(e)}</option>)}</select></Campo>
            <Campo et="Categoría"><select value={f.categoria} onChange={de('categoria')}><option value="">Sin categoría</option>{conActual(categorias.map(c => c.nombre), p.categoria).map(c => <option key={c}>{c}</option>)}</select></Campo>
            <Campo et="Estado"><select value={f.estado} onChange={de('estado')}>{conActual(A_MANO, p.estado).map(s => <option key={s} value={s}>{ESTADOS[s]?.[0] || s}</option>)}</select></Campo>
          </div>
        </div>

        <div className="pd-grupo">
          <h3>Precio y costo</h3>
          <div className="pd-d3">
            <Numero et="Venta, pesos" valor={f.precio_venta} onCambiar={handleVenta} step="0.01" />
            <Numero et="Costo, dólares" valor={f.precio_usd} onCambiar={handleUsd} step="0.01" />
            <Numero et="Piezas" valor={f.cantidad} onCambiar={pon('cantidad')} />
          </div>
          <div className="pd-d2">
            <Campo et="Tipo de cambio"><input type="number" inputMode="decimal" step="0.01" value={f.tipo_cambio} onChange={e => handleTc(e.target.value)} /></Campo>
            <Campo et="Impuesto"><select value={taxTipo} onChange={e => setTax(e.target.value)}><option value="arizona">Arizona 8.6%</option><option value="california">California 7.75%</option><option value="denog">Tax Denog</option></select></Campo>
            {taxTipo === 'denog' && <Campo et="Porcentaje Tax Denog"><input type="number" inputMode="decimal" step="0.01" placeholder="Ej. 10.5" value={taxPct} onChange={e => handleDenogPct(e.target.value)} /></Campo>}
          </div>
          <div className={`pd-cuenta ${costoCalc > 0 && venta > 0 ? '' : 'pd-ojo'}`}>
            <span>Te cuesta <b>{costoCalc > 0 ? `$${fmt(costoCalc)}` : 'sin dato'}</b></span>
            {costoCalc > 0 && venta > 0 && <span className={util >= 0 ? 'pd-g' : 'pd-pierde'}>{util >= 0 ? 'Ganas' : 'Pierdes'} <b>${fmt(Math.abs(util))}</b> ({margen.toFixed(1)}%)</span>}
          </div>
        </div>

        <div className="pd-grupo">
          <h3>Compra</h3>
          <div className="pd-dia-f">
            <Campo et="Tienda"><select value={f.lugar_compra} onChange={de('lugar_compra')}><option value="">Sin tienda</option>{conActual(LUGARES, p.lugar_compra).map(l => <option key={l}>{l}</option>)}</select></Campo>
            <Campo et="Fecha"><input type="date" value={f.fecha_compra} onChange={de('fecha_compra')} /></Campo>
            <Campo et="Vendedor" clase="pd-an2"><select value={f.vendedor_id} onChange={de('vendedor_id')}><option value="">Ninguno</option>{vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}</select></Campo>
            <Campo et="Notas" clase="pd-an3"><input value={f.notas} placeholder="Opcional" onChange={de('notas')} /></Campo>
          </div>
          <div>
            <Interruptor titulo="Apartado / frágil" puesto={f.apartado_fragil} onCambiar={pon('apartado_fragil')} />
            <Interruptor titulo="Se devolvió a la tienda" detalle="Guarda el motivo y el reembolso" puesto={f.devuelto} onCambiar={pon('devuelto')} />
          </div>
          {f.devuelto && (
            <div className="pd-dia-f">
              <Campo et="Motivo" clase="pd-an2"><input value={f.devuelto_motivo} placeholder="Ej. venía dañado" onChange={de('devuelto_motivo')} /></Campo>
              <Campo et="Reembolso, dólares"><input type="number" inputMode="decimal" step="0.01" value={f.reembolso_usd} onChange={de('reembolso_usd')} /></Campo>
              <Campo et="Fecha del reembolso"><input type="date" value={f.reembolso_en} onChange={de('reembolso_en')} /></Campo>
            </div>
          )}
        </div>

        {error && <p className="pd-msg pd-mal" role="alert">{error}</p>}
        <div className="pd-botones">
          <button type="button" className="pv-claro" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="pv-btn" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </div>
    </Ventana>
  )
}
