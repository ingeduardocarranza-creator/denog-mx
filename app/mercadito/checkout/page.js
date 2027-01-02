import { redirect } from 'next/navigation'

// El carrito ya no es una pantalla aparte: se abre sobre el Mercadito.
export default function Page() {
  redirect('/mercadito?carrito')
}
