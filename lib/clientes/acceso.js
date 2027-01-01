// Usuario, contraseña y mensajes para el cliente. Nada se manda solo: los
// mensajes abren su chat de WhatsApp ya escritos.
import { paraWaMe } from '@/lib/whatsapp/telefono'

export const sinAcentos = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// "Sofía Pérez León" → sofia.leon; si ya existe, sofia.leon2
export function usuarioPara(nombre, usados) {
  const p = sinAcentos(nombre).replace(/[^a-z0-9\s]/g, '').trim().split(/\s+/).filter(Boolean)
  const base = p.length > 1 ? `${p[0]}.${p[p.length - 1]}` : p[0] || 'cliente'
  let u = base
  for (let n = 2; usados.has(u); n++) u = `${base}${n}`
  return u
}

export function claveNueva() {
  const n = new Uint32Array(1)
  crypto.getRandomValues(n)
  return `chapo${100000 + (n[0] % 900000)}`
}

const primero = n => { const t = String(n || '').trim().split(/\s+/)[0] || ''; return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() }
const entrar = (usuario, clave) => `Entra en denog.mx\nUsuario: ${usuario}\nContraseña: ${clave}`
export const MENSAJE = {
  bienvenida: (c, clave) => `¡Hola, ${primero(c.nombre)}! Ya eres parte de Denog. Aquí puedes ver tus pedidos y tus entregas.\n\n${entrar(c.usuario, clave)}\n\nTu código para recoger es ${c.codigo_recoleccion}.`,
  clave: (c, clave) => `¡Hola, ${primero(c.nombre)}! Esta es tu nueva contraseña.\n\n${entrar(c.usuario, clave)}`,
  codigo: c => `¡Hola, ${primero(c.nombre)}! Tu código para recoger en Denog es ${c.codigo_recoleccion}. Enséñalo cuando pases por tu pedido.`,
  seguido: c => `¡Hola, ${primero(c.nombre)}! Gracias por comprar con nosotros en cada entrega. ¿Qué te gustaría que te busquemos para la siguiente?`,
  nuevos: c => `¡Hola, ${primero(c.nombre)}! Gracias por tu compra, qué gusto tenerte con nosotros. En denog.mx puedes ver tus pedidos cuando quieras.`,
  alejados: c => `¡Hola, ${primero(c.nombre)}! Ya estamos armando la siguiente lista de compras y nos acordamos de ti. ¿Te buscamos algo?`,
}
export const chat = (telefono, texto) => `https://wa.me/${paraWaMe(telefono)}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
