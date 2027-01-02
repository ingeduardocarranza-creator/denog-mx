'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import Marco, { Cargando } from '../../components/tienda/Marco'
import { Apartados, PedidoPorConfirmar, Recibiste, SinAlcanzar, SinConexion, TarjetaDomicilio, TarjetaEntrega, TarjetaPago, useAncla, VentanasCuenta } from '../../components/tienda/Cuenta'
import { LLAVE_SALDO } from '../../components/tienda/Saldo'
import { useCuenta } from '../../components/tienda/useCuenta'

export default function MiCuenta() {
  return <Marco tab="cuenta" titulo="Mi cuenta"><Cuenta /></Marco>
}

function Cuenta() {
  const { cuenta, recargar } = useCuenta()
  const [ver, setVer] = useState(null)
  const [todo, setTodo] = useState(() => typeof window !== 'undefined' && window.location.hash === '#historial')
  const router = useRouter()
  useAncla(!!cuenta)
  const abrir = (v) => (v?.v === 'todo' ? setTodo(true) : setVer(v))

  const salir = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    localStorage.removeItem('cliente')
    localStorage.removeItem(LLAVE_SALDO)
    router.push('/')
  }
  const cerrar = <button type="button" className="cla" onClick={salir}><LogOut size={19} />Cerrar sesión</button>

  if (!cuenta) return <Cargando />
  if (!cuenta.ok) return <><SinConexion onOtra={recargar} />{cerrar}</>
  return (
    <>
      <div className="hola solo"><h1 style={{ fontSize: 44 }}>Mi cuenta</h1></div>
      <div className="dosc">
        <div className="pila"><TarjetaPago cuenta={cuenta} onVer={abrir} /><Apartados cuenta={cuenta} /></div>
        <div className="pila">
          {cuenta.porConfirmar.map((p) => <PedidoPorConfirmar key={p.id} p={p} />)}
          {cuenta.sinAlcanzar.map((p) => <SinAlcanzar key={p.id} p={p} />)}
          {cuenta.activos.map((d) => <TarjetaDomicilio key={d.id} d={d} cuenta={cuenta} onVer={abrir} />)}
          {cuenta.entregas.map((e) => <TarjetaEntrega key={e.k} e={e} onVer={abrir} />)}
          <Recibiste cuenta={{ ...cuenta, todoHistorial: todo }} onVer={abrir} />
          {cerrar}
        </div>
      </div>
      <VentanasCuenta cuenta={cuenta} ver={ver} onVer={setVer} />
    </>
  )
}
