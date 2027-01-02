'use client'
import { useEffect, useState } from 'react'
import { pesos } from '@/app/components/caja/Piezas'
import { Linea } from './Partes'

// Resumen de lo que se está agendando: distancia desde la tienda, envío ($50
// hasta 5 km, $70 de ahí en adelante) y cuánto se cobra al entregar.
// `porPagar` es lo que falta de la mercancía, ya sin anticipos.
// `cliente`: lo lee el cliente en su cuenta.
export default function ResumenDomicilio({ direccion, colonia, porPagar, cliente = false, children }) {
  const [res, setRes] = useState(null)   // { clave, datos }
  const clave = `${direccion || ''}|${colonia || ''}`
  const listo = (direccion || '').trim().length >= 4 && (colonia || '').trim().length >= 2

  useEffect(() => {
    if (!listo) return
    const t = setTimeout(async () => {
      const datos = await fetch('/api/domicilios/distancia', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direccion, colonia }),
      }).then(r => r.json()).catch(() => ({ ok: false }))
      setRes({ clave, datos })
    }, 900)
    return () => clearTimeout(t)
  }, [clave, listo, direccion, colonia])

  const dist = listo && res?.clave === clave ? res.datos : null
  const envio = dist?.ok && dist.dentroCobertura ? dist.costoEnvio : null
  return (
    <div className="dm-res">
      <h3>Resumen</h3>
      <Linea nombre="Distancia">{!listo ? 'Falta la dirección' : !dist ? 'Calculando…' : dist.ok ? `${dist.distanciaKm} km` : 'Sin calcular'}</Linea>
      <Linea nombre="Productos por pagar">{pesos(porPagar)}</Linea>
      <Linea nombre="Envío">{envio != null ? pesos(envio) : 'Por confirmar'}</Linea>
      <div><span className="cj-su">{cliente ? 'Pagas al recibir' : 'Cobrar al entregar'}</span><div className="cj-gran cj-m">{pesos(porPagar + (envio || 0))}</div></div>
      {dist?.ok && !dist.dentroCobertura && <p className="dm-msg mal">Queda fuera de la zona de cobertura, que es de 15 km</p>}
      <p className="cj-su">{cliente ? 'Te confirmamos el envío por WhatsApp.' : 'El envío se confirma después, en la tarjeta del domicilio.'}</p>
      {children}
    </div>
  )
}
