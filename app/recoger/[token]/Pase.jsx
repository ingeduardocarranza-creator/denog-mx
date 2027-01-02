'use client'
import '../../components/tienda/tienda.css'
import '../../components/tienda/recoger.css'
import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { Codigo } from '../../components/tienda/Cuenta'

export default function Pase({ token }) {
  const [d, setD] = useState(null)
  useEffect(() => {
    let vivo = true
    const ver = () => {
      if (document.hidden) return
      fetch(`/api/recoger/${token}`, { cache: 'no-store' }).then(async (r) => (r.status === 404 ? { ok: true, estado: 'vencido' } : r.json()))
        .then((x) => { if (vivo) setD((a) => (x.ok ? x : a || { estado: 'sin' })) }).catch(() => { if (vivo) setD((a) => a || { estado: 'sin' }) })
    }
    ver()
    const reloj = setInterval(ver, 20000)
    document.addEventListener('visibilitychange', ver)
    return () => { vivo = false; clearInterval(reloj); document.removeEventListener('visibilitychange', ver) }
  }, [token])

  return (
    <div className="cn cn-fondo">
      <main className="rc-pase">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-denog.webp" alt="Denog" />
        {!d ? <div className="esq" style={{ height: 420 }} />
          : d.codigo ? <>
            <h1>Recoges el pedido de {d.nombre}</h1>
            <section className="hoja"><div className="qr" style={{ width: '100%', maxWidth: 300 }}><Codigo texto={d.codigo} /></div><h2 style={{ fontSize: 21 }}>Enseña este código en la tienda</h2></section>
            <div className="avi"><b>{d.estado === 'listo' ? 'Ya está listo.' : 'Lo están preparando.'}</b>{d.cierra ? ` Hoy cerramos a las ${d.cierra}.` : ''}</div>
          </>
            : d.estado === 'usado' ? <section className="hoja" style={{ alignItems: 'center' }}><CircleCheck size={48} color="#0b6e4f" /><h1>Ya se recogió</h1><p className="nota">Este código ya no se puede usar.</p></section>
              : d.estado === 'sin' ? <section className="hoja"><h1>No hay conexión</h1><p className="nota">Revisa tu internet. Se vuelve a intentar solo.</p></section>
                : <section className="hoja"><h1>Este permiso ya no sirve</h1><p className="nota">Pide que te manden un link nuevo.</p></section>}
      </main>
    </div>
  )
}
