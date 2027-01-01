'use client'
import { useState } from 'react'
import { Camera, Check, Sparkles } from 'lucide-react'
import { Interruptor } from '@/app/components/catalogo/Piezas'
import { BuscaCliente, Campo, Numero, fmt, hoyLocal, nombreEntrega } from './Piezas'

const LUGARES = ['Ross', 'TJ Maxx', 'Marshalls', 'Target', 'Walmart', 'Costco', 'Old Navy', 'Otro']

// Captura de un pedido a mano. `inicial` es lo que mandó el Cotizador, si viene de ahí.
export default function CapturaUno({ inicial, clientes, onCliente, entregas, vendedores, categorias, avisar }) {
  const [tc, setTc] = useState(inicial?.tc || 19.45)
  const [estado, setEstado] = useState(inicial ? ({ 8.6: 'az', 7.75: 'ca' })[inicial.pct] || 'otro' : 'az')
  const [form, setForm] = useState({
    cliente_id: '', entrega_id: '', descripcion: '', categoria: '',
    lugar_compra: 'Ross', cantidad: 1, fecha_compra: hoyLocal(),
    precio_usd: '', precio_venta_unitario: '', notas: '',
    vendedor_id: '', imagen_url: '',
    ...(inicial && { descripcion: inicial.descripcion || '', cantidad: inicial.cantidad || 1, precio_usd: inicial.precio_usd, precio_venta_unitario: inicial.precio_venta_unitario })
  })
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [sugiriendoIA, setSugiriendoIA] = useState(false)
  const [cargando, setCargando] = useState(false)

  const impPct = estado === 'az' ? 8.6 : estado === 'ca' ? 7.75 : Number(inicial?.pct) || 0
  const imp = impPct / 100
  const usd = parseFloat(form.precio_usd) || 0
  const ventaUnitaria = parseFloat(form.precio_venta_unitario) || 0
  const cantidad = parseInt(form.cantidad) || 1

  const costoBaseUnitario = usd * tc
  const impMonto = costoBaseUnitario * imp
  const costoUnitario = costoBaseUnitario + impMonto

  const costoTotal = costoUnitario * cantidad
  const ventaTotal = ventaUnitaria * cantidad
  const util = ventaTotal - costoTotal
  const margen = ventaTotal > 0 ? (util / ventaTotal) * 100 : 0

  const sugerirConIA = async (url) => {
    const imagenUrl = url || form.imagen_url
    if (!imagenUrl) return
    setSugiriendoIA(true)
    try {
      const res = await fetch('/api/pedidos/sugerir-nombre', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagen_url: imagenUrl }),
      }).then(r => r.json())
      if (res.ok) {
        setForm(f => ({
          ...f,
          descripcion: res.descripcion || f.descripcion,
          categoria: res.categoria || f.categoria,
        }))
      } else {
        avisar('Error IA: ' + (res.mensaje || 'sin respuesta'), true)
      }
    } catch (err) {
      avisar('No se pudo conectar con la IA: ' + err.message, true)
    } finally {
      setSugiriendoIA(false)
    }
  }

  const subirFotoPedido = async (file) => {
    if (!file || !file.type.startsWith('image/')) return
    if (file.size > 15 * 1024 * 1024) { avisar('La foto pesa más de 15 MB.', true); return }
    setSubiendoFoto(true)
    try {
      const datos = await fetch('/api/catalogo/subir-imagen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: file.type, carpeta: 'pedidos' }),
      }).then(r => r.json())
      if (!datos.ok) throw new Error(datos.mensaje)
      const formData = new FormData()
      formData.append('', file, file.name)
      const up = await fetch(datos.signedUrl, { method: 'PUT', body: formData })
      if (!up.ok) throw new Error('Error al subir')
      setForm(f => ({ ...f, imagen_url: datos.publicUrl }))
      sugerirConIA(datos.publicUrl)
    } catch (err) {
      avisar('Error al subir la foto: ' + err.message, true)
    } finally {
      setSubiendoFoto(false)
    }
  }

  const guardar = async (capturarOtro = false) => {
    if (!form.cliente_id || !form.entrega_id || !form.descripcion) {
      avisar('Cliente, entrega y descripción son obligatorios.', true); return
    }
    setCargando(true)
    const res = await fetch('/api/pedidos/crear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cliente_id: form.cliente_id,
        entrega_id: form.entrega_id,
        descripcion: form.descripcion,
        categoria: form.categoria || null,
        lugar_compra: form.lugar_compra,
        cantidad: parseInt(form.cantidad) || 1,
        fecha_compra: form.fecha_compra || hoyLocal(),
        // En la base los dólares van por el TOTAL del renglón, como la venta y el
        // costo en pesos; aquí se capturan por pieza.
        precio_usd: Math.round(usd * cantidad * 100) / 100,
        tipo_cambio: tc,
        impuesto_pct: impPct,
        costo_mxn: costoTotal,
        precio_venta: ventaTotal,
        utilidad: util,
        notas: form.notas,
        vendedor_id: form.vendedor_id || null,
        imagen_url: form.imagen_url || null,
        // Antes la casilla se marcaba pero no se mandaba.
        apartado_fragil: !!form.apartado_fragil
      })
    })
    const data = await res.json()
    if (data.ok) {
      avisar('Pedido guardado.')
      if (capturarOtro) {
        setForm({
          cliente_id: form.cliente_id,
          entrega_id: form.entrega_id,
          descripcion: '',
          categoria: form.categoria,
          lugar_compra: form.lugar_compra,
          cantidad: 1,
          fecha_compra: form.fecha_compra,
          precio_usd: '',
          precio_venta_unitario: '',
          notas: '',
          vendedor_id: form.vendedor_id,
          imagen_url: ''
        })
      } else {
        setForm({
          cliente_id: '', entrega_id: '', descripcion: '', categoria: '',
          lugar_compra: 'Ross', cantidad: 1, fecha_compra: hoyLocal(),
          precio_usd: '', precio_venta_unitario: '', notas: '',
          vendedor_id: '', imagen_url: ''
        })
      }
    } else {
      avisar(data.mensaje || 'No se guardó.', true)
    }
    setCargando(false)
  }

  const pon = campo => v => setForm(f => ({ ...f, [campo]: v }))
  const de = campo => e => pon(campo)(e.target.value)
  return (
    <div className="pd-cap">
      <section className="pv-vidrio pd-form">
        {form.imagen_url ? (
          <div className="pd-form">
            <img src={form.imagen_url} alt="Producto" className="pd-unafoto" />
            <div className="pd-botones">
              <button type="button" className="pv-claro pd-quita" onClick={() => pon('imagen_url')('')}>Quitar foto</button>
              <button type="button" className="pv-claro" disabled={sugiriendoIA} onClick={() => sugerirConIA()}><Sparkles size={18} aria-hidden />{sugiriendoIA ? 'Analizando…' : form.descripcion ? 'Analizar otra vez' : 'Sugerir nombre con IA'}</button>
            </div>
          </div>
        ) : (
          <label className="pd-suelta" tabIndex={0} style={{ cursor: 'pointer' }}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) subirFotoPedido(f) }}
            onPaste={e => { const f = e.clipboardData.files[0]; if (f) subirFotoPedido(f) }}>
            <Camera size={34} aria-hidden />{subiendoFoto ? 'Subiendo la foto…' : 'Foto del producto'}
            <small>Toca, arrastra o pega. La IA sugiere el nombre y la categoría.</small>
            <input type="file" accept="image/*" hidden disabled={subiendoFoto} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) subirFotoPedido(f) }} />
          </label>
        )}
        <Campo et="Descripción"><input value={form.descripcion} onChange={de('descripcion')} placeholder="Ej. Pantalón Nine West talla 10 azul oscuro" /></Campo>
        <div className="pd-d2">
          <BuscaCliente clientes={clientes} clienteId={form.cliente_id} onElegir={id => pon('cliente_id')(id || '')} onCreado={onCliente} />
          <Campo et="Entrega">
            <select value={form.entrega_id} onChange={de('entrega_id')}>
              <option value="">Elige la entrega</option>
              {entregas.map(e => <option key={e.id} value={e.id}>{nombreEntrega(e)}</option>)}
            </select>
          </Campo>
        </div>
        <div className="pd-d3">
          <Numero et="Venta por pieza, pesos" valor={form.precio_venta_unitario} onCambiar={pon('precio_venta_unitario')} placeholder="0" />
          <Numero et="Costo por pieza, dólares" valor={form.precio_usd} onCambiar={pon('precio_usd')} placeholder="0.00" step="0.01" />
          <Numero et="Piezas" valor={form.cantidad} onCambiar={pon('cantidad')} min="1" />
        </div>
        <div className="pd-dia-f">
          <Campo et="Categoría">
            <select value={form.categoria} onChange={de('categoria')}>
              <option value="">Sin categoría</option>
              {categorias.map(c => <option key={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
          <Campo et="Tienda"><select value={form.lugar_compra} onChange={de('lugar_compra')}>{LUGARES.map(l => <option key={l}>{l}</option>)}</select></Campo>
          <Campo et="Fecha de compra"><input type="date" value={form.fecha_compra} onChange={de('fecha_compra')} /></Campo>
          <Campo et="Vendedor">
            <select value={form.vendedor_id} onChange={de('vendedor_id')}>
              <option value="">¿Quién lo tomó?</option>
              {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </Campo>
          <Campo et="Notas internas" clase="pd-an3"><input value={form.notas} onChange={de('notas')} placeholder="Opcional" /></Campo>
        </div>
        <Interruptor titulo="Apartado / frágil" detalle="Se avisa al empacar y al entregar" puesto={form.apartado_fragil} onCambiar={pon('apartado_fragil')} />
      </section>

      <aside className="pv-vidrio pv-lado" style={{ padding: 18 }}>
        <div className="pd-d2" style={{ marginBottom: 14 }}>
          <Campo et="Tipo de cambio"><input type="number" inputMode="decimal" step="0.01" value={Number.isNaN(tc) ? '' : tc} onChange={e => setTc(parseFloat(e.target.value))} /></Campo>
          <Campo et="Impuesto"><select value={estado} onChange={e => setEstado(e.target.value)}><option value="az">Arizona 8.6%</option><option value="ca">California 7.75%</option>{inicial && ![8.6, 7.75].includes(inicial.pct) && <option value="otro">{inicial.pct ? `Otro ${inicial.pct}%` : 'Sin impuesto'}</option>}</select></Campo>
        </div>
        <div className="pd-desg">
          <h2 className="ct-h2">Cómo queda</h2>
          {costoUnitario > 0 ? (
            <>
              <p>Precio en pesos <b>${fmt(costoBaseUnitario)}</b></p>
              <p>Impuesto {impPct}% <b>${fmt(impMonto)}</b></p>
              <p>Costo por pieza <b>${fmt(costoUnitario)}</b></p>
              <p>Costo total ({cantidad}) <b>${fmt(costoTotal)}</b></p>
              <p>Venta total <b>${fmt(ventaTotal)}</b></p>
              <p className={`pd-tot ${util < 0 ? 'pd-pierde' : ''}`}>{util < 0 ? 'Pierdes' : 'Ganas'} <b>${fmt(Math.abs(util))}</b></p>
              <p>Margen <b>{margen.toFixed(1)}%</b></p>
            </>
          ) : <p>Escribe el costo en dólares y aquí sale la ganancia.</p>}
        </div>
        <button type="button" className="pv-btn pv-cobrar" style={{ marginTop: 14 }} disabled={cargando} onClick={() => guardar(false)}><Check size={20} aria-hidden />{cargando ? 'Guardando…' : 'Guardar pedido'}</button>
        <button type="button" className="pv-claro" style={{ width: '100%', marginTop: 9 }} disabled={cargando} onClick={() => guardar(true)}>Guardar y capturar otro</button>
      </aside>
    </div>
  )
}
