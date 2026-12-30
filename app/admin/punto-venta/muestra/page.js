import { notFound } from 'next/navigation';
import Muestra from './Muestra';

// Solo para ver la animación en localhost sin registrar un cobro.
export default function Pagina() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Muestra />;
}
