'use client'
// Editar un pedido. Es la misma ventana en Pedidos, Entregas y Estados de
// cuenta: antes cada una tenía la suya y cada una hacía distinto las cuentas.
// Los precios se escriben por pieza y el total se calcula solo.
import { useState } from 'react'
import { Cerrar, Foto, Interruptor, Ventana } from '@/app/components/catalogo/Piezas'
import { cambiosDe, cuentas, inicial, visto } from '@/lib/pedidos/editar'
import { Campo, Numero, fmt, nombreEntrega } from './Piezas'

const LUGARES = ['Ross', 'Walmart', 'Target', 'Costco', 'Amazon', 'Burlington', 'TJ Maxx', 'Otro']
// Todos los estados que existen en la base. A_MANO son los que se pueden
// poner desde aquí; los demás los pone Empacado.
export const ESTADOS = {
  comprado: ['Comprado', 'pd-azul'], camino: ['En camino', 'pd-ojo'], listo: ['Listo', 'pd-azul'], pendiente: ['Pendiente', 'pd-ojo'],
  empacado: ['Empacado', 'pd-azul'], no_llego: ['No llegó', 'pd-mal'], Entregado: ['Entregado', 'pd-ok'], Cancelado: ['Cancelado', ''],
}
const A_MANO = ['comprado', 'camino', 'listo', 'Entregado', 'Cancelado']
const conActual = (lista, v) => (v && !lista.includes(v) ? [v, ...lista] : lista)
const escrito = n => (n == null ? '' : String(Math.round(n * 100) / 100))
const dinero = n => (n == null ? 'sin dato' : `$${fmt(n)}`)

export default function EditarPedido({ p, foto, clientes, entregas, vendedores, categorias = [], onCerrar, onGuardado }) {
  const imp0 = parseFloat(p.impuesto_pct) || 0
  const [taxTipo, setTaxTipo] = useState(Math.abs(imp0 - 8.6) < 0.01 ? 'arizona' : Math.abs(imp0 - 7.75) < 0.01 ? 'california' : 'denog')
  const [f, setF] = useState(() => inicial(p))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const pon = campo => v => { setError(''); setF(x => ({ ...x, [campo]: v })) }
  const de = campo => e => pon(campo)(e.target.value)
  const c = cuentas(p, f)
  const margen = c.venta > 0 && c.utilidad != null ? c.utilidad / c.venta * 100 : 0
  const cambios = cambiosDe(p, f)
  const nada = !Object.keys(cambios).length

  const guardar = async () => {
    if (!f.descripcion.trim()) { setError('Escribe la descripción.'); return }
    if (!f.cliente_id) { setError('Elige al cliente.'); return }
    if (!c.valida) { setError('Las piezas deben ser un número entero, de 1 en adelante.'); return }
    if (c.venta == null && p.precio_venta != null) { setError('Escribe el precio de venta.'); return }
    if (c.venta < 0 || c.usd < 0) { setError('El precio no puede ser negativo.'); return }
    setGuardando(true)
    setError('')
    const data = await fetch('/api/pedidos/actualizar-pedido', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, ...cambios, visto: visto(p) }),
    }).then(r => r.json()).catch(() => ({ ok: false, mensaje: 'Sin conexión. Intenta otra vez.' }))
    setGuardando(false)
    if (data.ok) onGuardado(data.pedido)
    else setError(data.mensaje || 'No se guardó.')
  }

  return (
    <Ventana ancha titulo="Editar pedido" onCerrar={onCerrar}>
      <div className="pd-editar">
        <div className="pd-top"><h2 className="ct-h2">Editar pedido</h2><Cerrar onClick={onCerrar} /></div>

        <div className="pd-grupo">
          <div className="pd-e-foto" style={{ display: 'flex', gap: 14 }}>
            <Foto url={foto ?? p.imagen_url_firmada} />
            <Campo et="Descripción" clase="pd-crece"><textarea rows={3} value={f.descripcion} onChange={de('descripcion')} /></Campo>
          </div>
          <div className="pd-d2">
            <Campo et="Cliente"><select value={f.cliente_id} onChange={de('cliente_id')}><option value="">Elige al cliente</option>{clientes.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Campo>
            <Campo et="Entrega"><select value={f.entrega_id} onChange={de('entrega_id')}><option value="">Sin entrega</option>{entregas.map(e => <option key={e.id} value={e.id}>{nombreEntrega(e)}</option>)}</select></Campo>
            <Campo et="Categoría"><select value={f.categoria} onChange={de('categoria')}><option value="">Sin categoría</option>{conActual(categorias.map(x => x.nombre), p.categoria).map(x => <option key={x}>{x}</option>)}</select></Campo>
            <Campo et="Estado"><select value={f.estado} onChange={de('estado')}>{conActual(A_MANO, p.estado).map(s => <option key={s} value={s}>{ESTADOS[s]?.[0] || s}</option>)}</select></Campo>
          </div>
          {('entrega_id' in cambios || 'cliente_id' in cambios) && <p className="pd-msg pd-aviso">Los anticipos no se mueven con el artículo: se quedan en el cliente y la entrega donde se pagaron.</p>}
        </div>

        <div className="pd-grupo">
          <h3>Precio y costo, por pieza</h3>
          <div className="pd-d3">
            <Numero et="Venta, pesos" valor={f.venta ?? escrito(c.ventaU)} onCambiar={pon('venta')} step="0.01" min="0" />
            <Numero et="Costo, dólares" valor={f.usd ?? escrito(c.usdU)} onCambiar={pon('usd')} step="0.01" min="0" />
            <Numero et="Piezas" falta={!c.valida} valor={f.cantidad} onCambiar={pon('cantidad')} inputMode="numeric" min="1" />
          </div>
          <div className="pd-d2">
            <Campo et="Tipo de cambio"><input type="number" inputMode="decimal" step="0.01" value={f.tipo_cambio} onChange={de('tipo_cambio')} /></Campo>
            <Campo et="Impuesto"><select value={taxTipo} onChange={e => { setTaxTipo(e.target.value); pon('impuesto_pct')({ arizona: 8.6, california: 7.75 }[e.target.value] ?? '') }}><option value="arizona">Arizona 8.6%</option><option value="california">California 7.75%</option><option value="denog">Tax Denog</option></select></Campo>
            {taxTipo === 'denog' && <Campo et="Porcentaje Tax Denog"><input type="number" inputMode="decimal" step="0.01" placeholder="Ej. 10.5" value={f.impuesto_pct} onChange={de('impuesto_pct')} /></Campo>}
          </div>
          <div className={`pd-cuenta ${c.utilidad == null ? 'pd-ojo' : ''}`} role="status">
            <span>{c.n === 1 ? 'Venta' : `Venta de las ${c.n}`} <b>{dinero(c.venta)}</b></span>
            <span>Te cuesta <b>{dinero(c.costo)}</b></span>
            {c.utilidad != null && <span className={c.utilidad >= 0 ? 'pd-g' : 'pd-pierde'}>{c.utilidad >= 0 ? 'Ganas' : 'Pierdes'} <b>${fmt(Math.abs(c.utilidad))}</b> ({margen.toFixed(1)}%)</span>}
          </div>
          {c.n !== c.antes && p.estado === 'empacado' && <p className="pd-msg pd-aviso">Ya estaba empacado. Habrá que contar sus piezas otra vez en Empacado.</p>}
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
          <button type="button" className="pv-btn" disabled={guardando || nada} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </div>
    </Ventana>
  )
}
