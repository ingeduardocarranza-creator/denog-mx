'use client'
import { Send } from 'lucide-react'
import { MENSAJE, chat } from '@/lib/clientes/acceso'

// Al dar de alta a alguien desde Pedidos o Apartados: su contraseña se hace
// sola y este es el momento de mandársela.
export default function AccesoNuevo({ acceso: { c, clave } }) {
  return (
    <div role="status" style={{ display: 'grid', gap: 9, marginTop: 9, padding: '13px 14px', borderRadius: 18, background: 'rgba(11,110,79,.11)', color: '#0a5a41', fontSize: 14.5, fontWeight: 600, lineHeight: 1.45 }}>
      <span style={{ overflowWrap: 'anywhere' }}>{c.nombre} ya es cliente.<br />Usuario: <b>{c.usuario}</b><br />Contraseña: <b>{clave}</b></span>
      <a className="pv-claro" style={{ whiteSpace: 'normal', textAlign: 'center', minWidth: 0 }} href={chat(c.telefono, MENSAJE.bienvenida(c, clave))} target="_blank" rel="noreferrer"><Send size={18} aria-hidden />Mandársela por WhatsApp</a>
    </div>
  )
}
