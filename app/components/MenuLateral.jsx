'use client'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import {
  Archive, Bookmark, Calculator, Calendar, ChartColumn, ClipboardList, CreditCard,
  FileText, LayoutGrid, Lightbulb, Link2, LogOut, Package, PackageCheck, PawPrint,
  Phone, Plane, Receipt, ScrollText, Send, ShoppingBasket, ShoppingCart, Star, Store,
  Tag, TrendingUp, Trophy, Truck, Tv, User, Users, Wallet,
} from 'lucide-react'
import CerrarSesion from './CerrarSesion'
import './menu.css'

const ICONOS = {
  Archive, Bookmark, Calculator, Calendar, ChartColumn, ClipboardList, CreditCard,
  FileText, Lightbulb, Link2, Package, PackageCheck, PawPrint, Phone, Plane, Receipt,
  ScrollText, Send, ShoppingBasket, ShoppingCart, Star, Store, Tag, TrendingUp,
  Trophy, Truck, Tv, User, Users, Wallet,
}

// En el celular caben cuatro accesos directos en la barra de abajo; el resto de
// los fijos aparece al abrir "Menú".
const EN_BARRA = 4

const NOTA_TURNO = 'Si tienes un turno de caja abierto, se queda abierto.'

// Dónde quedó la gota la última vez. Vive fuera del componente porque /admin y
// /pos montan cada uno su menú: así la gota también se desliza entre los dos.
let ultimaGota = null

// Mueve la gota al botón activo. Se estira a medio camino, como líquido, y
// llega con un rebote corto.
function moverGota(nav, gota, conAnimacion) {
  const visibles = [...nav.querySelectorAll('[data-activo]')].filter(b => b.offsetWidth > 0)
  const boton = visibles[0]
  gota.hidden = !boton
  if (!boton) return
  const fin = { left: boton.offsetLeft, top: boton.offsetTop, width: boton.offsetWidth, height: boton.offsetHeight }
  const ini = ultimaGota
  ultimaGota = fin
  const px = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, `${v}px`]))
  Object.assign(gota.style, px(fin))
  gota.getAnimations().forEach(a => a.cancel())
  if (!conAnimacion || !ini || (ini.left === fin.left && ini.top === fin.top)) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const vertical = Math.abs(fin.top - ini.top) >= Math.abs(fin.left - ini.left)
  const [pos, largo, ancho, lado] = vertical ? ['top', 'height', 'width', 'left'] : ['left', 'width', 'height', 'top']
  const dist = fin[pos] - ini[pos]
  const estira = Math.min(Math.abs(dist) * 0.4, 80)
  const medio = {
    ...fin,
    [largo]: fin[largo] + estira, [pos]: ini[pos] + dist * 0.55 - estira / 2,
    [ancho]: fin[ancho] * 0.86, [lado]: fin[lado] + fin[ancho] * 0.07,
  }
  const pasado = { ...fin, [pos]: fin[pos] + Math.sign(dist) * 4 }
  gota.animate(
    [{ ...px(ini), easing: 'ease-in' }, { ...px(medio), offset: 0.42, easing: 'ease-out' }, { ...px(pasado), offset: 0.8, easing: 'ease-in-out' }, px(fin)],
    { duration: 480 },
  )
}

// Menú "Riel", compartido por app/admin/layout.js y por las pantallas del
// colaborador en /pos. Una sola fuente de verdad para los dos.
//
//  · `fijos`  — lo de todos los días: siempre a la vista, a un clic.
//  · `grupos` — todo lo demás, junto en el panel que abre "Más". Cada grupo
//    trae su color (`tono`) para ubicarlo sin leer.
//
// Computadora: franja angosta a la izquierda. Celular (hasta 860 px): la misma
// franja pasa a ser la barra de abajo y el panel sube como hoja. El cambio lo
// hace menu.css, no JavaScript, para que no parpadee al cargar.
export default function MenuLateral({ grupos, fijos, children }) {
  const router = useRouter()
  const pathname = usePathname()
  const [abierto, setAbierto] = useState(false)
  // A dónde se tocó: la gota sale en el momento, sin esperar a que cargue.
  const [destino, setDestino] = useState(null)
  const [ruta, setRuta] = useState(pathname)
  if (ruta !== pathname) {
    // Cambió la pantalla (también con "atrás" del navegador).
    setRuta(pathname)
    setAbierto(false)
    setDestino(null)
  }
  const nav = useRef(null)
  const gota = useRef(null)
  const contenido = useRef(null)
  const botonMas = useRef(null)
  const panel = useRef(null)

  useEffect(() => {
    if (!abierto) return
    // iOS Safari: bloquear el scroll con position:fixed en el body también
    // bloquea el de los elementos anidados. En vez de eso se intercepta el
    // gesto y sólo pasa cuando empieza dentro del panel.
    const onTouchMove = (e) => { if (!panel.current?.contains(e.target)) e.preventDefault() }
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setAbierto(false)
      botonMas.current?.focus()
    }
    document.addEventListener('touchmove', onTouchMove, { passive: false })
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('keydown', onKey)
    }
  }, [abierto])

  // ── Contadores ──────────────────────────────────────────────────────
  const [badges, setBadges] = useState({})
  useEffect(() => {
    const vigilar = (clave, url, cada, contar) => {
      const verificar = async () => {
        if (document.hidden) return
        try {
          const data = await (await fetch(url())).json()
          if (data.ok) setBadges(b => ({ ...b, [clave]: contar(data) }))
        } catch { /* sin conexión: se queda el último número */ }
      }
      verificar()
      return setInterval(verificar, cada)
    }
    const relojes = [
      vigilar('domicilios', () => `/api/domicilios/listar?fecha=${new Date().toISOString().split('T')[0]}`, 300000,
        d => d.domicilios.filter(x => ['pendiente', 'confirmado', 'en_camino'].includes(x.estado)).length),
      vigilar('mercadito', () => '/api/mercadito/pendientes', 60000, d => d.count),
      vigilar('pendientes', () => '/api/pendientes/count', 120000, d => d.count),
      vigilar('gastos', () => '/api/gastos/count', 300000, d => d.count),
    ]
    return () => relojes.forEach(clearInterval)
  }, [])

  // Con internet lento, cada sección tardaba en bajar hasta que se tocaba. Las de
  // todos los días se bajan de una en una cuando la pantalla ya terminó de cargar.
  useEffect(() => {
    if (navigator.connection?.saveData) return
    const pausas = fijos.filter(i => i.href !== window.location.pathname)
      .map((i, n) => setTimeout(() => router.prefetch(i.href), 2500 + n * 700))
    return () => pausas.forEach(clearTimeout)
  }, [fijos, router])

  const cuantos = (items) => items.reduce((n, i) => n + ((i.badgeKey && badges[i.badgeKey]) || 0), 0)
  const numero = (n, clase = '') => n > 0 && <span className={`mn-num ${clase}`}>{n > 99 ? '99+' : n}</span>
  const actual = (item) => (pathname === item.href ? 'page' : undefined)
  const cerrar = () => setAbierto(false)
  const irA = (e, item) => {
    // Con ⌘, Ctrl o Shift se abre en otra pestaña: aquí no cambia nada.
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    setDestino(item.href)
    setAbierto(false)
  }

  const activa = destino || pathname
  const enGrupos = grupos.some(g => g.items.some(i => i.href === activa))
  const enFijosOcultos = fijos.slice(EN_BARRA).some(i => i.href === activa)
  const pendGrupos = cuantos(grupos.flatMap(g => g.items))

  // `fijos` cuenta: al cargar se pinta primero el menú del colaborador y luego el
  // del admin, en la misma pantalla. Sin él la gota se quedaba escondida.
  useLayoutEffect(() => { moverGota(nav.current, gota.current, true) }, [activa, enGrupos, fijos])
  useEffect(() => {
    // Cambio de tamaño, giro del celular o paso de riel a barra.
    const ro = new ResizeObserver(() => {
      const b = [...nav.current.querySelectorAll('[data-activo]')].find(x => x.offsetWidth > 0)
      if (b && (b.offsetTop !== ultimaGota?.top || b.offsetLeft !== ultimaGota?.left || b.offsetWidth !== ultimaGota?.width || b.offsetHeight !== ultimaGota?.height)) {
        moverGota(nav.current, gota.current, false)
      }
    })
    ro.observe(nav.current)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    // Sólo opacidad: un transform aquí movería lo que cada pantalla fija abajo.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    contenido.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' })
  }, [pathname])

  const tarjeta = (item, tono) => {
    const Icono = ICONOS[item.icono] || Package
    return (
      <Link key={item.href} href={item.href} prefetch={false} onTouchStart={() => router.prefetch(item.href)} onMouseEnter={() => router.prefetch(item.href)} onClick={e => irA(e, item)} className="mn-tarjeta" aria-current={actual(item)}>
        <i style={{ background: tono }}><Icono size={19} strokeWidth={2} /></i>
        <span>{item.label}</span>
        {numero(cuantos([item]))}
      </Link>
    )
  }

  return (
    <div className="mn">
      {/* Si la sección tarda, que se note que sí se tocó. */}
      {destino && destino !== pathname && <div className="mn-abriendo" role="status" aria-label="Abriendo la sección" />}
      <header className="mn-tope">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-menu.webp" alt="" width={420} height={264} />
        Denog USA Compras
        <CerrarSesion className="mn-salir-tope" nota={NOTA_TURNO}><LogOut size={18} strokeWidth={2.2} aria-hidden="true" /> Salir</CerrarSesion>
      </header>

      <nav ref={nav} className="mn-riel" aria-label="Menú principal">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-menu.webp" alt="Denog USA Compras" width={420} height={264} className="logo-saluda" />
        <span ref={gota} className="mn-gota" aria-hidden="true" hidden />
        {fijos.map(item => {
          const Icono = ICONOS[item.icono] || Package
          return (
            <Link key={item.href} href={item.href} prefetch={false} onTouchStart={() => router.prefetch(item.href)} onMouseEnter={() => router.prefetch(item.href)} onClick={e => irA(e, item)} className="mn-boton" aria-current={actual(item)} data-activo={activa === item.href || undefined}>
              <Icono size={26} strokeWidth={2} />
              <span>{item.corto || item.label}</span>
              {numero(cuantos([item]))}
            </Link>
          )
        })}
        <button
          ref={botonMas} type="button" onClick={() => setAbierto(a => !a)}
          aria-expanded={abierto} aria-controls="mn-panel"
          data-activo={enGrupos || enFijosOcultos || undefined}
          className={`mn-boton mn-mas ${enGrupos ? 'mn-aqui' : ''} ${enFijosOcultos ? 'mn-aqui-cel' : ''}`}
        >
          <LayoutGrid size={26} strokeWidth={2} />
          <span>Más</span>
          {numero(pendGrupos, 'mn-compu')}
          {numero(pendGrupos + cuantos(fijos.slice(EN_BARRA)), 'mn-cel')}
        </button>
        <CerrarSesion className="mn-salir mn-salir-riel" nota={NOTA_TURNO}><LogOut size={19} strokeWidth={2.2} aria-hidden="true" /> Salir</CerrarSesion>
      </nav>

      {abierto && (
        <>
          <div className="mn-velo" onClick={cerrar} />
          <div id="mn-panel" ref={panel} className="mn-panel" role="region" aria-label="Todas las secciones">
            <section className="mn-cel">
              <h2>Todos los días</h2>
              <div className="mn-tarjetas">{fijos.map(i => tarjeta(i, '#f3c3ae'))}</div>
            </section>
            {grupos.map((g, i) => (
              <section key={g.label} style={{ animationDelay: `${i * 28}ms` }}>
                <h2>{g.label}</h2>
                <div className="mn-tarjetas">{g.items.map(i => tarjeta(i, g.tono))}</div>
              </section>
            ))}
          </div>
        </>
      )}

      <div ref={contenido} className="mn-contenido">{children}</div>
    </div>
  )
}
