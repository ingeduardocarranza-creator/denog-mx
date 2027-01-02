// Quién recibió una transferencia y en qué banco, leído de lo que la IA sacó
// del comprobante (pendientes.detalle). Lo usan las etiquetas de color de
// Anticipos, para que Lalo revise sin abrir la foto (29 dic 2026).
//
// Regla: no se inventa nada. Solo se mira lo que el comprobante dice del
// lado de QUIEN RECIBE (beneficiario, destinatario, banco destino...). El
// campo "banco" casi siempre es el banco de ORIGEN (el del cliente), por eso
// no se usa. Si no se alcanza a leer, no hay etiqueta y queda la foto.

// Campos del lado de quien recibe. La IA no siempre usó los mismos nombres,
// así que se revisan todos los que han salido en los comprobantes guardados.
const CAMPOS_DESTINO = [
  'beneficiario', 'destinatario', 'receptor', 'titular', 'nombre_beneficiario',
  'banco_destino', 'banco_receptor', 'entidad_destino', 'cuenta_destino', 'clabe_destino',
]

export const PERSONAS = {
  andrea: { clave: 'andrea', corto: 'Andrea Pérez', nombre: 'Andrea Verónica Pérez Valenzuela', color: '#b02f68' },
  eduardo: { clave: 'eduardo', corto: 'Eduardo Carranza', nombre: 'Eduardo Antonio Carranza Cruz', color: '#8a5a12' },
}

// Orden importa: lo más específico primero.
export const BANCOS = [
  { clave: 'bbva', nombre: 'BBVA', re: /\bbbva\b|bancomer/, color: '#1464A5' },
  { clave: 'hsbc', nombre: 'HSBC', re: /\bhsbc\b/, color: '#DB0011' },
  { clave: 'nu', nombre: 'Nu', re: /\bnu ?bank\b|\bnu m[eé]xico\b|^nu$|\bnu\b(?= |$)/, color: '#820AD1' },
  { clave: 'finco', nombre: 'Finco Pay', re: /finco/, color: '#0b7468' },
  { clave: 'arcus', nombre: 'Arcus', re: /\barcus\b/, color: '#b8470a' },
  { clave: 'mp', nombre: 'Mercado Pago', re: /mercado ?pago/, color: '#00699a' },
  { clave: 'banamex', nombre: 'Banamex', re: /banamex|citibanamex/, color: '#00468B' },
  { clave: 'santander', nombre: 'Santander', re: /santander/, color: '#EC0000' },
  { clave: 'banorte', nombre: 'Banorte', re: /banorte/, color: '#C8102E' },
  { clave: 'bancoppel', nombre: 'BanCoppel', re: /bancoppel|coppel/, color: '#7d6000' },
  { clave: 'azteca', nombre: 'Azteca', re: /azteca/, color: '#23702c' },
  { clave: 'spin', nombre: 'Spin', re: /\bspin\b/, color: '#C2410C' },
  { clave: 'stp', nombre: 'STP', re: /\bstp\b/, color: '#475569' },
  { clave: 'inbursa', nombre: 'Inbursa', re: /inbursa/, color: '#1E3A8A' },
  { clave: 'banregio', nombre: 'Banregio', re: /banregio/, color: '#b8460a' },
  { clave: 'scotiabank', nombre: 'Scotiabank', re: /scotia/, color: '#B91C1C' },
  { clave: 'hey', nombre: 'Hey Banco', re: /\bhey\b/, color: '#111827' },
]

// Las cuentas donde reciben, por sus últimos cuatro números. Muchos
// comprobantes no dicen el nombre de quien recibe, pero sí la cuenta (2 ene 2027).
const CUENTAS = {
  2812: ['andrea', 'bbva'], 9281: ['andrea', 'bbva'], 1041: ['andrea', 'nu'],
  4795: ['eduardo', 'bbva'], 3427: ['eduardo', 'bbva'], 4441: ['eduardo', 'mp'], 6048: ['eduardo', 'finco'],
  '0636': ['eduardo', 'arcus'], 3104: ['eduardo', 'hsbc'], 4095: ['eduardo', 'nu'],
}
const objeto = x => (x && typeof x === 'object' ? x : {})
function porCuenta(detalle) {
  const l = objeto(detalle.destino_leido), d = objeto(detalle.destino)
  for (const v of [l.cuenta, detalle.cuenta_destino, detalle.clabe_destino, d.cuenta]) {
    const c = CUENTAS[String(v ?? '').replace(/\D/g, '').slice(-4)]
    if (c) return c
  }
  return null
}

// "andrea|bbva": así viaja una cuenta elegida a mano.
export const OPCIONES_CUENTA = [...new Set(Object.values(CUENTAS).map(c => c.join('|')))].sort()
export const deClave = k => { const [p, b] = String(k || '').split('|'); return { persona: PERSONAS[p] || null, banco: BANCOS.find(x => x.clave === b) || null } }

// A nombre de quién llegó, cuando no es de Andrea ni de Eduardo. null si no se
// lee o si lo que se lee no es un nombre ("Denog", "Cuenta Nu").
export function destinoAjeno(detalle) {
  const d = objeto(detalle), l = objeto(d.destino_leido)
  if (l.a_mano || leerDestino(d).persona) return null
  const nombre = String(d.beneficiario || l.beneficiario || d.destinatario || '').trim()
  if (!/^[\p{L}.'\s]{6,60}$/u.test(nombre) || !/\s/.test(nombre)) return null
  return /denog|cuenta|banco|compras|usa\b|informad|disponible|visible|tarjeta|clabe|transfer/i.test(nombre) ? null : nombre
}

function textoDestino(detalle) {
  if (!detalle || typeof detalle !== 'object') return ''
  const partes = []
  for (const k of CAMPOS_DESTINO) if (detalle[k]) partes.push(String(detalle[k]))
  // 'destino' a veces viene como texto ("MERCADO PAGO W *4441").
  // 'destino_leido' es lo que agrega la re-lectura de comprobantes viejos.
  for (const d of [detalle.destino, detalle.destino_leido]) {
    if (typeof d === 'string') partes.push(d)
    else if (d && typeof d === 'object') {
      for (const k of ['beneficiario', 'banco', 'cuenta']) if (d[k]) partes.push(String(d[k]))
    }
  }
  return partes.join(' | ')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

export function leerDestino(detalle) {
  const d = objeto(detalle), l = objeto(d.destino_leido)
  if (l.a_mano) return deClave(l.a_mano)
  const c = porCuenta(d)
  if (c) return deClave(c.join('|'))
  const s = textoDestino(detalle)
  if (!s) return { persona: null, banco: null }

  let persona = null
  // "Abdrea", "Andra", "Andre P" son lecturas chuecas del mismo nombre.
  if (/\b(andrea|abdrea|andra|andre)\b/.test(s)) persona = PERSONAS.andrea
  else if (/\beduardo\b|\bcarranza\b/.test(s)) persona = PERSONAS.eduardo

  const banco = BANCOS.find(b => b.re.test(s)) || null
  return { persona, banco }
}

// true si al comprobante le falta alguno de los dos datos.
export function destinoIncompleto(detalle) {
  const { persona, banco } = leerDestino(detalle)
  return !persona || !banco
}
