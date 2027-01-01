'use client'
// Captura de varias fotos en una pasada: datos del día, fotos, revisar y listo.
import { useState, useEffect, useRef, useCallback } from 'react'
import { Camera, Check } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { BuscaCliente, Campo, DatosDelDia, Numero, fmt, hoyLocal } from './Piezas'

const LUGARES = ['Ross', 'TJ Maxx', 'Marshalls', 'Target', 'Walmart', 'Costco', 'Old Navy', 'Otro']
const PASOS = ['Datos del día', 'Elegir fotos', 'Revisar', 'Listo']

export default function CapturaLote({ avisar, onTerminar }) {
  const [paso, setPaso] = useState(1)

  const [entregas, setEntregas] = useState([])
  const [clientes, setClientes] = useState([])
  const [vendedores, setVendedores] = useState([])
  const [categorias, setCategorias] = useState([])

  const [config, setConfig] = useState({
    tipo_cambio: '', impuesto_pct: '8.6', lugar_compra: 'Ross',
    fecha_compra: hoyLocal(), entrega_id: '', vendedor_id: ''
  })

  const [cola, setCola] = useState([])
  const colaRef = useRef([])
  const procesandoRef = useRef(new Set())
  useEffect(() => { colaRef.current = cola }, [cola])

  const [indice, setIndice] = useState(0)
  const [form, setForm] = useState({ cliente_id: '', cantidad: 1, precio_usd: '', precio_venta: '', descripcion: '', categoria: '' })
  const [guardando, setGuardando] = useState(false)
  const [salvados, setSalvados] = useState({})
  const [editando, setEditando] = useState(false)

  useEffect(() => {
    Promise.all([
      fetch('/api/entregas').then(r => r.json()),
      fetch('/api/clientes/listar').then(r => r.json()),
      fetch('/api/categorias').then(r => r.json()),
    ]).then(([e, c, cat]) => {
      if (e.ok) setEntregas(e.entregas || [])
      if (c.ok) {
        setClientes(c.clientes || [])
        setVendedores((c.clientes || []).filter(x => ['admin', 'vendedor'].includes(x.rol)))
      }
      if (cat.ok) setCategorias(cat.categorias || [])
    })
  }, [])

  const tc = parseFloat(config.tipo_cambio) || 0
  const imp = parseFloat(config.impuesto_pct) || 0
  const cant = Number(form.cantidad) || 1
  const usdUnit = parseFloat(form.precio_usd) || 0
  const costoMxnUnit = usdUnit > 0 && tc > 0 ? usdUnit * (1 + imp / 100) * tc : 0
  const costoMxn = costoMxnUnit * cant
  const ventaUnit = parseFloat(form.precio_venta) || 0
  const venta = ventaUnit * cant
  const usd = usdUnit * cant
  const utilidad = venta > 0 && costoMxn > 0 ? venta - costoMxn : 0

  const procesarFoto = useCallback(async (idx) => {
    if (procesandoRef.current.has(idx)) return
    const foto = colaRef.current[idx]
    if (!foto || foto.estado !== 'pendiente') return
    procesandoRef.current.add(idx)
    setCola(p => p.map((f, i) => i === idx ? { ...f, estado: 'subiendo' } : f))
    try {
      const d = await fetch('/api/catalogo/subir-imagen', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: foto.file.type, carpeta: 'pedidos' })
      }).then(r => r.json())
      if (!d.ok) throw new Error(d.mensaje)
      const fd = new FormData()
      fd.append('', foto.file, foto.file.name)
      const up = await fetch(d.signedUrl, { method: 'PUT', body: fd })
      if (!up.ok) throw new Error('Error al subir')
      setCola(p => p.map((f, i) => i === idx ? { ...f, estado: 'analizando', imagen_url: d.publicUrl } : f))
      const res = await fetch('/api/pedidos/sugerir-nombre', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagen_url: d.publicUrl })
      }).then(r => r.json())
      setCola(p => p.map((f, i) => i === idx ? {
        ...f, estado: 'listo', imagen_url: d.publicUrl,
        descripcion: res.ok ? (res.descripcion || '') : '',
        categoria: res.ok ? (res.categoria || '') : '',
      } : f))
    } catch (err) {
      setCola(p => p.map((f, i) => i === idx ? { ...f, estado: 'error', error: err.message } : f))
    } finally {
      procesandoRef.current.delete(idx)
    }
  }, [])

  // Disparar procesamiento de foto actual y la siguiente
  useEffect(() => {
    if (paso !== 3) return
    ;[indice, indice + 1].forEach(idx => {
      if (idx < colaRef.current.length) procesarFoto(idx)
    })
  }, [paso, indice, procesarFoto])

  // Cuando la foto actual queda lista, pre-llenar el form (solo si no estamos editando)
  useEffect(() => {
    if (paso !== 3 || editando) return
    const foto = cola[indice]
    if (foto?.estado === 'listo' || foto?.estado === 'error') {
      setForm({ cliente_id: '', cantidad: 1, precio_usd: '', precio_venta: '', descripcion: foto?.descripcion || '', categoria: foto?.categoria || '' })
    }
  }, [cola[indice]?.estado, indice, paso, editando])

  const handleFiles = files => {
    const arr = Array.from(files).filter(f => f.type.startsWith('image/'))
    if (!arr.length) return
    setCola(arr.map(file => ({
      id: Math.random().toString(36).slice(2),
      file, localUrl: URL.createObjectURL(file),
      estado: 'pendiente', imagen_url: '', descripcion: '', categoria: '', error: ''
    })))
    setSalvados({})
    setIndice(0)
    setEditando(false)
  }

  const avanzar = () => {
    const sig = indice + 1
    if (sig >= cola.length) setPaso(4)
    else { setIndice(sig); setEditando(false) }
  }

  const saltar = () => avanzar()

  const regresar = () => {
    if (indice === 0) return
    const prev = indice - 1
    setIndice(prev)
    setEditando(true)
    const saved = salvados[prev]
    if (saved) {
      setForm({
        cliente_id: saved.cliente_id || '',
        cantidad: saved.cantidad || 1,
        precio_usd: saved._precio_usd_unit ?? '',
        precio_venta: saved._precio_venta_unit ?? '',
        descripcion: saved.descripcion || '',
        categoria: saved.categoria || '',
      })
    } else {
      const foto = cola[prev]
      setForm({ cliente_id: '', cantidad: 1, precio_usd: '', precio_venta: '', descripcion: foto?.descripcion || '', categoria: foto?.categoria || '' })
    }
  }

  const confirmar = async () => {
    if (!form.cliente_id) { avisar('Elige un cliente.', true); return }
    if (!form.precio_venta) { avisar('Falta el precio de venta.', true); return }
    setGuardando(true)
    const body = {
      cliente_id: form.cliente_id,
      entrega_id: config.entrega_id || null,
      vendedor_id: config.vendedor_id || null,
      descripcion: form.descripcion,
      categoria: form.categoria || null,
      lugar_compra: config.lugar_compra,
      cantidad: cant,
      fecha_compra: config.fecha_compra,
      precio_usd: usd || null,
      tipo_cambio: tc || null,
      impuesto_pct: imp || null,
      costo_mxn: costoMxn || null,
      precio_venta: venta,
      utilidad: utilidad || null,
      imagen_url: cola[indice]?.imagen_url || null,
      notas: null,
    }
    // _unit fields stored only in salvados for form restoration when going back
    const salvadoExtra = { _precio_usd_unit: usdUnit, _precio_venta_unit: ventaUnit }
    try {
      if (editando && salvados[indice]) {
        const res = await fetch('/api/pedidos/actualizar-pedido', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: salvados[indice].id, ...body })
        }).then(r => r.json())
        if (res.ok) {
          setSalvados(p => ({ ...p, [indice]: { ...body, ...salvadoExtra, id: salvados[indice].id } }))
          setEditando(false)
          avanzar()
        } else avisar('No se guardó: ' + res.mensaje, true)
      } else {
        const res = await fetch('/api/pedidos/crear', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }).then(r => r.json())
        if (res.ok) {
          setSalvados(p => ({ ...p, [indice]: { ...body, ...salvadoExtra, id: res.pedido.id } }))
          avanzar()
        } else avisar('No se guardó: ' + res.mensaje, true)
      }
    } catch (err) { avisar('No se guardó: ' + err.message, true) }
    setGuardando(false)
  }

  const totalGuardados = Object.keys(salvados).length
  const fotoActual = cola[indice]
  const fotoSig = cola[indice + 1]
  const procesando = fotoActual?.estado === 'subiendo' || fotoActual?.estado === 'analizando'
  const fotoDisplay = fotoActual?.imagen_url || fotoActual?.localUrl

  const pon = campo => v => setForm(f => ({ ...f, [campo]: v }))
  const elegirFotos = (clase, texto) => (
    <label className={clase} style={{ cursor: 'pointer' }}>{texto}
      <input type="file" accept="image/*" multiple hidden onChange={e => handleFiles(e.target.files)} />
    </label>
  )

  return (
    <section className="pv-vidrio pd-lote">
      <div className="pd-pasos">
        {PASOS.map((n, i) => <div key={n} aria-current={paso === i + 1 ? 'step' : undefined}><i>{paso > i + 1 ? <Check size={17} aria-hidden /> : i + 1}</i>{n}</div>)}
      </div>

      {paso === 1 && (
        <>
          <DatosDelDia config={config} setConfig={setConfig} lugares={LUGARES} entregas={entregas.filter(e => e.estado === 'futura')} />
          <Campo et="Vendedor que tomó los encargos">
            <select value={config.vendedor_id} onChange={e => setConfig(p => ({ ...p, vendedor_id: e.target.value }))}>
              <option value="">Elige al vendedor</option>
              {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </Campo>
          <button type="button" className="pv-btn pv-cobrar" onClick={() => {
            if (!config.tipo_cambio) { avisar('Falta el tipo de cambio.', true); return }
            if (!config.entrega_id) { avisar('Elige la entrega.', true); return }
            setPaso(2)
          }}>Continuar a las fotos</button>
        </>
      )}

      {paso === 2 && (
        <>
          {cola.length === 0
            ? elegirFotos('pd-suelta', <><Camera size={40} aria-hidden />Elige todas las fotos del día<small>Puedes escoger muchas a la vez</small></>)
            : (
              <>
                <h2 className="pd-sep">{cola.length} {cola.length === 1 ? 'foto elegida' : 'fotos elegidas'}</h2>
                <div className="pd-cola">{cola.map(f => <span key={f.id}><img src={f.localUrl} alt="" loading="lazy" /></span>)}</div>
              </>
            )}
          <div className="pd-botones">
            <button type="button" className="pv-claro" onClick={() => setPaso(1)}>Regresar</button>
            {cola.length > 0 && elegirFotos('pv-claro', 'Cambiar fotos')}
            {cola.length > 0 && <button type="button" className="pv-btn" onClick={() => { setPaso(3); setIndice(0) }}>Iniciar captura ({cola.length} {cola.length === 1 ? 'foto' : 'fotos'})</button>}
          </div>
        </>
      )}

      {paso === 3 && (
        <>
          <div className="pd-avance"><b style={{ width: `${(indice / cola.length) * 100}%` }} /></div>
          <div className="pd-una" style={{ padding: 0 }}>
            <div className="pd-gf">
              {fotoDisplay && <img src={fotoDisplay} alt="Producto" className={procesando ? 'pd-tenue' : ''} />}
              {procesando && <div className="pd-procesa" role="status">{fotoActual?.estado === 'subiendo' ? 'Subiendo la foto…' : 'La IA la está describiendo…'}</div>}
            </div>
            <div className="pd-form">
              <div className="pd-arr">
                <h2>Foto {indice + 1} de {cola.length}</h2>
                <div className="pd-sellos">
                  {editando && <span className="pd-sello pd-ojo">Editando la anterior</span>}
                  <span className="pd-sello pd-ok">{totalGuardados} {totalGuardados === 1 ? 'guardada' : 'guardadas'}</span>
                </div>
              </div>
              {fotoActual?.estado === 'error' && <p className="pd-msg pd-mal">Con esta foto hubo un problema: {fotoActual.error}</p>}
              <Campo et="Descripción"><textarea rows={2} disabled={procesando} placeholder="Ej. Pantalón Nike talla M azul" value={form.descripcion} onChange={e => pon('descripcion')(e.target.value)} /></Campo>
              <Campo et="Categoría">
                <select disabled={procesando} value={form.categoria} onChange={e => pon('categoria')(e.target.value)}>
                  <option value="">Sin categoría</option>
                  {categorias.map(c => <option key={c.id}>{c.nombre}</option>)}
                </select>
              </Campo>
              <BuscaCliente key={indice} clientes={clientes} clienteId={form.cliente_id} disabled={procesando} onElegir={id => pon('cliente_id')(id || '')} onCreado={c => setClientes(l => [...l, { rol: 'cliente', ...c }])} />
              <div className="pd-d3">
                <Numero et="Venta por pieza, pesos" valor={form.precio_venta} onCambiar={pon('precio_venta')} step="0.01" disabled={procesando} />
                <Numero et="Costo por pieza, dólares" valor={form.precio_usd} onCambiar={pon('precio_usd')} step="0.01" disabled={procesando} />
                <Numero et="Piezas" valor={form.cantidad} onCambiar={pon('cantidad')} min="1" disabled={procesando} />
              </div>
              {(costoMxn > 0 || venta > 0) && (
                <div className="pd-cuenta">
                  {costoMxn > 0 && <span>Te cuesta <b>${fmt(costoMxn)}</b>{cant > 1 && ` (${cant} × $${fmt(costoMxnUnit)})`}</span>}
                  {cant > 1 && venta > 0 && <span>Total <b>${fmt(venta)}</b></span>}
                  {utilidad !== 0 && <span className={utilidad > 0 ? 'pd-g' : 'pd-pierde'}>{utilidad > 0 ? 'Ganas' : 'Pierdes'} <b>${fmt(Math.abs(utilidad))}</b></span>}
                </div>
              )}
              <div className="pd-botones">
                <button type="button" className="pv-claro" onClick={regresar} disabled={indice === 0 || guardando}>Regresar</button>
                <button type="button" className="pv-claro" onClick={saltar} disabled={guardando}>Saltar</button>
                <button type="button" className="pv-btn" onClick={confirmar} disabled={guardando || procesando}><Check size={20} aria-hidden />{guardando ? 'Guardando…' : editando ? 'Actualizar' : indice + 1 === cola.length ? 'Confirmar y terminar' : 'Confirmar'}</button>
              </div>
              <p className="pv-suave" style={{ fontSize: 13, fontWeight: 600 }}>Tipo de cambio ${config.tipo_cambio}, impuesto {config.impuesto_pct}%, {config.lugar_compra}</p>
            </div>
          </div>
        </>
      )}

      {paso === 4 && (
        <>
          <div className="ct-nada" style={{ padding: 18 }}>
            <p className="ct-h2">{totalGuardados === 1 ? 'Se guardó 1 pedido' : `Se guardaron ${totalGuardados} pedidos`}</p>
            <p>de {cola.length} {cola.length === 1 ? 'foto' : 'fotos'}</p>
          </div>
          <div>
            {Object.entries(salvados).sort((a, b) => Number(a[0]) - Number(b[0])).map(([idx, p]) => (
              <div key={idx} className="pd-ren pd-corto">
                <span className="pd-foto"><Foto url={cola[parseInt(idx)]?.imagen_url} /></span>
                <div><b>{p.descripcion || 'Sin descripción'}</b><small>{clientes.find(c => c.id === p.cliente_id)?.nombre}, {p.cantidad} {p.cantidad === 1 ? 'pieza' : 'piezas'}</small></div>
                <div className="pd-r">${fmt(p.precio_venta)}</div>
              </div>
            ))}
          </div>
          <div className="pd-botones">
            <button type="button" className="pv-claro" onClick={() => { setPaso(1); setCola([]); setSalvados({}); setIndice(0); setEditando(false) }}>Nuevo lote</button>
            <button type="button" className="pv-btn" onClick={onTerminar}>Ver todos los pedidos</button>
          </div>
        </>
      )}
    </section>
  )
}
