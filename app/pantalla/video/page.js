'use client';

// /pantalla/video — la pantalla de la tienda partida: la publicidad arriba y
// el video o la playlist de YouTube de Admin → Pantalla abajo (con el botón
// "Activar sonido" si está la casilla de sonido). Sin enlace en el panel se ve
// igual que /pantalla, que siempre va a pantalla completa.
import PantallaTienda from '../page';

export default function PantallaConVideo() {
  return <PantallaTienda conVideo />;
}
