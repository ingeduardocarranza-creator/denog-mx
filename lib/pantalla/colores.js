// Fondos de los anuncios de texto, con los colores de marca de Denog (los
// mismos de lib/ticket/paletas.js). Los pasteles llevan letra oscura (la tinta
// del ticket) y los oscuros letra blanca.
// OJO: las claves se quedan como estaban porque ya hay anuncios guardados con
// ellas ("terracota" ahora pinta rosa y "cafe" blanco con beige).
const TINTA = '#16283b';
export const COLORES_ANUNCIO = {
  terracota: { nombre: 'Rosa', de: '#fcc3c3', a: '#ef8faf', texto: TINTA },
  cafe: { nombre: 'Blanco y beige', de: '#ffffff', a: '#f9eae5', texto: TINTA },
  cielo: { nombre: 'Azul cielo', de: '#bdecff', a: '#8aacdd', texto: TINTA },
  marino: { nombre: 'Azul marino', de: '#466d9b', a: '#26405f', texto: '#ffffff' },
  vino: { nombre: 'Vino', de: '#ad4d72', a: '#6f2a46', texto: '#ffffff' },
};
