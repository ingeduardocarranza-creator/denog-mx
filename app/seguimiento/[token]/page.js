import Seguimiento from './Seguimiento'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Tu repartidor | Denog',
  robots: { index: false, follow: false },
}

// Página pública a la que llega el cliente desde el WhatsApp "tu repartidor
// ya casi llega". El token es un uuid que no se puede adivinar.
export default async function Pagina({ params }) {
  const { token } = await params
  return <Seguimiento token={token} />
}
