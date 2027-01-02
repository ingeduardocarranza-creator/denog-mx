// En qué va cada cliente de Cobranza y si se le puede mandar recordatorio.
// Cuentas puras: las usan la pantalla, el envío a mano y los avisos
// automáticos, para que los tres apliquen las mismas reglas.

// Las entregas de antes del 5 dic 2026 tienen pedidos por limpiar: no se cobran
// hasta confirmar que sí se deben.
export const PRIMERA_ENTREGA = '2026-12-05'
// Antes de esta entrega los pagos no quedaban ligados a su entrega: ni "pagó de
// más" ni "se lo llevó sin pagar" serían ciertos.
export const PAGOS_LIGADOS = '2026-09-05'
// Pausa "hasta que tú la quites".
export const SIN_FECHA = '2099-12-31'

const dia = f => String(f || '').slice(0, 10)
export const esVieja = fechaEntrega => dia(fechaEntrega) < PRIMERA_ENTREGA
// Lo que se confirma se guarda por entrega: si después aparece otra cosa por
// revisar, vuelve a salir.
export const clave = (tipo, entregaId) => `${tipo}:${entregaId}`
export const CLAVE = /^(vieja|favor|llevado):[0-9a-f-]{36}$/i

export const porRevisar = c => (c.viejas.length > 0 && !c.grupos.length) || c.deMas.length > 0 || (c.llevado.length > 0 && !c.grupos.length)
export const promesaViva = c => !!c.promesa && !c.promesa.incumplida

// resp: contestó · ven: todo venció · pla: a tiempo · prom · pausa · rev
export function situacion(c) {
  if (c.pausa) return 'pausa'      // pausar también aparta lo que falta revisar
  if (porRevisar(c)) return 'rev'
  if (promesaViva(c)) return 'prom'
  if (c.respondioEn) return 'resp'
  return c.aviso === 'vencido' ? 'ven' : 'pla'
}
export const PESTANA = { resp: 'cob', ven: 'cob', pla: 'cob', prom: 'esp', pausa: 'esp', rev: 'rev' }

// Motivo para no mandarle a este cliente, o null si se puede. Con `lote` (el
// botón de recordar a todos) tampoco se le manda a quien prometió pasar ni a
// quien ya contestó; a ésos solo uno por uno.
export function motivoNoEnviar(c, { lote = false } = {}) {
  if (c.pausa) return 'Está en pausa'
  if (porRevisar(c)) return 'Falta revisar si lo debe'
  if (c.recordatorios.enviadoHoy) return 'Ya se le recordó hoy'
  if (c.telefono.length !== 10) return 'Sin teléfono'
  if (!c.fechaAviso) return 'Su entrega no tiene fecha límite'
  if (lote && promesaViva(c)) return 'Prometió pasar'
  if (lote && c.respondioEn) return 'Ya contestó'
  return null
}

export const suma = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0)
// Lo que se enseña a la derecha del nombre.
export const cantidad = c => c.grupos.length ? c.saldo : suma(c.viejas, g => g.saldo) + suma(c.llevado, g => g.monto)
