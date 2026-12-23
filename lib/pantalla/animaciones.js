// Lo que hace Chapo en los anuncios de texto. Son las mismas animaciones que
// ya usa el sitio, en dos versiones:
//   webp → ligera, se ve en cualquier navegador
//   webm → más nítida, solo en Chrome (Safari no la muestra transparente)
// ancho va como porcentaje del ancho de la pantalla; aspecto = ancho ÷ alto.
export const ANIMACIONES = {
  saludar: { nombre: 'Saluda', webp: '/assets/portada/saludar.webp', webm: '/assets/mascota/saludar.webm', ancho: 62, aspecto: 1 },
  senalar: { nombre: 'Señala', webp: '/assets/portada/senalar.webp', webm: '/assets/mascota/senalar.webm', ancho: 68, aspecto: 688 / 616 },
  jalar: { nombre: 'Jala', webp: '/assets/portada/jalar.webp', ancho: 78, aspecto: 460 / 358 },
  estampar: { nombre: 'Se estampa', webp: '/assets/portada/estampar.webp', ancho: 92, aspecto: 600 / 398 },
  // Camina de derecha a izquierda, que es hacia donde mira.
  caminar: { nombre: 'Camina', webp: '/assets/portada/caminar.webp', ancho: 50, aspecto: 301 / 347, cruza: true },
  quieto: { nombre: 'Quieto', webp: '/assets/chapo/chapo-neutral.webp', ancho: 58, aspecto: 1, fija: true },
};
