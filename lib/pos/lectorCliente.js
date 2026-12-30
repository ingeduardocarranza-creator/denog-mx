import { useEffect, useRef } from 'react'

// El QR del estado de cuenta trae el código del cliente (D-XXXXX). La pistola
// USB lo escribe como si fuera un teclado, y eso tiene dos trampas:
//
//  - La pistola "teclea" en inglés. Con la computadora en teclado español el
//    guion sale como apóstrofo (D'XXXXX) o como otro signo. Por eso se comparan
//    solo letras y números.
//  - Escribe donde esté el cursor. Si nadie tiene el foco en el buscador, el
//    código se perdía. Por eso se escucha en toda la página.
const soloLetras = (t) => (t || '').toUpperCase().replace(/[^A-Z0-9]/g, '')

export function buscarClientePorCodigo(texto, clientes) {
  const codigo = soloLetras(texto)
  if (!/^D[A-Z0-9]{5}$/.test(codigo)) return null
  return (clientes || []).find((c) => soloLetras(c.codigo_recoleccion) === codigo) || null
}

// Una pistola manda cada letra en unos milisegundos; una persona tarda más.
const PAUSA_MAX = 100

const esCampo = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')

// Deja el campo como estaba antes de la ráfaga (avisándole a React).
const restaurar = (el, valor) => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement
  Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, valor)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

// `texto` es lo escrito en el buscador de clientes: cubre a quien teclea el
// código a mano y a las pistolas lentas. `activo` se apaga durante el cobro.
export function useLectorCliente({ clientes, texto, activo, onCliente }) {
  const ref = useRef({})
  useEffect(() => { ref.current = { clientes, activo, onCliente } })

  useEffect(() => {
    if (!ref.current.activo) return
    const cliente = buscarClientePorCodigo(texto, clientes)
    if (cliente) ref.current.onCliente(cliente)
  }, [texto, clientes])

  useEffect(() => {
    let rafaga = ''
    let ultima = 0
    let campo = null
    let antes = ''
    let leidoEn = 0

    const alTeclear = (e) => {
      const ahora = Date.now()
      // El Enter con que termina la pistola no debe apretar el botón enfocado.
      if (e.key === 'Enter' && ahora - leidoEn < 300) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      const { clientes, activo, onCliente } = ref.current
      if (!activo) { rafaga = ''; return }
      if (e.ctrlKey || e.metaKey || e.key.length !== 1) return

      if (ahora - ultima > PAUSA_MAX || e.target !== campo) {
        rafaga = ''
        campo = e.target
        antes = esCampo(campo) ? campo.value : ''
      }
      ultima = ahora
      rafaga += e.key

      const cliente = buscarClientePorCodigo(rafaga, clientes)
      if (!cliente) return
      e.preventDefault()
      rafaga = ''
      leidoEn = ahora
      if (esCampo(campo)) restaurar(campo, antes)
      onCliente(cliente)
    }

    window.addEventListener('keydown', alTeclear, true)
    return () => window.removeEventListener('keydown', alTeclear, true)
  }, [])
}
