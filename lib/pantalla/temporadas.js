import { momentoTienda } from './programacion';

// Calendario de fechas festivas de la pantalla de la tienda. Cada año, al
// llegar la fecha, Chapo sale con su traje y entra el anuncio de la temporada;
// al terminar, todo regresa solo a lo normal.
//
// Una temporada solo sale al aire con aprobada: true, y eso se pone cuando
// Lalo ya vio el diseño final de Chapo.
//
//   desde / hasta → (año) => 'MM-DD', los dos días incluidos
//   clip          → { webm, webp, ancho, aspecto } de Chapo con su traje
//   trineo        → (opcional) algo que cruza la pantalla cada tanto
//   anuncio       → lo que dice el anuncio de la temporada

const dd = (n) => String(n).padStart(2, '0');

// Día del mes que cae el n-ésimo día de la semana (0 = domingo).
const enesimo = (anio, mes, diaSemana, n) => {
  const primero = new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay();
  return 1 + ((diaSemana - primero + 7) % 7) + (n - 1) * 7;
};
const mmdd = (anio, mes, dia) => {
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  return `${dd(f.getUTCMonth() + 1)}-${dd(f.getUTCDate())}`;
};

export const TEMPORADAS = [
  {
    id: 'reyes', nombre: 'Día de Reyes', traje: 'Corona y capa de rey mago',
    desde: () => '01-03', hasta: () => '01-06', aprobada: false, clip: null,
    anuncio: { arriba: '¿Ya tienes el regalo?', mensaje: 'Feliz Día de Reyes', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'amor', nombre: 'San Valentín', traje: 'Moño rojo y un corazón',
    desde: () => '02-01', hasta: () => '02-14', aprobada: false, clip: null,
    anuncio: { arriba: 'Regala algo bonito', mensaje: 'Amor y amistad', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'nino', nombre: 'Día del Niño', traje: 'Gorra de hélice y globo',
    desde: () => '04-20', hasta: () => '04-30', aprobada: false, clip: null,
    anuncio: { arriba: 'Consiente a los peques', mensaje: 'Feliz Día del Niño', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'madres', nombre: 'Día de las Madres', traje: 'Ramo de flores',
    desde: () => '05-01', hasta: () => '05-10', aprobada: false, clip: null,
    anuncio: { arriba: 'Para la reina de la casa', mensaje: 'Feliz Día, mamá', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    // Tercer domingo de junio y los nueve días anteriores.
    id: 'padre', nombre: 'Día del Padre', traje: 'Corbata y bigote',
    desde: (a) => mmdd(a, 6, enesimo(a, 6, 0, 3) - 9), hasta: (a) => mmdd(a, 6, enesimo(a, 6, 0, 3)), aprobada: false, clip: null,
    anuncio: { arriba: 'Sorprende a papá', mensaje: 'Feliz Día, papá', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'clases', nombre: 'Regreso a clases', traje: 'Mochila y lentes',
    desde: () => '08-10', hasta: () => '08-31', aprobada: false, clip: null,
    anuncio: { arriba: 'Todo listo para el', mensaje: 'Regreso a clases', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'patrias', nombre: 'Fiestas Patrias', traje: 'Sombrero de charro y sarape',
    desde: () => '09-05', hasta: () => '09-16', aprobada: false, clip: null,
    anuncio: { arriba: 'Celebra con Denog', mensaje: '¡Viva México!', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'muertos', nombre: 'Halloween y Día de Muertos', traje: 'Capa y cara de catrín',
    desde: () => '10-15', hasta: () => '11-02', aprobada: false, clip: null,
    anuncio: { arriba: 'Ofertas de miedo', mensaje: 'Dulce o truco', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    // Del viernes al lunes del tercer lunes de noviembre, y la semana previa.
    id: 'buenfin', nombre: 'El Buen Fin', traje: 'Megáfono y etiquetas de oferta',
    desde: (a) => mmdd(a, 11, enesimo(a, 11, 1, 3) - 7), hasta: (a) => mmdd(a, 11, enesimo(a, 11, 1, 3)), aprobada: false, clip: null,
    anuncio: { arriba: 'Aprovecha', mensaje: 'El Buen Fin', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'navidad', nombre: 'Navidad', traje: 'Gorro de Santa y bufanda roja',
    desde: () => '12-01', hasta: () => '12-25', aprobada: true,
    clip: { webm: '/assets/mascota/navidad.webm', webp: '/assets/portada/navidad.webp', ancho: 44, aspecto: 466 / 558 },
    trineo: { webm: '/assets/mascota/trineo.webm', webp: '/assets/portada/trineo.webp', aspecto: 1200 / 560 },
    anuncio: { arriba: 'De parte de Chapo y Denog', mensaje: 'Feliz Navidad', abajo: 'Happy Shopping', color: 'terracota' },
  },
  {
    id: 'anionuevo', nombre: 'Año Nuevo', traje: 'Gorrito de fiesta y serpentinas',
    desde: () => '12-26', hasta: () => '12-31', aprobada: false, clip: null,
    anuncio: { arriba: 'Gracias por este año', mensaje: 'Feliz Año Nuevo', abajo: 'Happy Shopping', color: 'terracota' },
  },
];

// La temporada que toca hoy en Hermosillo (aprobada o no), o null.
export function temporadaDeHoy(momento = momentoTienda()) {
  const anio = Number(momento.fecha.slice(0, 4));
  const hoy = momento.fecha.slice(5);
  return TEMPORADAS.find((t) => hoy >= t.desde(anio) && hoy <= t.hasta(anio)) || null;
}

// La que de verdad sale en la pantalla: aprobada y con su clip listo.
export function temporadaAlAire(momento = momentoTienda()) {
  const t = temporadaDeHoy(momento);
  return t && t.aprobada && t.clip ? t : null;
}

// El anuncio de la temporada, con la misma forma que los del panel.
export function anuncioDeTemporada(momento = momentoTienda()) {
  const t = temporadaAlAire(momento);
  if (!t) return [];
  return [{
    id: `temporada-${t.id}`, tipo: 'texto', ...t.anuncio, animacion: 'saludar', clip: t.clip,
    dias: [0, 1, 2, 3, 4, 5, 6], duracion_seg: 12, cada_productos: 4, activo: true, predeterminado: false,
  }];
}
