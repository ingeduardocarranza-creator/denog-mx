import jwt from 'jsonwebtoken'

const SECRETO = process.env.JWT_SECRET
const COOKIE = 'sesion'
const DURACION_SEGUNDOS = 60 * 60 * 24 * 30 // 30 días
const ROLES_STAFF = ['admin', 'vendedor']

export function firmarSesion({ id, rol, nombre }) {
  return jwt.sign({ id, rol, nombre }, SECRETO, { expiresIn: DURACION_SEGUNDOS })
}

export function ponerCookieSesion(response, datos) {
  response.cookies.set(COOKIE, firmarSesion(datos), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: DURACION_SEGUNDOS,
  })
  return response
}

export function quitarCookieSesion(response) {
  response.cookies.set(COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return response
}

export function obtenerSesion(req) {
  // Cookie (web)
  const tokenCookie = req.cookies.get(COOKIE)?.value
  if (tokenCookie) {
    try { return jwt.verify(tokenCookie, SECRETO) } catch {}
  }
  // Bearer token (mobile)
  const auth = req.headers.get('authorization') || ''
  if (auth.startsWith('Bearer ')) {
    try { return jwt.verify(auth.slice(7), SECRETO) } catch {}
  }
  return null
}

// Admin o vendedor: cualquier miembro del equipo operando el POS/admin.
export function requerirStaff(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || !ROLES_STAFF.includes(sesion.rol)) return null
  return sesion
}

// Cualquier persona con sesión iniciada (cliente o staff): para las consultas del
// mapa que usa el agendado de domicilio del cliente (buscador de dirección y
// cálculo de distancia). No da acceso a datos de nadie.
export function requerirSesion(req) {
  return obtenerSesion(req) || null
}

// Solo admin: gestión de cuentas, colaboradores y datos de crédito de clientes.
export function requerirAdmin(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || sesion.rol !== 'admin') return null
  return sesion
}

// Personal de bodega (Nogales) o admin: registro de paquetes recibidos.
export function requerirBodega(req) {
  const sesion = obtenerSesion(req)
  if (!sesion || !['bodega', 'admin'].includes(sesion.rol)) return null
  return sesion
}

// El propio cliente viendo sus datos, o cualquier miembro del staff.
export function requerirDuenoOStaff(req, clienteId) {
  const sesion = obtenerSesion(req)
  if (!sesion) return null
  if (ROLES_STAFF.includes(sesion.rol)) return sesion
  if (clienteId && String(sesion.id) === String(clienteId)) return sesion
  return null
}

// El dueño (Lalo, usuario eduardo.carranza). Hay más de un admin, pero
// algunas acciones con dinero son solo suyas: por ejemplo, aplicar una
// transferencia desde el cobro de una entrega (Lalo: "nomás con mi usuario,
// me da miedo que otras personas apliquen cobros que no van"). Se puede
// cambiar con la variable DUENO_ID sin tocar código.
export const DUENO_ID = process.env.DUENO_ID || '8d9c2f78-50b5-468f-87d4-3a2280a5911e'

export function esDueno(sesion) {
  return !!sesion && sesion.rol === 'admin' && String(sesion.id) === String(DUENO_ID)
}

export function requerirDueno(req) {
  const sesion = obtenerSesion(req)
  return esDueno(sesion) ? sesion : null
}
