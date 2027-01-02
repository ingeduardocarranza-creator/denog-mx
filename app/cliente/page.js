'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { MessageCircle, Sparkles, Truck } from 'lucide-react'
import Marco, { Cargando, useMarco } from '../components/tienda/Marco'
import { PedidoPorConfirmar, SinAlcanzar, SinConexion, TarjetaDomicilio, TarjetaEntrega, TarjetaPago, VentanasCuenta } from '../components/tienda/Cuenta'
import Recoger from '../components/tienda/Recoger'
import { cuantos, Seccion, TarjetaProducto, VerMas } from '../components/tienda/Piezas'
import { useCarrito } from '../components/tienda/useCarrito'
import { useCuenta } from '../components/tienda/useCuenta'
import Seguimiento from '../seguimiento/[token]/Seguimiento'
import { agruparPublicaciones } from '../../lib/mercadito/variantes'
import { COLUMNAS_PUBLICAS } from '../../lib/mercadito/columnas'
import { fotoDe } from '../../lib/mercadito/estudio'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')

// "ANA MARIA LOPEZ" se saluda "Ana".
const primerNombre = (n) => { const x = String(n || '').trim().split(/\s+/)[0] || ''; return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase() }

export default function ClienteInicio() {
  return <Marco tab="inicio" inicio><Inicio /></Marco>
}

function Inicio() {
  const { cuenta, recargar } = useCuenta()
  const { cliente } = useMarco()
  const [ver, setVer] = useState(null)
  const [demoMapa] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo_mapa'))
  const listos = cuenta ? cuenta.entregas.filter((e) => e.lista).reduce((n, e) => n + e.porRecoger.length, 0) : 0

  return (
    <>
      <div className="hola"><h1>{cliente ? `Hola, ${primerNombre(cliente.nombre)}` : '\u00a0'}</h1></div>
      {!cuenta ? <Cargando /> : !cuenta.ok ? <SinConexion onOtra={recargar} /> : (
        <div className="dosc">
          <div className="pila">
            <TarjetaPago cuenta={cuenta} onVer={setVer} />
            <Recoger cuenta={cuenta} onVer={setVer} onEntregado={recargar} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Link className="cla dom" href="/cliente/domicilio"><Truck size={20} />Domicilio</Link>
              <a className="cla wa" href="https://wa.me/526625486432" target="_blank" rel="noreferrer"><MessageCircle size={20} />WhatsApp</a>
            </div>
          </div>
          <div className="pila">
            {demoMapa && <Seguimiento token="demo" compacto />}
            {cuenta.activos.map((d) => <TarjetaDomicilio key={d.id} d={d} cuenta={cuenta} onVer={setVer} />)}
            {cuenta.entregas.map((e) => <TarjetaEntrega key={e.k} e={e} onVer={setVer} />)}
            {cuenta.porConfirmar.map((p) => <PedidoPorConfirmar key={p.id} p={p} />)}
            {cuenta.sinAlcanzar.map((p) => <SinAlcanzar key={p.id} p={p} />)}
            {!cuenta.entregas.length && !cuenta.activos.length && !cuenta.porConfirmar.length && <section className="hoja"><h3>No tienes entregas pendientes</h3><p className="nota">Cuando compres algo, aquí verás cómo va.</p></section>}
          </div>
        </div>
      )}
      <Nuevo nota={listos ? 'Recógelo junto con tu entrega' : 'En el Mercadito'} />
      {cuenta && <VentanasCuenta cuenta={cuenta} ver={ver} onVer={setVer} />}
    </>
  )
}

function Nuevo({ nota }) {
  const { avisar, agregado } = useMarco()
  const { agregar, cantidadDe } = useCarrito()
  const [l, setL] = useState([])
  const [categorias, setCategorias] = useState([])
  const [total, setTotal] = useState(0)
  useEffect(() => {
    supabase.from('productos_tienda').select(COLUMNAS_PUBLICAS).eq('activo', true).eq('mostrar_en_mercadito', true).gt('stock', 0).order('id', { ascending: false }).limit(300).then(({ data }) => {
      const todos = agruparPublicaciones(data || [])
      const lindos = todos.filter((p) => fotoDe(p.id, p.imagen_url)?.linda)
      setL((lindos.length ? lindos : todos).slice(0, 10)); setTotal(todos.length)
      const c = {}
      todos.forEach((p) => { if (p.categoria) c[p.categoria] = (c[p.categoria] || 0) + 1 })
      setCategorias(Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 8))
    })
  }, [])
  if (!l.length) return null
  const poner = (p) => (agregar(p) ? agregado(p) : avisar(`Solo hay ${cuantos(p.stock, 'pieza', 'piezas')}`))
  return (
    <Seccion icono={Sparkles} titulo="Recién llegado" nota={nota} mas={<VerMas href="/mercadito">Ver todo</VerMas>}>
      <div className="chs">{categorias.map((c) => <Link key={c} className="ch" style={{ display: 'flex', alignItems: 'center' }} href={`/mercadito?categoria=${encodeURIComponent(c)}`}>{c}</Link>)}</div>
      <div className="riel">{l.map((p) => <TarjetaProducto key={p.id} producto={p} enCarrito={cantidadDe(p)} onAgregar={p.variantes ? null : poner} />)}</div>
      <Link className="cla" href="/mercadito" style={{ maxWidth: 360, margin: '6px auto 0' }}>Ver los {total} productos</Link>
    </Seccion>
  )
}
