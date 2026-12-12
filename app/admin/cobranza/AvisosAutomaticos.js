'use client'
import { useState } from 'react'

// Panel de avisos automáticos: quién recibe qué aviso y qué día.
// Reglas en lib/cobranza/automatico.js. Supone que nadie paga mientras tanto:
// el día que sale, se vuelve a calcular con el saldo de ese momento.

const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
const DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado']
const fechaLarga = (f) => { const d = new Date(f + 'T12:00:00'); return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}` }
const fechaCorta = (f) => { if (!f) return ''; const d = new Date(String(f).slice(0, 10) + 'T12:00:00'); return `${d.getDate()} ${MESES[d.getMonth()]}` }
const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`
const NOMBRE_AVISO = { por_vencer: 'por vencer', vencido: 'vencido' }

export default function AvisosAutomaticos({ automatico }) {
  const [abierto, setAbierto] = useState(false)
  if (!automatico) return null
  const { encendido, calendario = [] } = automatico
  const total = calendario.reduce((s, d) => s + d.mandar.length, 0)

  return (
    <div style={{ background: 'var(--sup)', border: '1px solid var(--w07)', borderRadius: 16, padding: '12px 15px', marginBottom: 16 }}>
      <button onClick={() => setAbierto(!abierto)}
        style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, width: '100%', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 800, fontSize: 14, color: 'var(--tinta)' }}>Avisos automáticos</span>
        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 7,
          color: encendido ? 'var(--verde-t)' : 'var(--gris-t)', background: encendido ? 'var(--verde-suave)' : 'var(--gris-suave)',
          border: `1px solid ${encendido ? 'var(--verde-borde)' : 'var(--gris-borde)'}` }}>
          {encendido ? 'Encendidos' : 'Apagados · solo vista previa'}
        </span>
        <span style={{ fontSize: 12.5, color: 'var(--w45)' }}>
          {total ? `${total} avisos en las próximas 3 semanas` : 'Nada programado en las próximas 3 semanas'}
        </span>
        <span style={{ marginLeft: 'auto', color: 'var(--w45)' }}>{abierto ? '▲' : '▼'}</span>
      </button>

      {abierto && (
        <div style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.55 }}>
          <div style={{ color: 'var(--w45)', marginBottom: 8 }}>
            Desde la entrega del 5 dic: 1er aviso el día de la fecha límite, 2º a los 3 días, 3º a los 5 (si cae domingo, el lunes).
            Sale a las 10 am. Se brinca a quien está en pausa, prometió pasar o ya tuvo recordatorio hoy o ayer.
          </div>
          {calendario.map(d => (
            <div key={d.dia} style={{ borderTop: '1px solid var(--w07)', padding: '8px 0' }}>
              <div style={{ fontWeight: 700, color: 'var(--tinta)', textTransform: 'capitalize' }}>{fechaLarga(d.dia)} · {d.mandar.length} cliente{d.mandar.length === 1 ? '' : 's'}</div>
              {d.mandar.map(m => (
                <div key={m.clienteId} style={{ color: 'var(--w60)' }}>
                  {m.nombre} · aviso {m.numero} ({NOMBRE_AVISO[m.aviso]}, {m.aviso === 'vencido' ? 'venció el' : 'antes del'} {fechaCorta(m.fechaAviso)}) · {fmt(m.saldo)}
                </div>
              ))}
              {d.omitir.map(m => (
                <div key={m.clienteId} style={{ color: 'var(--w38)' }}>{m.nombre} · no sale: {m.motivo}</div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
