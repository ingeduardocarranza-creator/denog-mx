'use client'
import { useState } from 'react'

// Entrar a la cuenta sin salir de la pantalla (ni perder el carrito).
export default function Entrar({ onEntro }) {
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    if (!usuario.trim() || !password.trim()) { setError('Escribe tu usuario y tu contraseña.'); return }
    setCargando(true); setError('')
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: usuario.trim(), password }) })
      const d = await res.json()
      if (!d.ok) throw new Error(d.mensaje || 'Usuario o contraseña incorrectos.')
      const c = { id: d.id, nombre: d.nombre, rol: d.rol }
      localStorage.setItem('cliente', JSON.stringify(c))
      window.dispatchEvent(new Event('denog-sesion'))
      onEntro?.(c)
    } catch (err) {
      setError(err instanceof TypeError ? 'No hay conexión. Intenta otra vez.' : err.message)
    } finally { setCargando(false) }
  }

  return (
    <form onSubmit={enviar} className="grup" style={{ gap: 14 }}>
      <label className="cam">Usuario<input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" /></label>
      <label className="cam">Contraseña<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
      {error && <div className="avi r" role="alert">{error}</div>}
      <button className="btn" disabled={cargando}>{cargando ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}
