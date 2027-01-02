import { useCallback, useEffect, useRef, useState } from 'react'
import { prepararSonido, sonarAviso } from '../pos/sonidoCobro'

const CADA = 12000
export const pedir = (url, cuerpo, method = 'PATCH') => fetch(url, cuerpo ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : { cache: 'no-store' })
  .then((r) => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta de nuevo.' }))

// Los clientes que avisaron que vienen, para el punto de venta. Suena cuando
// entra uno nuevo y vuelve a sonar cada minuto mientras nadie lo abra.
export function useRecogidas(activo) {
  const [lista, setLista] = useState([])
  const sono = useRef({})
  const turno = useRef(0)
  const cargar = useCallback(async () => {
    const mio = ++turno.current
    const d = await pedir('/api/recogidas')
    if (d.ok && mio === turno.current) setLista(d.recogidas)
  }, [])
  // El navegador solo deja sonar después de un toque en la página.
  useEffect(() => {
    if (!activo) return
    window.addEventListener('pointerdown', prepararSonido, { once: true })
    window.addEventListener('keydown', prepararSonido, { once: true })
    const ver = () => { if (!document.hidden) cargar() }
    const primera = setTimeout(ver, 0)
    const reloj = setInterval(ver, CADA)
    document.addEventListener('visibilitychange', ver)
    return () => {
      clearTimeout(primera); clearInterval(reloj)
      document.removeEventListener('visibilitychange', ver)
      window.removeEventListener('pointerdown', prepararSonido); window.removeEventListener('keydown', prepararSonido)
    }
  }, [activo, cargar])
  useEffect(() => {
    const ahora = Date.now()
    const nuevos = lista.filter((r) => !r.visto_en && !r.vencida && ahora - (sono.current[r.id] || 0) > 55000)
    if (!nuevos.length) return
    nuevos.forEach((r) => { sono.current[r.id] = ahora })
    sonarAviso()
  }, [lista])
  const hoy = lista.filter((r) => !r.vencida)
  return { lista, cargar, nuevo: hoy.find((r) => !r.visto_en) || null, pendientes: hoy.filter((r) => r.estado !== 'listo' || r.falta).length }
}
