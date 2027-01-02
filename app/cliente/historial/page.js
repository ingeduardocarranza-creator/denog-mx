import { redirect } from 'next/navigation'

// El historial ahora es "Ya recibiste", dentro de Mi cuenta.
export default function Page() {
  redirect('/cliente/detalle#historial')
}
