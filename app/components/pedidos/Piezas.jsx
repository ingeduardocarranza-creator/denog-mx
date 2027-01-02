'use client'
// Piezas que comparten las pantallas de Pedidos: campos, buscador de cliente,
// datos del día, avisos y el marco de las rutas sueltas.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import './pedidos.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Plus, X } from 'lucide-react'
import { Cerrar, Pregunta, Ventana } from '@/app/components/catalogo/Piezas'
import AccesoNuevo from '@/app/components/clientes/AccesoNuevo'
import { claveNueva } from '@/lib/clientes/acceso'
import { a10Digitos } from '@/lib/whatsapp/telefono'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
// Con centavos van siempre los dos dígitos ($108.60); los enteros, sin ceros.
export const fmt = n => { const v = Math.round((Number(n) || 0) * 100) / 100; return v.toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2 }) }
export const fecha = f => {
  const [a, m, d] = String(f || '').slice(0, 10).split('-')
  return d ? `${+d} ${MESES[m - 1]} ${a}` : '—'
}
export const nombreEntrega = e => `${fecha(e.fecha_entrega)}${e.nota ? ` · ${e.nota.trim()}` : ''}`
// La fecha de aquí, no la de Londres: con toISOString, desde las 5 de la tarde
// ya salía el día siguiente.
export const hoyLocal = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export const IMPUESTOS_EUA = [['8.6', 'Arizona 8.6%'], ['7.75', 'California 7.75%']]

export function Campo({ et, falta, clase = '', children }) {
  return <label className={`pd-c ${falta ? 'pd-falta' : ''} ${clase}`}>{et}{children}</label>
}

export function Numero({ et, falta, valor, onCambiar, ...resto }) {
  return (
    <label className={`pd-num ${falta ? 'pd-falta' : ''}`}>{et}
      <input type="number" inputMode="decimal" value={valor ?? ''} onChange={e => onCambiar(e.target.value)} {...resto} />
    </label>
  )
}

// Avisos que se van solos y preguntas de sí o no, en lugar de las ventanas del
// navegador. `mensajes` se pinta una sola vez en la pantalla que lo usa.
export function useAvisos() {
  const [aviso, setAviso] = useState(null)
  const [pregunta, setPregunta] = useState(null)
  const reloj = useRef(0)
  useEffect(() => () => clearTimeout(reloj.current), [])
  const avisar = useCallback((texto, mal) => {
    setAviso({ texto, mal })
    clearTimeout(reloj.current)
    reloj.current = setTimeout(() => setAviso(null), mal ? 9000 : 3000)
  }, [])
  const preguntar = useCallback(p => new Promise(ok => setPregunta({ ...p, contestar: si => { setPregunta(null); ok(si) } })), [])
  const mensajes = (
    <>
      <Pregunta pregunta={pregunta} />
      {aviso && <div className={`ct-tost ${aviso.mal ? 'ct-mal' : ''}`} role={aviso.mal ? 'alert' : 'status'} onClick={() => setAviso(null)}>{aviso.texto}</div>}
    </>
  )
  return { avisar, preguntar, mensajes }
}

// Marco para las rutas que abren una sola parte (/aprobar, /lote, /pendientes).
export function Pantalla({ titulo, volver, children }) {
  return (
    <div className="pv ct pd">
      <div className="pv-marco">
        <header className="pv-vidrio pv-cab">
          <div className="pv-cab-titulo"><h1>{titulo}</h1></div>
          {volver && <Link href="/admin/pedidos" className="pv-claro">Volver a Pedidos</Link>}
        </header>
        {children}
      </div>
    </div>
  )
}

const iniciales = n => String(n || '').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase()

// Busca por nombre o teléfono, y si no existe lo da de alta ahí mismo.
export function BuscaCliente({ clientes, clienteId, onElegir, onCreado, falta, nota, disabled }) {
  const [q, setQ] = useState('')
  const [alta, setAlta] = useState(null) // { nombre, telefono }
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState('')
  const [acceso, setAcceso] = useState(null) // { c, clave } de quien se acaba de dar de alta
  const elegido = clientes.find(c => c.id === clienteId)

  if (clienteId) {
    return (
      <div className="pd-c">Cliente
        <div className="pd-cli">
          <i aria-hidden>{iniciales(elegido?.nombre)}</i>{elegido?.nombre || 'Cliente'}
          <button type="button" aria-label="Cambiar cliente" disabled={disabled} onClick={() => { onElegir(null); setQ('') }}><X size={18} aria-hidden /></button>
        </div>
        {acceso?.c.id === clienteId && <AccesoNuevo acceso={acceso} />}
      </div>
    )
  }

  const t = q.trim().toLowerCase()
  const sugeridos = t ? clientes.filter(c => c.rol === 'cliente' && (c.nombre?.toLowerCase().includes(t) || c.telefono?.includes(t))).slice(0, 6) : []
  const crear = async () => {
    const nombre = alta.nombre.trim(), tel = a10Digitos(alta.telefono), clave = claveNueva()
    if (!nombre) { setError('Falta el nombre.'); return }
    if (tel.length !== 10) { setError('El teléfono lleva diez números.'); return }
    setCreando(true)
    setError('')
    try {
      const res = await fetch('/api/clientes/crear', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre, telefono: tel,
          usuario: tel, password: clave,
          limite_credito: 0, requiere_anticipo: false,
        }),
      }).then(r => r.json())
      if (res.ok) {
        onCreado(res.cliente)
        onElegir(res.cliente.id)
        setAcceso({ c: res.cliente, clave })
        setAlta(null)
      } else setError('No se pudo crear: ' + res.mensaje)
    } catch (err) { setError('No se pudo crear: ' + err.message) }
    setCreando(false)
  }

  return (
    <div>
      <Campo et="Cliente" falta={falta}>
        <input value={q} disabled={disabled} placeholder="Busca por nombre o teléfono" autoComplete="off" onChange={e => { setQ(e.target.value); setAlta(null) }} />
      </Campo>
      {t && !alta && (
        <div className="pd-sug">
          {sugeridos.map(c => <button key={c.id} type="button" onClick={() => onElegir(c.id)}>{c.nombre}<small>{c.telefono}</small></button>)}
          <button type="button" className="pd-crear" onClick={() => setAlta({ nombre: q.trim(), telefono: '' })}><Plus size={18} aria-hidden />Crear cliente nuevo</button>
        </div>
      )}
      {nota && <p className="pd-nota" style={{ marginTop: 6 }}>{nota}</p>}
      {!t && !alta && <button type="button" className="ct-liga" disabled={disabled} onClick={() => setAlta({ nombre: '', telefono: '' })}>Cliente nuevo</button>}
      {alta && (
        <div className="pd-grupo" style={{ marginTop: 8 }}>
          <div className="pd-d2">
            <Campo et="Nombre"><input value={alta.nombre} onChange={e => setAlta({ ...alta, nombre: e.target.value })} /></Campo>
            <Campo et="Teléfono"><input type="tel" value={alta.telefono} placeholder="10 dígitos" onChange={e => setAlta({ ...alta, telefono: e.target.value })} /></Campo>
          </div>
          <p className="pv-suave" style={{ fontSize: 13 }}>Su usuario es su teléfono. Su contraseña se hace sola.</p>
          {error && <p className="pd-msg pd-mal">{error}</p>}
          <div className="pd-d2">
            <button type="button" className="pv-claro" disabled={creando} onClick={() => { setAlta(null); setError('') }}>Cancelar</button>
            <button type="button" className="pv-btn" disabled={creando} onClick={crear}>{creando ? 'Creando…' : 'Crear y asignar'}</button>
          </div>
        </div>
      )}
    </div>
  )
}

const NUEVA = '__nueva__'
// Lo que es igual para toda una tanda. Con `onTienda` se pueden agregar tiendas.
export function DatosDelDia({ config, setConfig, entregas, lugares, onTienda }) {
  const [tienda, setTienda] = useState(null)
  const pon = campo => e => { const v = e.target.value; setConfig(c => ({ ...c, [campo]: v })) }
  const agregar = () => {
    const n = tienda.trim()
    if (!n) return
    onTienda(n)
    setConfig(c => ({ ...c, lugar_compra: n }))
    setTienda(null)
  }
  return (
    <div className="pd-dia-f">
      <Campo et="Tipo de cambio" falta={!config.tipo_cambio}><input type="number" inputMode="decimal" step="0.01" placeholder="Ej. 17.50" value={config.tipo_cambio} onChange={pon('tipo_cambio')} /></Campo>
      <Campo et="Impuesto"><select value={config.impuesto_pct} onChange={pon('impuesto_pct')}>{IMPUESTOS_EUA.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
      <Campo et="Tienda">
        <select value={config.lugar_compra} onChange={e => (e.target.value === NUEVA ? setTienda('') : pon('lugar_compra')(e))}>
          {lugares.map(l => <option key={l}>{l}</option>)}
          {onTienda && <option value={NUEVA}>Agregar tienda nueva…</option>}
        </select>
      </Campo>
      <Campo et="Fecha de compra"><input type="date" value={config.fecha_compra} onChange={pon('fecha_compra')} /></Campo>
      <Campo et="Entrega" falta={!config.entrega_id} clase="pd-an2">
        <select value={config.entrega_id} onChange={pon('entrega_id')}>
          <option value="">Elige la entrega</option>
          {entregas.map(e => <option key={e.id} value={e.id}>{nombreEntrega(e)}{e.estado !== 'futura' ? ' · ya entregada' : ''}</option>)}
        </select>
      </Campo>
      {tienda !== null && (
        <Ventana titulo="Agregar tienda" onCerrar={() => setTienda(null)}>
          <form className="pd-editar" onSubmit={e => { e.preventDefault(); agregar() }}>
            <div className="pd-top"><h2 className="ct-h2">Agregar tienda</h2><Cerrar onClick={() => setTienda(null)} /></div>
            <Campo et="Nombre"><input autoFocus value={tienda} onChange={e => setTienda(e.target.value)} /></Campo>
            <button className="pv-btn">Agregar</button>
          </form>
        </Ventana>
      )}
    </div>
  )
}
