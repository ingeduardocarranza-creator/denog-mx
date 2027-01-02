'use client'
import './tienda.css'
import Link from 'next/link'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, House, LogOut, ShoppingBag, Truck, Wallet } from 'lucide-react'
import { volverSeguro } from '../../../lib/mercadito/navegacion'
import { cuantos, dinero, Mini, Ventana } from './Piezas'
import { useCarrito } from './useCarrito'
import CerrarSesion from '../CerrarSesion'
import Carrito from './Carrito'
import Entrar from './Entrar'

const TABS = [
  ['inicio', 'Inicio', House, '/cliente'],
  ['mercadito', 'Mercadito', ShoppingBag, '/mercadito'],
  ['cuenta', 'Mi cuenta', Wallet, '/cliente/detalle'],
  ['domicilio', 'Domicilio', Truck, '/cliente/domicilio'],
]

const Ctx = createContext(null)
// { cliente, avisar(texto), agregado(producto), abrirCarrito(), pedirEntrar(ruta) }
export const useMarco = () => useContext(Ctx)

export function useCliente() {
  const [cliente, setCliente] = useState(undefined) // undefined = todavía no se sabe
  useEffect(() => {
    const leer = () => { try { setCliente(JSON.parse(localStorage.getItem('cliente')) || null) } catch { setCliente(null) } }
    leer()
    window.addEventListener('denog-sesion', leer)
    window.addEventListener('storage', leer)
    return () => { window.removeEventListener('denog-sesion', leer); window.removeEventListener('storage', leer) }
  }, [])
  return cliente
}

// Encabezado, menú de abajo, carrito y avisos de todas las pantallas del cliente.
// `ficha`: pantalla de un producto, con botones sobre la foto y sin menú abajo.
export default function Marco({ tab, titulo = '', inicio = false, ficha = false, pie = null, children }) {
  const router = useRouter()
  const cliente = useCliente()
  const { totalArticulos, total } = useCarrito()
  const [ventana, setVentana] = useState(null) // 'carrito' | { ruta }
  const [aviso, setAviso] = useState(null)
  const reloj = useRef(null)

  const mostrar = useCallback((a, dura) => {
    clearTimeout(reloj.current)
    setAviso(a)
    reloj.current = setTimeout(() => setAviso(null), dura)
  }, [])
  const avisar = useCallback((texto) => mostrar({ texto }, 2400), [mostrar])
  // Barrita de abajo con lo que acaba de agregar. Si ya está a la vista solo cambia.
  const agregado = useCallback((producto) => mostrar({ producto }, 4500), [mostrar])
  useEffect(() => () => clearTimeout(reloj.current), [])
  const abrirCarrito = useCallback(() => { setAviso(null); setVentana('carrito') }, [])
  const pedirEntrar = useCallback((ruta) => setVentana({ ruta }), [])

  // Ligas de antes: /mercadito/carrito y /mercadito/checkout llegan con ?carrito.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('carrito')) return
    window.history.replaceState(null, '', window.location.pathname)
    const t = setTimeout(() => setVentana('carrito'), 0)
    return () => clearTimeout(t)
  }, [])

  const destino = (ruta) => (ruta === '/cliente' && cliente === null ? '/' : ruta)
  const alTocar = (e, ruta) => { if (cliente === null && ruta.startsWith('/cliente/')) { e.preventDefault(); pedirEntrar(ruta) } }
  const carrito = (clase = '') => (
    <button type="button" className={`red ${clase}`} onClick={abrirCarrito} aria-label={`Tu carrito, ${totalArticulos} artículos`}>
      <ShoppingBag size={22} strokeWidth={1.8} />{totalArticulos > 0 && <span key={totalArticulos} className={`glb ${aviso?.producto ? 'brinca' : ''}`}>{totalArticulos}</span>}
    </button>
  )

  return (
    <Ctx.Provider value={{ cliente, avisar, agregado, abrirCarrito, pedirEntrar }}>
      <div className="cn cn-fondo">
        <main className={`pag ${ficha ? 'una' : ''}`}>
          <header className={`cab ${inicio ? 'ini' : ''}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <Link className="logo" href={destino('/cliente')} aria-label="Denog, inicio"><img src="/logo-denog.webp" alt="Denog" /></Link>
            {inicio ? <h1 aria-hidden="true">&nbsp;</h1> : <h1>{titulo}</h1>}
            <nav aria-label="Secciones">{TABS.map(([k, x, I, r]) => <Link key={k} href={destino(r)} className={k === tab ? 'on' : ''} aria-current={k === tab ? 'page' : undefined} onClick={(e) => alTocar(e, r)}><I size={19} strokeWidth={k === tab ? 2.2 : 1.8} aria-hidden="true" />{x}</Link>)}</nav>
            {cliente && <CerrarSesion className="salir"><LogOut size={18} strokeWidth={2} aria-hidden="true" />Salir</CerrarSesion>}
            {carrito()}
          </header>
          {ficha && <button type="button" className="red atr2" onClick={() => volverSeguro(router, '/mercadito')} aria-label="Regresar"><ArrowLeft size={22} /></button>}
          {ficha && carrito('car2')}
          {children}
        </main>
        {ficha ? <div className="pie">{pie}</div> : (
          <nav id="barra" aria-label="Menú">{TABS.map(([k, x, I, r]) => (
            <Link key={k} href={destino(r)} className={k === tab ? 'on' : ''} aria-current={k === tab ? 'page' : undefined} onClick={(e) => alTocar(e, r)}><I size={23} strokeWidth={k === tab ? 2.2 : 1.7} />{x}</Link>
          ))}</nav>
        )}
        {ventana === 'carrito' && <Carrito cliente={cliente} onCerrar={() => setVentana(null)} />}
        {ventana?.ruta && (
          <Ventana titulo="Entra a tu cuenta" onCerrar={() => setVentana(null)}>
            <Entrar onEntro={() => { const r = ventana.ruta; setVentana(null); router.push(r) }} />
          </Ventana>
        )}
        {aviso?.texto && <div className="tost" role="status">{aviso.texto}</div>}
        {aviso?.producto && totalArticulos > 0 && (
          <div className="llevas" role="status">
            <Mini id={aviso.producto.id} url={aviso.producto.imagen_url} />
            <span className="q"><b>{cuantos(totalArticulos, 'artículo', 'artículos')}</b>{dinero(total)}</span>
            <button type="button" onClick={abrirCarrito}>Ver carrito</button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  )
}

export const Cargando = () => (
  <div className="dosc" aria-label="Cargando"><div className="esq" style={{ height: 230 }} /><div className="pila"><div className="esq" style={{ height: 190 }} /><div className="esq" style={{ height: 190 }} /></div></div>
)
