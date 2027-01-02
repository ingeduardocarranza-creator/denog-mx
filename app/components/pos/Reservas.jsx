'use client'
// La caja y los pedidos en línea. Avisa cuando llega un pedido del Mercadito y
// pregunta cuando alguien en la tienda quiere la pieza que otro ya pidió.
// Reglas en lib/mercadito/reservas.js. Lo usan los dos puntos de venta.
import '../catalogo/catalogo.css'
import '../mercadito/mercadito.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bell, ChevronRight, MessageCircle } from 'lucide-react'
import { Cerrar, Foto, Ventana } from '../catalogo/Piezas'
import { avisoLiberado, hace, ligaWa, nombreCorto, primerNombre } from '../../../lib/mercadito/mensajes'

const CADA = 30000

export function useReservas(productos) {
  const [d, setD] = useState({ reservas: {}, agotados: [] })
  const [choque, setChoque] = useState(null) // { reserva, producto, seguir }
  const leer = useCallback(() => fetch('/api/mercadito/reservas').then((r) => r.json()).then((x) => { if (x.ok) setD(x) }).catch(() => {}), [])
  useEffect(() => {
    const ver = () => { if (!document.hidden) leer() }
    ver()
    const reloj = setInterval(ver, CADA)
    document.addEventListener('visibilitychange', ver)
    return () => { clearInterval(reloj); document.removeEventListener('visibilitychange', ver) }
  }, [leer])

  const unidos = useMemo(() => {
    const con = (p) => (d.reservas[p.id] ? { ...p, reservas: d.reservas[p.id] } : p)
    const ya = new Set(productos.map((p) => p.id))
    return [...d.agotados.filter((p) => !ya.has(p.id)), ...productos].map(con)
  }, [productos, d])
  const pendientes = useMemo(() => {
    const m = new Map()
    for (const r of Object.values(d.reservas).flat()) if (r.tipo === 'pedido') m.set(r.id, r)
    return [...m.values()].sort((a, b) => a.creado_en.localeCompare(b.creado_en))
  }, [d])
  return { productos: unidos, pendientes, leer, choque, preguntar: setChoque, cerrar: () => setChoque(null) }
}

// Lo que dice la tarjeta del producto cuando ya no queda ninguna libre.
export function textoStock(p) {
  const r = p.reservas
  if (!r?.length || Number(p.stock) > 0) return null
  const x = r.find((y) => y.tipo === 'pedido') || r[0]
  return `${x.tipo === 'pedido' ? 'Lo pidió en línea' : 'Apartado para'} ${primerNombre(x.nombre)}`
}

export function AvisoPedidos({ pendientes }) {
  if (!pendientes.length) return null
  return (
    // En otra pestaña: aquí puede haber una venta a medias.
    <a className="mk-avi" href="/admin/mercadito" target="_blank" rel="noopener">
      <Bell size={22} aria-hidden />
      <span>{pendientes.length === 1 ? `Pedido de ${pendientes[0].nombre} por confirmar` : `${pendientes.length} pedidos del Mercadito por confirmar`}</span>
      <b>Revisar</b><ChevronRight size={20} aria-hidden />
    </a>
  )
}

export function VentanaReserva({ reservas, esAdmin }) {
  const c = reservas.choque
  return c ? <Choque key={c.reserva.id + c.producto.id} {...c} esAdmin={esAdmin} cerrar={reservas.cerrar} leer={reservas.leer} /> : null
}

function Choque({ reserva, producto, seguir, esAdmin, cerrar, leer }) {
  const [paso, setPaso] = useState('')
  const [error, setError] = useState('')
  const apartado = reserva.tipo === 'apartado'
  const quien = primerNombre(reserva.nombre)
  const liberar = async () => {
    setPaso('guardando'); setError('')
    const r = await fetch('/api/apartados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'quitar', apartado_id: reserva.id }) })
      .then((x) => x.json()).catch(() => ({ mensaje: 'No hay conexión. Intenta de nuevo.' }))
    if (!r.ok) { setPaso(''); setError(r.mensaje || 'No se pudo liberar'); return }
    seguir()
    leer()
    setPaso('libre')
  }
  const wa = ligaWa(reserva.telefono, avisoLiberado(reserva.nombre, producto.nombre))
  return (
    <Ventana titulo="Pieza pedida en línea" onCerrar={cerrar}>
      <div className="mk-hoja">
        <div className="mk-hcab">
          <h2>{paso === 'libre' ? 'Ya está en la venta' : apartado ? `Está apartado para ${reserva.nombre}` : `${reserva.nombre} lo pidió en línea`}</h2>
          <Cerrar onClick={cerrar} />
        </div>
        <div className="mk-ren"><span className="mk-foto"><Foto url={producto.imagen_url} /></span><span><b>{nombreCorto(producto.nombre)}</b><small>{paso === 'libre' ? 'Lo liberaste del apartado.' : apartado ? 'Confirmado. Ya se le avisó.' : `${hace(reserva.creado_en).replace(/^h/, 'H')}. Nadie lo ha confirmado.`}</small></span></div>
        {error && <div role="alert" className="mk-error">{error}</div>}
        {paso === 'libre' ? (
          <>
            <p>Avísale a {quien} que ya no se lo guardamos.</p>
            {wa && <a className="mk-gr" href={wa} target="_blank" rel="noopener" onClick={cerrar}><MessageCircle size={20} aria-hidden />Avisarle por WhatsApp</a>}
            <button type="button" className="mk-cl" onClick={cerrar}>Seguir con la venta</button>
          </>
        ) : apartado ? (
          <>
            <button type="button" className="mk-cl" onClick={cerrar}>Entendido, no venderlo</button>
            {esAdmin
              ? <button type="button" className="mk-cl mk-rojo" disabled={paso === 'guardando'} onClick={liberar}>{paso === 'guardando' ? 'Liberando…' : 'Liberarlo y venderlo aquí'}</button>
              : <p>Solo un administrador puede liberarlo.</p>}
          </>
        ) : (
          <>
            <button type="button" className="mk-gr mk-ter" onClick={() => { seguir(); cerrar() }}>Venderlo aquí</button>
            <button type="button" className="mk-cl" onClick={cerrar}>Guardárselo a {quien}</button>
            <p>Si lo cobras aquí, su pedido se corrige solo.</p>
          </>
        )}
      </div>
    </Ventana>
  )
}
