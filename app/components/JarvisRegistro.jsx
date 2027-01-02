'use client'

import { useEffect } from 'react'

// No se ve. Las tareas de Chapo que se comprueban solas (abrir caja, ventas,
// corte) se guardan cuando alguien consulta /api/jarvis. Antes lo hacía la
// burbuja, que Lalo quitó porque estorbaba (1 ene 2027); sin esta consulta el
// cumplimiento del equipo saldría en cero.
const CADA_MS = 5 * 60000

export default function JarvisRegistro() {
  useEffect(() => {
    let rol = null
    try { rol = JSON.parse(localStorage.getItem('cliente') || 'null')?.rol } catch { /* sin sesión */ }
    if (rol !== 'admin' && rol !== 'vendedor') return
    const registrar = () => fetch('/api/jarvis', { keepalive: true }).catch(() => { /* sin conexión: a la siguiente */ })
    const enTurno = () => { if (!document.hidden) registrar() }
    // Al guardar el celular o cerrar la pestaña, para no perder lo último (el corte).
    const alSalir = () => { if (document.hidden) registrar() }
    const primera = setTimeout(enTurno, 8000)
    const reloj = setInterval(enTurno, CADA_MS)
    document.addEventListener('visibilitychange', alSalir)
    return () => { clearTimeout(primera); clearInterval(reloj); document.removeEventListener('visibilitychange', alSalir) }
  }, [])
  return null
}
