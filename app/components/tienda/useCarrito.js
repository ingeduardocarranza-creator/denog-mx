'use client'
import { useCallback, useEffect, useState } from 'react'
import { leerCarrito, guardarCarrito, agregarAlCarrito, calcularTotales, CARRITO_EVENTO } from '../../../lib/mercadito/carritoUtils'

// El carrito en vivo: cambia igual si se agrega en esta pantalla o en otra pestaña.
export function useCarrito() {
  const [carrito, setCarrito] = useState([])
  useEffect(() => {
    const leer = () => setCarrito(leerCarrito())
    leer()
    window.addEventListener(CARRITO_EVENTO, leer)
    window.addEventListener('storage', leer)
    return () => { window.removeEventListener(CARRITO_EVENTO, leer); window.removeEventListener('storage', leer) }
  }, [])

  const cantidadDe = useCallback((p) => (p.variantes || [p]).reduce((n, v) => n + (carrito.find((l) => String(l.productoId) === String(v.id))?.cantidad || 0), 0), [carrito])
  // Regresa false si ya tiene en el carrito todas las piezas que hay.
  const agregar = useCallback((p, n = 1) => {
    const antes = leerCarrito()
    const despues = agregarAlCarrito(antes, p, n)
    if (despues === antes) return false
    guardarCarrito(despues)
    return true
  }, [])
  return { carrito, cantidadDe, agregar, ...calcularTotales(carrito) }
}
