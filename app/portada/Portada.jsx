'use client'
// Portada pública de denog.mx — diseño "escenas apiladas con scroll".
// Cuatro escenas: 1) Ingresar a tu cuenta, 2) Mercadito, 3) Método de compra,
// 4) Redes. El perrito interactúa en cada una (ver motor.js).
// La sesión, el login y el Mercadito son los mismos de siempre; solo cambió
// cómo se ve y se recorre.
import '../components/tienda/tienda.css'
import { MessageCircle, Sparkles } from 'lucide-react'
import { TarjetaProducto } from '../components/tienda/Piezas'
import { fotoDe } from '../../lib/mercadito/estudio'
import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { ESTILOS } from './estilos'
import { iniciarPortada } from './motor'
import { iniciarPasos } from './pasos'
import { ESCENA3 } from './escena3'
import { ESCENA4 } from './escena4'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
)

// Objetos fijos: si React recibe uno nuevo en cada render, reescribe la escena
// completa y corta la animación del perrito a la mitad.
const HTML3 = { __html: ESCENA3 }
const HTML4 = { __html: ESCENA4 }

const rutaSegunRol = (rol) =>
  rol === 'admin' ? '/admin/reportes'
  : (rol === 'vendedor' || rol === 'colaborador') ? '/admin/inicio'
  : rol === 'bodega' ? '/bodega'
  : '/cliente'

export default function Portada() {
  const [usuario,  setUsuario]  = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [cargando, setCargando] = useState(false)
  const [productosMercadito, setProductosMercadito] = useState([])
  const [categorias, setCategorias] = useState([])
  const [sesionActiva, setSesionActiva] = useState(null)
  const [aviso,    setAviso]    = useState('')
  const usuarioInputRef = useRef(null)
  const apiRef = useRef(null)
  const primera = useRef(true)
  const router = useRouter()

  // Motor de animaciones y de paso por secciones.
  useEffect(() => {
    apiRef.current = iniciarPortada()
    const pararPasos = iniciarPasos()
    return () => { pararPasos(); apiRef.current?.destroy(); apiRef.current = null }
  }, [])

  // Si cambia el contenido de la tarjeta (sesión activa o no), la rasgadura
  // se recalcula con el tamaño nuevo.
  useEffect(() => {
    if (primera.current) { primera.current = false; return }
    apiRef.current?.relayout()
  }, [sesionActiva])

  const irAlFormulario = () => {
    apiRef.current?.goTo(0)
    // En celulares la tarjeta puede quedar abajo dentro de la escena: se baja hasta ella.
    const s1 = document.getElementById('s1'), cw = document.getElementById('cardwrap')
    if (s1 && cw && s1.scrollHeight > s1.clientHeight + 2) {
      s1.scrollTo({ top: Math.max(0, cw.offsetTop - 120), behavior: 'smooth' })
    }
    setTimeout(() => usuarioInputRef.current?.focus({ preventScroll: true }), 1100)
  }

  // La única sesión que de verdad deja entrar es la cookie firmada, que dura
  // 30 días. El dato de localStorage no caduca nunca, así que por sí solo
  // hacía que la portada dijera "Sesión activa" cuando ya no había nada.
  const verificarSesion = async () => {
    let data
    try {
      const res = await fetch('/api/auth/sesion', { cache: 'no-store' })
      data = await res.json()
    } catch {
      return { error: 'red' }   // sin conexión: no tocamos lo que ya se ve
    }
    if (data?.ok) {
      localStorage.setItem('cliente', JSON.stringify(data.sesion))
      setSesionActiva(data.sesion)
      return { sesion: data.sesion }
    }
    localStorage.removeItem('cliente')
    setSesionActiva(null)
    return { sesion: null }
  }

  const irAMiCuenta = async () => {
    // Se vuelve a preguntar por si la cookie caducó con la portada abierta.
    const r = await verificarSesion()
    if (r.sesion) { router.push(rutaSegunRol(r.sesion.rol)); return }
    if (r.error) { setAviso('No hay conexión. Revisa tu internet e intenta de nuevo.'); return }
    setAviso('Tu sesión expiró. Vuelve a entrar con tu usuario y contraseña.')
    irAlFormulario()
  }

  const irALogin = () => {
    if (sesionActiva) { irAMiCuenta(); return }
    irAlFormulario()
  }

  const cerrarSesionPortada = async () => {
    // Antes solo borraba el dato del navegador: la cookie seguía viva 30 días.
    try { await fetch('/api/auth/logout', { method: 'POST' }) } catch { /* igual limpiamos aquí */ }
    localStorage.removeItem('cliente')
    setSesionActiva(null)
    setAviso('')
    irAlFormulario()
  }

  useEffect(() => {
    // Se pinta al instante con lo que haya guardado y en seguida se confirma
    // contra la cookie, que es la que manda.
    const datos = localStorage.getItem('cliente')
    if (datos) {
      try { setSesionActiva(JSON.parse(datos)) } catch { localStorage.removeItem('cliente') }
    }
    const expirada = new URLSearchParams(window.location.search).get('sesion') === 'expirada'
    if (expirada) {
      setAviso('Tu sesión expiró. Vuelve a entrar con tu usuario y contraseña.')
      window.history.replaceState(null, '', '/')
    }
    // Solo se pregunta si hay algo que confirmar. La portada la abre gente sin
    // sesión todo el día y no tiene caso gastar una llamada por cada visita.
    if (datos || expirada) verificarSesion()
  }, [])

  useEffect(() => {
    // Uno de cada categoría, los más nuevos y con foto de estudio, para que se
    // vea de todo. Lo demás está en el Mercadito completo.
    supabase.from('productos_tienda').select('id, nombre, precio_venta, imagen_url, stock, categoria')
      .eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0).order('id', { ascending: false }).limit(300)
      .then(({ data }) => {
        const todos = data || []
        const cuantosHay = {}
        todos.forEach((p) => { if (p.categoria) cuantosHay[p.categoria] = (cuantosHay[p.categoria] || 0) + 1 })
        setCategorias(Object.keys(cuantosHay).sort((a, b) => cuantosHay[b] - cuantosHay[a]).slice(0, 5))
        const orden = [...todos.filter((p) => fotoDe(p.id, p.imagen_url)?.linda), ...todos.filter((p) => !fotoDe(p.id, p.imagen_url)?.linda && p.imagen_url)]
        const vistas = new Set()
        const primero = orden.filter((p) => !vistas.has(p.categoria) && vistas.add(p.categoria))
        setProductosMercadito([...primero, ...orden.filter((p) => !primero.includes(p))].slice(0, 5))
      })
  }, [])

  // Los avisos se quitan solos para que no tapen la portada.
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(''), 9000)
    return () => clearTimeout(t)
  }, [aviso])
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(''), 7000)
    return () => clearTimeout(t)
  }, [error])

  const handleLogin = async (e) => {
    e.preventDefault()
    if (!usuario.trim() || !password.trim()) { setError('Completa todos los campos'); return }
    setCargando(true)
    setError('')
    setAviso('')
    try {
      const res  = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: usuario.trim(), password }),
      })
      const data = await res.json()
      if (data.ok) {
        const c = { id: data.id, nombre: data.nombre, rol: data.rol }
        localStorage.setItem('cliente', JSON.stringify(c))
        setSesionActiva(c)
        router.push(rutaSegunRol(data.rol))
      } else {
        setError(data.mensaje || 'Usuario o contraseña incorrectos')
      }
    } catch {
      setError('Error de conexión')
    } finally {
      setCargando(false)
    }
  }

  const irAMercadito = (e) => { e.preventDefault(); router.push('/mercadito') }

  return (
    <>
      <style>{ESTILOS}</style>

      <header className="top"><div className="wrap">
        <div className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo" id="logo" src="/assets/wordmark-v2.png" alt="Denog" width="92" height="83" />
          <div><b>Denog</b><span>USA COMPRAS</span></div>
        </div>
        <div className="hdr-actions">
          <a className="btn ghost" href="/mercadito" onClick={irAMercadito}>Mercadito</a>
          <button className="btn" type="button" onClick={irALogin}>{sesionActiva ? 'Mi cuenta →' : 'Iniciar sesión'}</button>
        </div>
      </div></header>

      {(aviso || error) && (
        <div className={'toast ' + (aviso ? 'a' : 'e')} role="alert">{aviso || error}</div>
      )}

      <nav className="dots" aria-label="Secciones">
        <button data-go="s1" aria-current="true" aria-label="Mi cuenta"><span>Mi cuenta</span></button>
        <button data-go="s2" aria-label="Mercadito"><span>Mercadito</span></button>
        <button data-go="s3" aria-label="Cómo comprar"><span>Cómo comprar</span></button>
        <button data-go="s4" aria-label="Redes"><span>Redes</span></button>
      </nav>

      <div className="pstage" id="pstage">

        {/* ============ ESCENA 1 ============ */}
        <section className="scene in" id="s1" data-label="Mi cuenta" data-n="01">
          <div className="wrap"><div className="hero">
            <div>
              <span className="badge"><i></i>EE. UU. → México · Compras sin fronteras</span>
              <h1>Lo mejor de Estados Unidos, <span>en la puerta de tu casa.</span></h1>
              <p className="tl">✨ My Happy Shopping</p>
              <p className="sub">Compra en cualquier tienda de EE. UU. y nosotros lo traemos hasta México. Tú eliges, Denog se encarga de comprar, traer y entregar.</p>
              <div className="bul"><span>Compras en USA</span><span>Seguimiento en tiempo real</span></div>
              <div className="cta"><a className="btn" href="#s2" data-go="s2">Ver el Mercadito</a></div>
            </div>
            <div className="cardwrap" id="cardwrap">
              <div className="shadowbox">
                <form className="glass login" id="login" onSubmit={handleLogin}>
                  {sesionActiva ? (
                    <>
                      <span className="who"><i></i>Sesión activa</span>
                      <h2>Hola de nuevo, {sesionActiva.nombre?.split(' ')[0]} 👋</h2>
                      <p>Ya iniciaste sesión en este dispositivo.</p>
                      <button className="btn" type="button" onClick={irAMiCuenta}>Continuar →</button>
                      <button className="btn out" type="button" onClick={cerrarSesionPortada}>Cerrar sesión / entrar con otra cuenta</button>
                    </>
                  ) : (
                    <>
                      <h2>Hola 👋</h2><p>Ingresa a tu cuenta</p>
                      <label htmlFor="u">Usuario</label>
                      <input id="u" ref={usuarioInputRef} type="text" placeholder="Tu usuario" autoComplete="username"
                        value={usuario} onChange={(e) => { setUsuario(e.target.value); setError('') }} />
                      <label htmlFor="p">Contraseña</label>
                      <input id="p" type="password" placeholder="Tu contraseña" autoComplete="current-password"
                        value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />
                      <button className="btn" type="submit" disabled={cargando}>{cargando ? 'Ingresando…' : 'Entrar'}</button>
                      <a className="forgot" href="https://wa.me/526625486432" target="_blank" rel="noreferrer">¿Olvidaste tu contraseña? WhatsApp 💬</a>
                    </>
                  )}
                </form>
                <svg className="tear" id="tear" aria-hidden="true"></svg>
              </div>
              <button className="dogpull" id="dogpull" type="button" aria-label="El perrito arranca la esquina de la tarjeta; tócalo para verlo otra vez">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img id="pd1" alt="" width="180" height="140" />
              </button>
              <svg className="tear tear2" id="tear2" aria-hidden="true"></svg>
            </div>
          </div></div>
        </section>

        {/* ============ ESCENA 2 ============ */}
        <section className="scene" id="s2" data-label="Mercadito" data-n="02">
          <div className="wrap"><div className="cn merca">
            <div className="mh">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="dog" data-dog="senalar" alt="Chapo señala los productos" width="150" height="141" />
              <div><h2>Mercadito</h2><p>Para tu próxima entrega o para llevártelo hoy</p></div>
              <a className="btn" href="/mercadito" onClick={irAMercadito}>Ver todo</a>
            </div>
            {categorias.length > 0 && (
              <div className="chs">{categorias.map((c) => (
                <a key={c} className="ch" href={`/mercadito?categoria=${encodeURIComponent(c)}`} onClick={(e) => { e.preventDefault(); router.push(`/mercadito?categoria=${encodeURIComponent(c)}`) }}>{c}</a>
              ))}</div>
            )}
            <div className="mg" id="grid">{productosMercadito.map((p, k) => <div key={p.id} className="cae" style={{ '--k': k }}><TarjetaProducto producto={p} /></div>)}</div>
            {productosMercadito.length > 0 && (
              <div className="mp"><span><MessageCircle size={20} />Pide por WhatsApp o desde tu cuenta</span><span><Sparkles size={20} />Productos nuevos cada semana</span></div>
            )}
          </div></div>
        </section>

        {/* ============ ESCENA 3 ============ */}
        <section className="scene" id="s3" data-label="Cómo comprar" data-n="03" dangerouslySetInnerHTML={HTML3} />

        {/* ============ ESCENA 4 ============ */}
        <section className="scene" id="s4" data-label="Redes" data-n="04" dangerouslySetInnerHTML={HTML4} />

      </div>
      <div className="ptrack"><div className="psnap"></div><div className="psnap"></div><div className="psnap"></div><div className="psnap"></div></div>
    </>
  )
}
