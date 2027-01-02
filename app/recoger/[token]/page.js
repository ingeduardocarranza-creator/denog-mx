import Pase from './Pase'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Recoger un pedido | Denog', robots: { index: false, follow: false }, referrer: 'no-referrer' }

// Página pública: la abre quien va a recoger el pedido de otra persona. No pide
// contraseña ni enseña precios, piezas o la cuenta.
export default async function Pagina({ params }) {
  const { token } = await params
  return <Pase token={token} />
}
