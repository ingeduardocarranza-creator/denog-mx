'use client'
import { useEffect, useState } from 'react'

// Total a pagar del domicilio para el cliente: productos por pagar + envío.
// Envío: de 0 a 5 km $50, de 5.1 km en adelante $70 (lo calcula /api/domicilios/distancia).
const fmt = (n) => `$${Math.round(Number(n) || 0).toLocaleString('es-MX')}`
const tinta = '#2a2118'
const suave = 'rgba(42,33,24,0.62)'
const fila = { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, padding: '7px 0', fontSize: 14 }

export default function TotalDomicilio({ direccion, colonia, productos }) {
  const [res, setRes] = useState(null)
  const listo = (direccion || '').trim().length >= 4 && (colonia || '').trim().length >= 2
  const clave = `${direccion || ''}|${colonia || ''}`

  useEffect(() => {
    if (!listo) return
    let vivo = true
    const t = setTimeout(async () => {
      try {
        const d = await fetch('/api/domicilios/distancia', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ direccion, colonia }),
        }).then((r) => r.json())
        if (vivo) setRes({ clave, datos: d })
      } catch { if (vivo) setRes({ clave, datos: { ok: false } }) }
    }, 500)
    return () => { vivo = false; clearTimeout(t) }
  }, [clave, listo, direccion, colonia])

  const dist = listo && res?.clave === clave ? res.datos : null
  const envio = dist?.ok && dist.dentroCobertura ? dist.costoEnvio : null
  const fuera = dist?.ok && !dist.dentroCobertura

  return (
    <div style={{ marginTop: 14, borderTop: '1.5px dashed rgba(42,33,24,0.15)', paddingTop: 10 }}>
      <div style={fila}>
        <span style={{ color: suave }}>🛍️ Tus productos (por pagar)</span>
        <span style={{ color: tinta, fontWeight: 700 }}>{fmt(productos)}</span>
      </div>
      <div style={fila}>
        <span style={{ color: suave }}>
          🚚 Envío a domicilio
          {dist?.ok && <span style={{ fontSize: 12 }}> · {dist.distanciaKm} km</span>}
        </span>
        <span style={{ color: tinta, fontWeight: 700 }}>
          {!listo ? '—' : !dist ? 'calculando…' : envio != null ? fmt(envio) : '—'}
        </span>
      </div>
      {!listo && (
        <div style={{ color: suave, fontSize: 12.5, padding: '2px 0 6px' }}>Elige o agrega tu dirección para calcular el envío.</div>
      )}
      {fuera && <div style={{ color: '#a3432b', fontSize: 12.5, padding: '2px 0 6px' }}>Tu dirección queda a más de 15 km; te confirmamos el envío por WhatsApp.</div>}
      {dist && !dist.ok && <div style={{ color: suave, fontSize: 12.5, padding: '2px 0 6px' }}>No pudimos calcular el envío; te lo confirmamos por WhatsApp.</div>}
      <div style={{ background: 'linear-gradient(135deg,#c1553a,#a3432b)', borderRadius: 16, padding: '13px 16px', marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 10px 24px rgba(193,85,58,0.28)' }}>
        <div>
          <div style={{ color: '#fff', fontWeight: 800, fontSize: 15 }}>Total a pagar al entregar</div>
          <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11.5, marginTop: 2 }}>Envío: $50 hasta 5 km · $70 de 5.1 km en adelante</div>
        </div>
        <div style={{ color: '#fff', fontWeight: 800, fontSize: 22, fontFamily: 'var(--font-baloo2)' }}>{fmt((productos || 0) + (envio || 0))}</div>
      </div>
    </div>
  )
}
