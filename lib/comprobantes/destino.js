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
  andrea: { clave: 'andrea', corto: 'Andrea Pérez', nombre: 'Andrea Verónica Pérez Valenzuela', color: '#D6407F' },
  eduardo: { clave: 'eduardo', corto: 'Eduardo Carranza', nombre: 'Eduardo Antonio Carranza Cruz', color: '#B7791F' },
}

// Orden importa: lo más específico primero.
export const BANCOS = [
  { clave: 'bbva', nombre: 'BBVA', re: /\bbbva\b|bancomer/, color: '#1464A5' },
  { clave: 'hsbc', nombre: 'HSBC', re: /\bhsbc\b/, color: '#DB0011' },
  { clave: 'nu', nombre: 'Nu', re: /\bnu ?bank\b|\bnu m[eé]xico\b|^nu$|\bnu\b(?= |$)/, color: '#820AD1' },
  { clave: 'finco', nombre: 'Finco Pay', re: /finco/, color: '#0E9384' },
  { clave: 'arcus', nombre: 'Arcus', re: /\barcus\b/, color: '#E8590C' },
  { clave: 'mp', nombre: 'Mercado Pago', re: /mercado ?pago/, color: '#009EE3' },
  { clave: 'banamex', nombre: 'Banamex', re: /banamex|citibanamex/, color: '#00468B' },
  { clave: 'santander', nombre: 'Santander', re: /santander/, color: '#EC0000' },
  { clave: 'banorte', nombre: 'Banorte', re: /banorte/, color: '#C8102E' },
  { clave: 'bancoppel', nombre: 'BanCoppel', re: /bancoppel|coppel/, color: '#B58A00' },
  { clave: 'azteca', nombre: 'Azteca', re: /azteca/, color: '#2F8F3A' },
  { clave: 'spin', nombre: 'Spin', re: /\bspin\b/, color: '#C2410C' },
  { clave: 'stp', nombre: 'STP', re: /\bstp\b/, color: '#475569' },
  { clave: 'inbursa', nombre: 'Inbursa', re: /inbursa/, color: '#1E3A8A' },
  { clave: 'banregio', nombre: 'Banregio', re: /banregio/, color: '#EA580C' },
  { clave: 'scotiabank', nombre: 'Scotiabank', re: /scotia/, color: '#B91C1C' },
  { clave: 'hey', nombre: 'Hey Banco', re: /\bhey\b/, color: '#111827' },
]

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
