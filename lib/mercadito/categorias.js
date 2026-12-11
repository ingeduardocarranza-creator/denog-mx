// Categorías del catálogo (productos_tienda, compartido con Operaciones):
// emoji para el riel lateral del cliente en Mercadito. Categorías nuevas
// capturadas por el admin (fuera de esta lista) usan el emoji de respaldo.
export const CATEGORIAS_DEFAULT = [
  { nombre: 'Ropa', emoji: '👕' },
  { nombre: 'Calzado', emoji: '👟' },
  { nombre: 'Cuidado Personal', emoji: '🧴' },
  { nombre: 'Velas y Aromas', emoji: '🕯️' },
  { nombre: 'Limpieza', emoji: '🧼' },
  { nombre: 'Artículos de Hogar', emoji: '🏠' },
  { nombre: 'Snacks y Dulces', emoji: '🍫' },
  { nombre: 'Bebidas y Café', emoji: '☕' },
  { nombre: 'Comida / Snacks', emoji: '🍫' },
  { nombre: 'Tazas y Termos', emoji: '🥤' },
  { nombre: 'Suplementos', emoji: '💊' },
  { nombre: 'Accesorios', emoji: '👜' },
  { nombre: 'Juguetes', emoji: '🧸' },
  { nombre: 'Electrónica', emoji: '🔌' },
  { nombre: 'Papelería', emoji: '✏️' },
  { nombre: 'Artículos Deportivos', emoji: '⚽' },
  { nombre: 'Automotriz', emoji: '🚗' },
];

const quitarAcentos = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const EMOJI_FALLBACK = '🛍️';

export function emojiPara(nombreCategoria) {
  const match = CATEGORIAS_DEFAULT.find(
    (c) => quitarAcentos(c.nombre) === quitarAcentos(nombreCategoria)
  );
  return match ? match.emoji : EMOJI_FALLBACK;
}
