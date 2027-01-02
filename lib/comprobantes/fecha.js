// Cuándo se hizo una transferencia, según su comprobante. Con esa fecha y hora
// se busca en la app del banco. Cada banco la escribe distinto ("01 dic 2026,
// 13:31 h", "01/12/2026 - 12:10:10", "2026-12-23") y la IA la ha guardado con
// varios nombres. Si no se lee, se usa cuándo llegó por WhatsApp (leida: false).
const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, jan: 1, apr: 4, aug: 8, dec: 12 }
const dos = n => String(n).padStart(2, '0')
const numero = ymd => Date.parse(`${ymd}T12:00:00Z`) / 864e5

function dia(texto, llego) {
  const s = texto.toLowerCase()
  let a, m, d, x
  const armar = (a, m, d) => {
    a = Number(a); if (a < 100) a += 2000
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null
    const f = `${a}-${dos(m)}-${dos(d)}`
    if (new Date(`${f}T12:00:00Z`).getUTCDate() !== Number(d)) return null
    // Ni muy del futuro ni de hace medio año: eso es mala lectura. Unos días
    // adelante sí pasa: BBVA pone el siguiente día hábil en noches y fines de semana.
    const n = numero(llego) - numero(f)
    return n >= -5 && n <= 180 ? f : null
  }
  if ((x = s.match(/(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})/))) { [, a, m, d] = x; return armar(a, +m, +d) }
  if ((x = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d|\d\d)(?!\d)/))) { [, d, m, a] = x; return armar(a, +m, +d) || armar(a, +d, +m) }
  const sep = '[\\s\\-/.,]*(?:de[l]?\\s+)?'
  if ((x = s.match(new RegExp(`(\\d{1,2})${sep}([a-zé]{3,})${sep}(20\\d\\d|\\d\\d(?![:\\d]))?`)))) {
    [, d, m, a] = x; m = MESES[m.slice(0, 3)]
    if (m) { const anio = llego.slice(0, 4); return a ? armar(a, m, +d) : armar(anio, m, +d) || armar(anio - 1, m, +d) }
  }
  if ((x = s.match(/([a-z]{3,})\.?\s+(\d{1,2}),?\s+(20\d\d)/)) && MESES[x[1].slice(0, 3)]) return armar(x[3], MESES[x[1].slice(0, 3)], +x[2])
  return null
}

function hora(texto) {
  const x = texto.toLowerCase().match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?::\d{2})?(?:[.,]\d+)?\s*(a|p)?\.?\s*m?\b/)
  if (!x) return null
  let h = Number(x[1])
  if (x[3] === 'p' && h < 12) h += 12
  if (x[3] === 'a' && h === 12) h = 0
  return h < 24 && Number(x[2]) < 60 ? `${dos(h)}:${x[2]}` : null
}

// `llego` es la hora de la tienda ("2026-12-18T10:20:00-07:00").
export function leerFecha(detalle, llego) {
  const d = detalle && typeof detalle === 'object' ? detalle : {}
  const l = d.destino_leido && typeof d.destino_leido === 'object' ? d.destino_leido : {}
  const textos = [[l.fecha, l.hora], [d.fecha_hora], [d.fecha, d.hora], [d.fecha_operacion, d.hora_operacion || d.hora], [d.fecha_transferencia, d.hora], [d.timestamp]]
  const de = String(llego).slice(0, 10)
  for (const [f, h] of textos) {
    const fecha = f && dia(String(f), de)
    if (!fecha) continue
    const cuando = (h && hora(String(h))) || hora(String(f))
    // No pudo hacerse después de llegar: se usa el día en que llegó, y `dice`
    // guarda el que trae el comprobante. Cerca de medianoche es solo la hora de CDMX.
    const reloj = String(llego).slice(11, 13) >= '22' && cuando && cuando < '03:00' && numero(fecha) - numero(de) === 1
    return fecha > de && !reloj ? { fecha: de, hora: cuando, leida: true, dice: fecha } : { fecha, hora: cuando, leida: true }
  }
  return { fecha: de, hora: String(llego).slice(11, 16), leida: false }
}
