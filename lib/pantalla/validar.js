// Revisa y limpia lo que llega del panel antes de guardarlo.
import { ANIMACIONES } from './animaciones';
import { COLORES_ANUNCIO } from './colores';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d(:\d{2})?$/;
const texto = (v, max) => String(v ?? '').trim().slice(0, max) || null;
const entero = (v, min, max, base) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n ? Math.min(max, Math.max(min, n)) : base;
};

// Devuelve { datos } o { error: 'mensaje para la persona' }.
export function validarAnuncio(b) {
  if (!['texto', 'foto', 'video'].includes(b?.tipo)) return { error: 'Elige si es texto, foto o video' };
  const mensaje = texto(b.mensaje, 60);
  const mediaUrl = texto(b.media_url, 500);
  if (b.tipo === 'texto' && !mensaje) return { error: 'Escribe el mensaje del anuncio' };
  if (b.tipo !== 'texto') {
    // Solo archivos subidos desde el panel: así la pantalla no depende de otros sitios.
    const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/`;
    if (!mediaUrl) return { error: b.tipo === 'foto' ? 'Sube la foto del anuncio' : 'Sube el video del anuncio' };
    if (!mediaUrl.startsWith(base)) return { error: 'Sube el archivo desde el panel' };
  }

  const dias = [...new Set((Array.isArray(b.dias) ? b.dias : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  if (dias.length === 0) return { error: 'Elige al menos un día' };

  const horaInicio = b.hora_inicio || null, horaFin = b.hora_fin || null;
  if ([horaInicio, horaFin].some((h) => h && !HORA.test(h))) return { error: 'Revisa el horario' };
  if (horaInicio && horaFin && horaFin.slice(0, 5) <= horaInicio.slice(0, 5)) return { error: 'La hora final debe ser después de la hora de inicio' };

  const fechaInicio = b.fecha_inicio || null, fechaFin = b.fecha_fin || null;
  if ([fechaInicio, fechaFin].some((f) => f && !FECHA.test(f))) return { error: 'Revisa las fechas' };
  if (fechaInicio && fechaFin && fechaFin < fechaInicio) return { error: 'La fecha final debe ser después de la fecha de inicio' };

  const esTexto = b.tipo === 'texto';
  return {
    datos: {
      tipo: b.tipo,
      // Un anuncio de texto se llama como su mensaje; los predeterminados tienen nombre propio.
      nombre: (esTexto && !b.predeterminado ? mensaje : texto(b.nombre, 80)) || mensaje || (b.tipo === 'foto' ? 'Foto' : 'Video'),
      arriba: esTexto ? texto(b.arriba, 60) : null,
      mensaje: esTexto ? mensaje : null,
      abajo: esTexto ? texto(b.abajo, 90) : null,
      color: COLORES_ANUNCIO[b.color] ? b.color : 'terracota',
      animacion: esTexto && ANIMACIONES[b.animacion] ? b.animacion : 'quieto',
      media_url: esTexto ? null : mediaUrl,
      dias, hora_inicio: horaInicio, hora_fin: horaFin, fecha_inicio: fechaInicio, fecha_fin: fechaFin,
      duracion_seg: entero(b.duracion_seg, 5, 60, 10),
      cada_productos: entero(b.cada_productos, 1, 50, 5),
      activo: b.activo !== false,
    },
  };
}
