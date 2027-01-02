'use client'
// El carrito completo en una sola ventana: revisar, decir cómo lo recibes y mandar.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { MessageCircle, Minus, Package, Plus, Store, Trash2, Truck } from 'lucide-react'
import { leerCarrito, guardarCarrito, vaciarCarrito, actualizarCantidad, quitarLinea, calcularTotales, sincronizarStock } from '../../../lib/mercadito/carritoUtils'
import { presentar } from '../../../lib/mercadito/nombres'
import { separarTalla } from '../../../lib/tallas'
import { dinero, Elegir, Mini, Renglon, Ventana } from './Piezas'
import Entrar from './Entrar'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')
const WHATSAPP = '526625486432'
const nombreDe = (n) => presentar(n).nombre

export const Listo = () => (
  <span className="bien"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
)

export default function Carrito({ cliente, onCerrar }) {
  const [carrito, setCarrito] = useState(() => leerCarrito())
  const [hay, setHay] = useState({})
  const [aviso, setAviso] = useState('')
  const [recibir, setRecibir] = useState('tienda')
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [entrando, setEntrando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [listo, setListo] = useState(null)

  // Existencias y precio de hoy. Si algo cambió desde que lo agregó, se le dice.
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const actual = leerCarrito()
      if (!actual.length) return
      const { data, error: falla } = await supabase.from('productos_tienda').select('id, stock, precio_venta').eq('activo', true).eq('mostrar_en_mercadito', true).in('id', actual.map((l) => l.productoId))
      if (falla || !vivo) return // sin internet no se sabe qué hay: el carrito se queda como está
      const { cart, removidos } = sincronizarStock(actual, Object.fromEntries((data || []).map((p) => [p.id, p])))
      const antes = Object.fromEntries(actual.map((l) => [l.productoId, l]))
      const precio = cart.filter((l) => l.precioUnitario !== antes[l.productoId].precioUnitario)
      const menos = cart.some((l) => l.cantidad !== antes[l.productoId].cantidad)
      if (removidos.length) setAviso(`Ya no hay ${removidos.map((r) => nombreDe(r.nombre)).join(', ')}. Lo quitamos de tu carrito.`)
      else if (precio.length) setAviso(`Cambió el precio de ${precio.map((l) => nombreDe(l.nombre)).join(', ')}. Ya ves el de hoy.`)
      else if (menos) setAviso('Ajustamos las piezas a las que hay en la tienda.')
      if (removidos.length || precio.length || menos) guardarCarrito(cart)
      setCarrito(cart)
      setHay(Object.fromEntries((data || []).map((p) => [p.id, Number(p.stock) || 0])))
    })()
    return () => { vivo = false }
  }, [])

  const cambiar = (c) => { setCarrito(c); guardarCarrito(c) }
  const { total } = calcularTotales(carrito)

  const mandar = async () => {
    if (!cliente && (!nombre.trim() || telefono.replace(/\D/g, '').length < 10)) { setError('Escribe tu nombre y tu WhatsApp a 10 dígitos.'); return }
    setEnviando(true); setError('')
    try {
      const res = await fetch('/api/mercadito/pedidos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: carrito.map((l) => ({ producto_id: l.productoId, cantidad: l.cantidad })), recibir,
          ...(cliente ? { cliente_id: cliente.id } : { invitado: { nombre: nombre.trim(), telefono: telefono.trim() } }),
        }),
      })
      const d = await res.json()
      // Sesión vencida: se le pide entrar otra vez sin perder su carrito.
      if (d.sesion === false) { localStorage.removeItem('cliente'); window.dispatchEvent(new Event('denog-sesion')); setEntrando(true) }
      if (!d.ok) throw new Error(d.mensaje || 'No se pudo mandar tu pedido.')
      setListo({ folio: d.pedido?.folio || '', lineas: carrito, total })
      vaciarCarrito()
      guardarCarrito([])
      window.dispatchEvent(new Event('denog-pedido'))
    } catch (e) {
      setError(e instanceof TypeError ? 'No hay conexión. Tu carrito sigue aquí, intenta otra vez.' : e.message)
    } finally { setEnviando(false) }
  }

  if (listo) {
    const texto = `Pedido ${listo.folio || 'del Mercadito'}\nCliente: ${cliente?.nombre || nombre}\n\n${listo.lineas.map((l) => `• ${l.cantidad} x ${l.nombre}, ${dinero(l.precioUnitario * l.cantidad)}`).join('\n')}\n\nTotal: ${dinero(listo.total)}`
    return (
      <Ventana titulo="Lo recibimos" onCerrar={onCerrar}>
        <Listo />
        <p className="nota cen">{listo.folio && <>Tu pedido es el <b>{listo.folio}</b>. </>}{cliente ? 'Lo revisamos y se suma a tu cuenta.' : 'Te escribimos por WhatsApp para confirmarlo.'}</p>
        <div className="lis llega">{listo.lineas.map((l) => <Renglon key={l.productoId} id={l.productoId} foto={l.imagenUrl} nombre={l.nombre} cantidad={l.cantidad} precio={l.precioUnitario * l.cantidad} />)}</div>
        {cliente && <Link className="btn" href="/cliente/detalle" onClick={onCerrar}>Verlo en mi cuenta</Link>}
        <a className={cliente ? 'cla wa' : 'btn'} href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"><MessageCircle size={20} />Avisar por WhatsApp</a>
        <button type="button" className={cliente ? 'link' : 'cla'} onClick={onCerrar}>Seguir comprando</button>
      </Ventana>
    )
  }

  if (!carrito.length) {
    return (
      <Ventana titulo="Tu carrito" onCerrar={onCerrar}>
        {aviso && <div className="avi">{aviso}</div>}
        <p className="vac">Todavía no agregas nada.</p>
        <Link className="btn" href="/mercadito" onClick={onCerrar}>Ver el Mercadito</Link>
      </Ventana>
    )
  }

  return (
    <Ventana titulo="Tu carrito" onCerrar={onCerrar}>
      {aviso && <div className="avi" role="status">{aviso}</div>}
      <div className="lis">{carrito.map((l) => {
        const tope = hay[l.productoId] ?? Infinity
        const { talla } = separarTalla(l.nombre)
        const { marca, nombre: corto, medida } = presentar(separarTalla(l.nombre).nombre || l.nombre)
        return (
          <div key={l.productoId}>
            <Mini id={l.productoId} url={l.imagenUrl} />
            <span className="q"><b>{corto}</b>{[marca, medida].filter(Boolean).join(', ')}{talla && <span className="tal">Talla {talla}</span>}<span style={{ display: 'block', color: 'var(--tinta)', fontWeight: 600 }}>{dinero(l.precioUnitario * l.cantidad)}</span></span>
            <span className="cua">
              <button type="button" onClick={() => cambiar(l.cantidad > 1 ? actualizarCantidad(carrito, l.productoId, l.cantidad - 1) : quitarLinea(carrito, l.productoId))} aria-label={l.cantidad > 1 ? `Quitar una pieza de ${corto}` : `Quitar ${corto}`}>{l.cantidad > 1 ? <Minus size={18} /> : <Trash2 size={18} />}</button>
              <b>{l.cantidad}</b>
              <button type="button" disabled={l.cantidad >= tope} onClick={() => cambiar(actualizarCantidad(carrito, l.productoId, l.cantidad + 1, tope))} aria-label={`Agregar una pieza de ${corto}`}><Plus size={18} /></button>
            </span>
          </div>
        )
      })}</div>

      <div className="grup">
        <Elegir on={recibir === 'tienda'} onClick={() => setRecibir('tienda')} icono={Store} titulo="Lo recojo en la tienda">Te avisamos cuando esté listo</Elegir>
        {cliente && <Elegir on={recibir === 'entrega'} onClick={() => setRecibir('entrega')} icono={Package} titulo="Con mi próxima entrega">Recoges todo junto</Elegir>}
        <Elegir on={recibir === 'domicilio'} onClick={() => setRecibir('domicilio')} icono={Truck} titulo="A domicilio">Desde $50, te escribimos para el día</Elegir>
      </div>

      <div className="sum"><div className="tt" style={{ border: 0, padding: 0 }}>Total<b>{dinero(total)}</b></div></div>

      {cliente === null && (entrando ? (
        <>
          <Entrar onEntro={() => { setEntrando(false); setError('') }} />
          <button type="button" className="link" onClick={() => setEntrando(false)}>Pedir sin cuenta</button>
        </>
      ) : (
        <div className="grup" style={{ gap: 14 }}>
          <label className="cam">Tu nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" /></label>
          <label className="cam">Tu WhatsApp<input type="tel" inputMode="tel" autoComplete="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="662 000 0000" /></label>
        </div>
      ))}
      {error && <div className="avi r" role="alert">{error}</div>}
      {!(cliente === null && entrando) && (
        <>
          <button type="button" className="btn" disabled={enviando || cliente === undefined} onClick={mandar}>{enviando ? 'Mandando…' : cliente ? 'Agregar a mi cuenta' : 'Mandar mi pedido'}</button>
          <p className="nota cen" style={{ marginTop: -8 }}>No pagas nada ahora.</p>
          {cliente === null && <button type="button" className="link" onClick={() => setEntrando(true)}>Ya tengo cuenta</button>}
        </>
      )}
    </Ventana>
  )
}
