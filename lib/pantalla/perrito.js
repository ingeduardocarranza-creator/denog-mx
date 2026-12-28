// El perrito de la pantalla de la tienda, en versión nítida.
//
// Los clips originales (public/assets/mascota/*.webm y los .webp de la portada)
// se veían borrosos en la TV: el .webp de la portada mide 300 px y la pantalla
// lo estira a más del doble. Estos salen de los mismos clips, redibujados al
// doble con los colores planos del dibujo (bordes limpios) y luego bajados:
//   .webm → 936 px, para Chrome (la computadora de la tienda)
//   .webp → 624 px, para Roku/Safari (modo ligero)
//
// Estilos:
//   '3d'     → contorno blanco, canto azul marino y volumen (se nota en la TV)
//   'nitido' → el dibujo tal cual, solo más nítido
//   'original' → los archivos de antes
// Para probar uno sin cambiar el código: denog.mx/pantalla?perrito=nitido
// Comparación lado a lado: denog.mx/pantalla/perrito
export const ESTILO_PERRITO = '3d';
export const ESTILOS_PERRITO = ['3d', 'nitido', 'original'];
const NUEVOS = ['saludar', 'senalar'];

export function estiloPerrito() {
  try {
    const q = new URLSearchParams(window.location.search).get('perrito');
    if (ESTILOS_PERRITO.includes(q)) return q;
  } catch {}
  return ESTILO_PERRITO;
}

// { webm, webp } del clip `id` en el estilo pedido, o null si no hay versión nueva.
export function clipPerrito(id, estilo = estiloPerrito()) {
  if (estilo === 'original' || !NUEVOS.includes(id)) return null;
  const base = `/assets/pantalla/perrito/${id}-${estilo}`;
  return { webm: `${base}.webm`, webp: `${base}.webp` };
}
