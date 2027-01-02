// A dónde va el dinero de una transferencia. Lo usan la pantalla de Anticipos
// (para proponer) y sus rutas (para revisar). Una "cuenta" es lo que debe un
// cliente en una entrega o en un apartado: { id, tipo, fecha, total, pagado, saldo }.
export const r2 = n => Math.round((Number(n) || 0) * 100) / 100
export const suma = (l, f) => r2((l || []).reduce((s, x) => s + (Number(f(x)) || 0), 0))
export const debe = c => c.saldo > 0.5
export const aFavor = c => c.tipo === 'entrega' && c.saldo < -0.5

// Primero la entrega más nueva, que es a donde se aplica 9 de cada 10 veces;
// las entregas viejas y los apartados van después.
export const deudas = cuentas => (cuentas || []).filter(debe).sort((a, b) =>
  a.tipo === b.tipo ? (a.tipo === 'entrega' ? b.fecha.localeCompare(a.fecha) : a.fecha.localeCompare(b.fecha)) : a.tipo === 'entrega' ? -1 : 1)

const exacta = (monto, l) => l.find(c => Math.abs(c.saldo - monto) < 0.01)

// { [cuenta.id]: monto }. Si coincide exacto con una cuenta, todo va ahí.
export function proponer(monto, cuentas) {
  const l = deudas(cuentas), x = exacta(monto, l), partes = {}
  let queda = r2(monto)
  for (const c of x ? [x] : l) {
    const u = r2(Math.min(queda, c.saldo))
    if (u > 0) partes[c.id] = u
    queda = r2(queda - u)
  }
  return partes
}

// Por qué no se puede aplicar de un toque. null: está lista.
export function duda(t, cuentas) {
  const l = deudas(cuentas)
  if (!t.cliente) return 'Falta saber de quién es'
  if (!(t.monto > 0)) return 'No se lee el monto'
  if (t.repetida) return 'Ya hay un pago igual'
  if (t.gemela) return 'Mandó la misma dos veces'
  if (t.ajena) return `Dice que la recibió ${t.ajena}`
  if (!l.length) return 'Ya no debe nada'
  const todo = suma(l, c => c.saldo)
  if (exacta(t.monto, l) || Math.abs(todo - t.monto) < 0.01 || l[0].saldo >= t.monto) return null
  return t.monto > todo ? 'Mandó más de lo que debe' : 'Alcanza para más de una cuenta'
}

// Dónde queda lo que sobra: su entrega más nueva.
export const paraFavor = cuentas => (cuentas || []).filter(c => c.tipo === 'entrega').sort((a, b) => b.fecha.localeCompare(a.fecha))[0] || null

// Cómo quedan las cuentas después de aplicar, para proponer la siguiente
// transferencia de la misma persona sin volver a preguntarle al servidor.
export const descontar = (cuentas, partes) => cuentas.map(c => partes[c.id] ? { ...c, pagado: r2(c.pagado + partes[c.id]), saldo: r2(c.saldo - partes[c.id]) } : c)
