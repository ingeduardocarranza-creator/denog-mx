'use client'
import { useCallback, useEffect, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { FotoGrande } from '@/app/components/pos/ProductoFoto'
import EditarPedido, { ESTADOS } from './EditarPedido'
import { Campo, fecha, fmt, nombreEntrega } from './Piezas'

const POR_PAGINA = 30
const LIMPIO = { cliente: '', producto: '', fecha: '', estado: 'Todos', entrega: '', categoria: '' }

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

      {editando && <EditarPedido key={editando.id} p={editando} clientes={clientes} entregas={entregas} vendedores={vendedores} categorias={categorias} onCerrar={() => setEditando(null)} onGuardado={() => { setEditando(null); avisar('Cambios guardados.'); cargar() }} />}
      {foto && <FotoGrande foto={foto} onCerrar={() => setFoto(null)} />}
    </>
  )
}
