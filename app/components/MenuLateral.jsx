'use client'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import {
  Archive, Bookmark, Calculator, Calendar, ChartColumn, ClipboardList, CreditCard,
  FileText, LayoutGrid, Lightbulb, Link2, LogOut, Package, PackageCheck, PawPrint,
  Phone, Plane, Receipt, ScrollText, Send, ShoppingBasket, ShoppingCart, Star, Store,
  Tag, TrendingUp, Trophy, Truck, Tv, User, Users, Wallet,
} from 'lucide-react'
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
  // Guarda en qué pantalla se abrió el panel: al cambiar de pantalla (también
  // con "atrás" del navegador) queda cerrado solo.
  const [abiertoEn, setAbiertoEn] = useState(null)
  const abierto = abiertoEn === pathname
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
      setAbiertoEn(null)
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
      vigilar('mercadito', () => '/api/mercadito/pendientes', 300000, d => d.count),
      vigilar('pendientes', () => '/api/pendientes/count', 120000, d => d.count),
      vigilar('gastos', () => '/api/gastos/count', 300000, d => d.count),
    ]
    return () => relojes.forEach(clearInterval)
  }, [])

  const salir = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    localStorage.removeItem('cliente')
    router.push('/')
  }

  const cuantos = (items) => items.reduce((n, i) => n + ((i.badgeKey && badges[i.badgeKey]) || 0), 0)
  const numero = (n, clase = '') => n > 0 && <span className={`mn-num ${clase}`}>{n > 99 ? '99+' : n}</span>
  const actual = (item) => (pathname === item.href ? 'page' : undefined)
  const cerrar = () => setAbiertoEn(null)

  const enGrupos = grupos.some(g => g.items.some(i => i.href === pathname))
  const enFijosOcultos = fijos.slice(EN_BARRA).some(i => i.href === pathname)
  const pendGrupos = cuantos(grupos.flatMap(g => g.items))

  const tarjeta = (item, tono) => {
    const Icono = ICONOS[item.icono] || Package
    return (
      <Link key={item.href} href={item.href} prefetch={false} onClick={cerrar} className="mn-tarjeta" aria-current={actual(item)}>
        <i style={{ background: tono }}><Icono size={19} strokeWidth={2} /></i>
        <span>{item.label}</span>
        {numero(cuantos([item]))}
      </Link>
    )
  }

  return (
    <div className="mn">
      <header className="mn-tope">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-menu.webp" alt="" width={420} height={264} />
        Denog USA Compras
      </header>

      <nav className="mn-riel" aria-label="Menú principal">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-menu.webp" alt="Denog USA Compras" width={420} height={264} className="logo-saluda" />
        {fijos.map(item => {
          const Icono = ICONOS[item.icono] || Package
          return (
            <Link key={item.href} href={item.href} prefetch={false} onClick={cerrar} className="mn-boton" aria-current={actual(item)}>
              <Icono size={22} strokeWidth={2} />
              <span>{item.corto || item.label}</span>
              {numero(cuantos([item]))}
            </Link>
          )
        })}
        <button
          ref={botonMas} type="button" onClick={() => setAbiertoEn(abierto ? null : pathname)}
          aria-expanded={abierto} aria-controls="mn-panel"
          className={`mn-boton mn-mas ${enGrupos ? 'mn-aqui' : ''} ${enFijosOcultos ? 'mn-aqui-cel' : ''}`}
        >
          <LayoutGrid size={22} strokeWidth={2} />
          <span>Más</span>
          {numero(pendGrupos, 'mn-compu')}
          {numero(pendGrupos + cuantos(fijos.slice(EN_BARRA)), 'mn-cel')}
        </button>
      </nav>

      {abierto && (
        <>
          <div className="mn-velo" onClick={cerrar} />
          <div id="mn-panel" ref={panel} className="mn-panel" role="region" aria-label="Todas las secciones">
            <section className="mn-cel">
              <h2>Todos los días</h2>
              <div className="mn-tarjetas">{fijos.map(i => tarjeta(i, '#f3c3ae'))}</div>
            </section>
            {grupos.map(g => (
              <section key={g.label}>
                <h2>{g.label}</h2>
                <div className="mn-tarjetas">{g.items.map(i => tarjeta(i, g.tono))}</div>
              </section>
            ))}
            <button type="button" onClick={salir} className="mn-salir"><LogOut size={17} strokeWidth={2} /> Cerrar sesión</button>
          </div>
        </>
      )}

      <div className="mn-contenido">{children}</div>
    </div>
  )
}
