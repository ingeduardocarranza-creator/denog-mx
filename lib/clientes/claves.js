// Copia cifrada de la contraseña de cada cliente (tabla clientes_claves), para
// que el dueño la pueda ver. Solo del lado del servidor. Las de antes no
// existen en ningún lado: de esas solo queda el hash.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto'
import bcrypt from 'bcryptjs'
import { a10Digitos } from '@/lib/whatsapp/telefono'

const llave = () => Buffer.from(hkdfSync('sha256', process.env.JWT_SECRET, '', 'clientes-claves', 32))

export function cifrar(clave, id) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', llave(), iv)
  c.setAAD(Buffer.from(String(id)))   // la copia de uno no sirve puesta en otro
  const texto = Buffer.concat([c.update(clave, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), texto]).toString('base64')
}

export function descifrar(cifrada, id) {
  try {
    const b = Buffer.from(cifrada, 'base64'), d = createDecipheriv('aes-256-gcm', llave(), b.subarray(0, 12))
    d.setAAD(Buffer.from(String(id)))
    d.setAuthTag(b.subarray(12, 28))
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
  } catch { return null }   // otra llave, o el renglón está dañado
}

// Si falla, el cliente igual entra con su contraseña: solo no se podrá ver.
export async function guardarCopia(supabase, id, clave) {
  const { error } = await supabase.from('clientes_claves').upsert({ cliente_id: id, cifrada: cifrar(clave, id), guardada_en: new Date().toISOString() })
  if (error) console.error('[clientes/claves] no se guardó la copia:', error.message)
}

// La contraseña de hoy, o null. Siempre se compara contra el hash: nunca se
// enseña una que ya no sirve. Sin copia, se prueba si es su propio teléfono o
// su usuario, que es lo que ponían las altas rápidas.
export async function verClave(supabase, c) {
  if (!c.password_hash) return null
  const { data } = await supabase.from('clientes_claves').select('cifrada').eq('cliente_id', c.id).maybeSingle()
  const posibles = [data && descifrar(data.cifrada, c.id), c.telefono, a10Digitos(c.telefono), c.usuario]
  for (const p of new Set(posibles.filter(Boolean))) if (await bcrypt.compare(p, c.password_hash)) return p
  return null
}
