'use client'
import { useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { LLAVE_SALDO } from './tienda/Saldo'
import './cerrar-sesion.css'

// Botón de cerrar sesión para el panel, el punto de venta y el cliente. Está a
// la vista en todas las pantallas, así que siempre pregunta antes de salir.
// `nota`: aviso extra dentro de la pregunta.
export default function CerrarSesion({ className, style, nota, children }) {
  const ventana = useRef(null)
  const [nombre, setNombre] = useState('')
  const [saliendo, setSaliendo] = useState(false)
  const [error, setError] = useState('')

  const preguntar = () => {
    let n = ''
    try { n = JSON.parse(localStorage.getItem('cliente'))?.nombre || '' } catch { /* sin nombre */ }
    setNombre(n)
    setError('')
    ventana.current.showModal()
  }

  const salir = async () => {
    setSaliendo(true)
    setError('')
    try {
      // La cookie dura 30 días y solo el servidor puede quitarla. Si no contesta
      // no se aparenta que salió: la cuenta seguiría abierta en este equipo.
      const r = await fetch('/api/auth/logout', { method: 'POST' })
      if (!r.ok) throw new Error()
      localStorage.removeItem('cliente')
      localStorage.removeItem(LLAVE_SALDO)
      window.location.href = '/'
    } catch {
      setError('No se pudo cerrar la sesión. Revisa tu internet e intenta de nuevo.')
      setSaliendo(false)
    }
  }

  return (
    <>
      <button type="button" className={className} style={style} onClick={preguntar} aria-label="Cerrar sesión" title="Cerrar sesión">{children}</button>
      <dialog ref={ventana} className="cs" aria-label="Cerrar sesión" onClick={(e) => { if (e.target === e.currentTarget && !saliendo) ventana.current.close() }}>
        <div className="cs-caja">
          <span className="cs-ico"><LogOut size={26} aria-hidden="true" /></span>
          <strong>¿Cerrar sesión?</strong>
          {nombre && <p>Estás en la cuenta de <b>{nombre}</b>.</p>}
          {nota && <p>{nota}</p>}
          {error && <p role="alert" className="cs-error">{error}</p>}
          {/* "Cancelar" va primero: recibe el foco, y el Enter del lector de códigos no saca a nadie. */}
          <div className="cs-botones">
            <button type="button" className="cs-no" disabled={saliendo} onClick={() => ventana.current.close()}>Cancelar</button>
            <button type="button" className="cs-si" disabled={saliendo} onClick={salir}>{saliendo ? 'Saliendo…' : 'Sí, salir'}</button>
          </div>
        </div>
      </dialog>
    </>
  )
}
