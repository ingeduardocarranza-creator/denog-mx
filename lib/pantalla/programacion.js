// Cuándo sale cada anuncio en la pantalla de la tienda. Lo usan la pantalla
// (/pantalla) y el panel (/admin/pantalla), para que digan siempre lo mismo.
//
// Todo se calcula con la hora de Hermosillo, sin importar cómo esté
// configurado el reloj o la zona de la computadora conectada a la TV.

const ZONA = 'America/Hermosillo';
const DIAS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// { fecha: '2026-12-23', hora: '10:05', dia: 3 } en Hermosillo.
export function momentoTienda(d = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONA, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(d).map((p) => [p.type, p.value])
  );
  return {
    fecha: `${partes.year}-${partes.month}-${partes.day}`,
    hora: `${partes.hour}:${partes.minute}`,
    dia: DIAS_EN.indexOf(partes.weekday),
  };
}

const hhmm = (h) => (h ? String(h).slice(0, 5) : null);

// 'pausado' | 'terminado' | 'programado' (aún no llega su fecha) |
// 'en_espera' (hoy no toca o está fuera de su horario) | 'al_aire'
export function estadoAnuncio(a, momento = momentoTienda()) {
  if (a.fecha_fin && momento.fecha > a.fecha_fin) return 'terminado';
  if (!a.activo) return 'pausado';
  if (a.fecha_inicio && momento.fecha < a.fecha_inicio) return 'programado';
  if (!(a.dias || []).includes(momento.dia)) return 'en_espera';
  const ini = hhmm(a.hora_inicio);
  const fin = hhmm(a.hora_fin);
  if (ini && momento.hora < ini) return 'en_espera';
  if (fin && momento.hora >= fin) return 'en_espera';
  return 'al_aire';
}

// Los predeterminados comparten turno: sale uno de ellos cada tantos productos.
export const PREDETERMINADOS_CADA = 5;

// De los anuncios que están al aire, cuál toca después de `cuenta` productos.
// `ultimas` guarda en qué cuenta salió cada uno, y con la llave 'base', en cuál
// salió el último predeterminado. Si a varios ya les toca, gana el más atrasado
// (en empate, los que agregó la tienda) y los demás salen después.
// Con sinEspera no se cuentan productos: es para cuando no hay ninguno.
export function anuncioQueToca(anuncios, cuenta, ultimas, momento = momentoTienda(), sinEspera = false) {
  const alAire = anuncios.filter((a) => estadoAnuncio(a, momento) === 'al_aire');
  if (sinEspera) return alAire.sort((a, b) => (ultimas.get(a.id) ?? 0) - (ultimas.get(b.id) ?? 0) || a.id - b.id)[0] || null;

  let mejor = null;
  let mayor = -1;
  for (const a of alAire) {
    if (a.predeterminado) continue;
    const atraso = cuenta - (ultimas.get(a.id) ?? 0) - a.cada_productos;
    if (atraso >= 0 && atraso > mayor) { mejor = a; mayor = atraso; }
  }
  const base = alAire.filter((a) => a.predeterminado).sort((a, b) => a.id - b.id);
  if (base.length && cuenta - (ultimas.get('base') ?? 0) - PREDETERMINADOS_CADA > mayor) {
    const ultimo = ultimas.get('baseId') ?? 0;
    return base.find((a) => a.id > ultimo) || base[0];
  }
  return mejor;
}

// Anota que el anuncio ya salió, para que le toque al siguiente.
export function anotarSalida(a, cuenta, ultimas) {
  ultimas.set(a.id, cuenta);
  if (a.predeterminado) { ultimas.set('base', cuenta); ultimas.set('baseId', a.id); }
}

export function horaBonita(h) {
  const [hh, mm] = hhmm(h).split(':').map(Number);
  return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
}

export function fechaBonita(f) {
  const [, m, d] = f.split('-').map(Number);
  return `${d} ${MESES[m - 1]}`;
}

// "lun a sáb, 10:00 am a 2:00 pm · del 23 dic al 27 dic"
export function resumenHorario(a) {
  const orden = [1, 2, 3, 4, 5, 6, 0].filter((d) => (a.dias || []).includes(d));
  let dias;
  if (orden.length === 7) dias = 'Todos los días';
  else if (orden.length >= 3 && orden.every((d, i) => i === 0 || (d || 7) === (orden[i - 1] || 7) + 1)) {
    dias = `${DIAS_CORTOS[orden[0]]} a ${DIAS_CORTOS[orden[orden.length - 1]]}`;
  } else dias = orden.map((d) => DIAS_CORTOS[d]).join(', ');

  const ini = a.hora_inicio, fin = a.hora_fin;
  let horas = 'todo el día';
  if (ini && fin) horas = `${horaBonita(ini)} a ${horaBonita(fin)}`;
  else if (ini) horas = `desde las ${horaBonita(ini)}`;
  else if (fin) horas = `hasta las ${horaBonita(fin)}`;

  let fechas = 'sin fecha final';
  if (a.fecha_inicio && a.fecha_fin) {
    fechas = a.fecha_inicio === a.fecha_fin ? `solo el ${fechaBonita(a.fecha_inicio)}` : `del ${fechaBonita(a.fecha_inicio)} al ${fechaBonita(a.fecha_fin)}`;
  } else if (a.fecha_inicio) fechas = `desde el ${fechaBonita(a.fecha_inicio)}`;
  else if (a.fecha_fin) fechas = `hasta el ${fechaBonita(a.fecha_fin)}`;

  return `${dias}, ${horas} · ${fechas}`;
}
