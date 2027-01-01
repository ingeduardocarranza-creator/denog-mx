import { redirect } from 'next/navigation'

// Score se volvió "Cómo compra", dentro de Clientes. Quien tenga guardada la
// dirección vieja llega ahí.
export default function Score() {
  redirect('/admin/clientes')
}
