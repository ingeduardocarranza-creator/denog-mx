'use client'
// Para el administrador, en todo el panel: alguien pidió en el Mercadito y
// nadie lo ha revisado. Va en su propio renglón, no flota sobre la pantalla.
import './mercadito.css'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Bell, ChevronRight } from 'lucide-react'
import { hace } from '../../../lib/mercadito/mensajes'

const MINUTOS = 10

export default function AvisoEspera() {
  const [d, setD] = useState(null)
  const ruta = usePathname()
  useEffect(() => {
    const ver = () => {
      if (document.hidden) return
      fetch('/api/mercadito/pendientes').then((r) => r.json()).then((x) => {
        if (!x.ok) return
        const p = x.primero
        setD(p && Date.now() - new Date(p.creado_en).getTime() >= MINUTOS * 60000 ? { ...p, cuantos: x.count, hace: hace(p.creado_en) } : null)
      }).catch(() => {})
    }
    ver()
    const reloj = setInterval(ver, 60000)
    return () => clearInterval(reloj)
    // Al cambiar de sección se revisa otra vez: si ya se confirmó, se quita.
  }, [ruta])
  // En la caja ya sale su propio aviso.
  if (!d || ruta === '/admin/mercadito' || ruta === '/admin/punto-venta') return null
  return (
    <Link className="mk-avi mk-espera" href="/admin/mercadito">
      <Bell size={20} aria-hidden />
      <span>{d.nombre} pidió en el Mercadito {d.hace} y nadie lo ha revisado{d.cuantos > 1 ? `. Hay ${d.cuantos} por confirmar` : ''}</span>
      <b>Revisar</b><ChevronRight size={20} aria-hidden />
    </Link>
  )
}
