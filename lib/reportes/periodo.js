// Fechas de Reportes, siempre como texto AAAA-MM-DD.
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

const utc = f => new Date(`${f}T12:00:00Z`)
const iso = d => d.toISOString().slice(0, 10)
const menor = (a, b) => (a < b ? a : b)
export const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1)
export const correrDias = (f, n) => { const d = utc(f); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
export const finDeMes = m => { const [a, n] = m.split('-').map(Number); return iso(new Date(Date.UTC(a, n, 0))) }
const mesAntes = m => { const [a, n] = m.split('-').map(Number); return iso(new Date(Date.UTC(a, n - 2, 1))).slice(0, 7) }
export const diaSemana = f => DIAS[utc(f).getUTCDay()]
export const nombreMes = m => MESES[Number(m.slice(5, 7)) - 1]

export function rango(a, z) {
  const l = []
  for (let f = a; f <= z; f = correrDias(f, 1)) l.push(f)
  return l
}

export function nombreDia(f, hoy) {
  const antes = f === hoy ? 'Hoy' : f === correrDias(hoy, -1) ? 'Ayer' : mayuscula(diaSemana(f))
  return `${antes}, ${Number(f.slice(8))} de ${nombreMes(f)}${f.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${f.slice(0, 4)}`}`
}

// Qué fechas se piden, contra qué se comparan y qué días pinta "Día por día".
//   antes: un mes que apenas va se compara con los mismos días del mes pasado, y
//   el día de hoy con el mismo día de la semana pasada a esta hora. Si no,
//   siempre parecería que va mal.
export function periodo({ modo, fecha, a, z, hoy, hora = '23:59:59' }) {
  if (modo === 'dia') {
    const pasada = correrDias(fecha, -7)
    const ver = menor(correrDias(fecha, 3), hoy)
    return {
      desde: fecha, hasta: fecha, ver: [correrDias(ver, -13), ver],
      antes: { desde: pasada, hasta: fecha === hoy ? `${pasada}T${hora}` : pasada, nombre: `el ${diaSemana(fecha)} de la semana anterior${fecha === hoy ? ' a esta hora' : ''}` },
    }
  }
  if (modo === 'sem') {
    const desde = correrDias(fecha, -6)
    return { desde, hasta: fecha, ver: [desde, fecha], antes: { desde: correrDias(fecha, -13), hasta: correrDias(fecha, -7), nombre: 'los 7 días de antes' } }
  }
  if (modo === 'mes') {
    const mes = fecha.slice(0, 7), fin = finDeMes(mes), hasta = menor(fin, hoy), pasado = mesAntes(mes)
    const parejo = menor(`${pasado}-${hasta.slice(8)}`, finDeMes(pasado))
    return {
      desde: `${mes}-01`, hasta, ver: [`${mes}-01`, hasta],
      antes: hasta === fin ? { desde: `${pasado}-01`, hasta: finDeMes(pasado), nombre: nombreMes(pasado) }
        : { desde: `${pasado}-01`, hasta: parejo, nombre: `${nombreMes(pasado)} a estas fechas` },
    }
  }
  const [desde, hasta] = [a, z].sort()
  return { desde, hasta, ver: [desde, hasta], antes: null }
}

// Mover con las flechas. Un mes queda parado en su último día, o en hoy.
export function mover(modo, fecha, n, hoy) {
  if (modo === 'mes') {
    const [a, m] = fecha.split('-').map(Number)
    return menor(finDeMes(iso(new Date(Date.UTC(a, m - 1 + n, 1))).slice(0, 7)), hoy)
  }
  return menor(correrDias(fecha, n * (modo === 'sem' ? 7 : 1)), hoy)
}
