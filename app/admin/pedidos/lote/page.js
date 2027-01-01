'use client'
import { useRouter } from 'next/navigation'
import CapturaLote from '@/app/components/pedidos/CapturaLote'
import { Pantalla, useAvisos } from '@/app/components/pedidos/Piezas'

// La captura de varias fotos vive en Pedidos > Capturar. Esta ruta se conserva
// para no romper enlaces guardados.
export default function Lote() {
  const router = useRouter()
  const { avisar, mensajes } = useAvisos()
  return (
    <Pantalla titulo="Varias fotos" volver>
      <CapturaLote avisar={avisar} onTerminar={() => router.push('/admin/pedidos')} />
      {mensajes}
    </Pantalla>
  )
}
