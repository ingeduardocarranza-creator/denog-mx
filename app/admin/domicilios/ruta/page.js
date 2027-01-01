import { redirect } from 'next/navigation'

// La ruta del día ya vive dentro de Domicilios (ventana "Orden de la ruta").
// Se deja la dirección por si alguien la tiene guardada.
export default function RutaDelDia() {
  redirect('/admin/domicilios?ruta=1')
}
