// Lectura de la caja para /admin/caja. Aquí NO se guarda nada ni se cambia cómo
// se cobra o se cuadra: solo se lee lo que ya registraron cortes_caja, pagos y
// retiros_caja.
//
// Hay una sola caja, así que sus movimientos forman una sola fila en el tiempo:
// cada corte es del turno que se abrió justo antes, sin importar si en medio
// pasó la medianoche. Las horas se comparan como texto porque las tres tablas
// guardan la hora de la tienda sin zona; convertirlas a Date en el servidor (que
// está en UTC) las recorrería siete horas.
import { traerTodo } from '@/lib/traerTodo'
import { clasificar } from './motivos'

export const centavos = n => Math.round((Number(n) || 0) * 100) / 100
const suma = (l, f) => centavos(l.reduce((t, x) => t + Number(f(x) || 0), 0))
const metodo = p => String(p.metodo || '').toLowerCase()
const MOV = 'id, tipo, creado_en, colaborador_id, total_contado, total_efectivo, diferencia, justificacion, revisado_por, clientes!colaborador_id(nombre)'

const pedir = async q => {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return data || []
}

// Todo lo que hace falta para contar un periodo: sus movimientos, el anterior y
// el siguiente (para los turnos que cruzan la orilla), y los pagos y retiros
// desde el movimiento anterior.
export async function traerPeriodo(supabase, ini, fin, pagosDesde = ini) {
  const movs = () => supabase.from('cortes_caja').select(MOV)
  const [antes, dentro, despues] = await Promise.all([
    pedir(movs().lt('creado_en', ini).order('creado_en', { ascending: false }).limit(1)),
    pedir(movs().gte('creado_en', ini).lte('creado_en', fin).order('creado_en')),
    pedir(movs().gt('creado_en', fin).order('creado_en').limit(1)),
  ])
  const previo = antes[0]?.creado_en
  const desde = [pagosDesde, ini, previo].filter(Boolean).sort()[0]
  const desdeRetiros = previo || ini
  const [pagos, retiros] = await Promise.all([
    traerTodo((a, b) => supabase.from('pagos').select('id, monto, metodo, creado_en')
      .gte('creado_en', desde).lte('creado_en', fin).order('creado_en').order('id').range(a, b)),
    traerTodo((a, b) => supabase.from('retiros_caja').select('id, monto, motivo, estado, creado_en')
      .gte('creado_en', desdeRetiros).lte('creado_en', fin).order('creado_en').order('id').range(a, b)),
  ])
  return { ini, fin, antes: antes[0] || null, dentro, despues: despues[0] || null, pagos, retiros }
}

const entre = (l, a, b) => l.filter(x => x.creado_en >= a && x.creado_en < b)
const efectivo = l => suma(l.filter(p => metodo(p) === 'efectivo'), p => p.monto)

// Lo que debía haber en la caja en un momento: lo último que se contó, más el
// efectivo cobrado desde entonces, menos los retiros.
function saldo(d, base, hasta) {
  if (!base) return centavos(efectivo(entre(d.pagos, d.ini, hasta)) - suma(entre(d.retiros, d.ini, hasta), r => r.monto))
  return centavos(Number(base.total_contado || 0) + efectivo(entre(d.pagos, base.creado_en, hasta)) - suma(entre(d.retiros, base.creado_en, hasta), r => r.monto))
}
const FINAL = '9999'

function cuentas(d) {
  const delPeriodo = entre(d.pagos, d.ini, FINAL)
  const por = m => suma(delPeriodo.filter(p => metodo(p) === m), p => p.monto)
  return {
    empezo: d.antes ? saldo(d, d.antes, d.ini) : 0,
    saldo: saldo(d, d.dentro.at(-1) || d.antes, FINAL),
    efectivo: por('efectivo'), transferencia: por('transferencia'), terminal: por('terminal'),
  }
}

export function armarDia(d) {
  const fila = [d.antes, ...d.dentro, d.despues].filter(Boolean)
  const turnos = fila.flatMap((a, i) => {
    if (a.tipo !== 'apertura') return []
    const sig = fila[i + 1]
    const corte = sig?.tipo === 'corte' ? sig : null
    // El turno de ayer que sigue abierto hoy también es de hoy.
    const toca = a.creado_en >= d.ini || !corte || corte.creado_en >= d.ini
    if (a.creado_en > d.fin || !toca) return []
    return [{
      id: a.id,
      nombre: a.clientes?.nombre || 'Colaborador',
      colaborador_id: a.colaborador_id,
      abrio: a.creado_en,
      fondo: centavos(a.total_contado),
      // El corte guarda lo que se cobró en el turno; los de antes no lo traían.
      efectivo: !corte ? efectivo(entre(d.pagos, a.creado_en, FINAL))
        : corte.total_efectivo != null ? centavos(corte.total_efectivo)
        : Math.max(0, centavos(corte.total_contado - a.total_contado)),
      faltaAbrir: Number(a.diferencia || 0), motivoAbrir: a.justificacion,
      corte: corte && {
        id: corte.id, cerro: corte.creado_en, contado: centavos(corte.total_contado), diferencia: centavos(corte.diferencia),
        motivo: corte.justificacion, revisado: !!corte.revisado_por, colaborador_id: corte.colaborador_id,
      },
    }]
  }).reverse()
  const c = cuentas(d)
  return {
    ...c,
    // Retiros más lo que salió como diferencia al contar. Negativo = sobró.
    salio: centavos(c.empezo + c.efectivo - c.saldo),
    turnos,
    abierto: turnos.find(t => !t.corte) || null,
    retiros: entre(d.retiros, d.ini, FINAL).reverse(),
  }
}

const RENGLONES = ['registrado', 'retiro', 'domicilio', 'nomina', 'gasto', 'duda', 'falta']

export function armarMes(d, desdeDias) {
  const c = cuentas(d)
  const salidas = [
    ...entre(d.retiros, d.ini, FINAL).map(r => {
      const k = clasificar(r.motivo)
      return { k: ['nomina', 'gasto'].includes(k) ? k : 'registrado', fecha: r.creado_en, monto: Number(r.monto), motivo: r.motivo }
    }),
    ...d.dentro.filter(m => Number(m.diferencia) < -0.01).map(m => ({
      k: clasificar(m.justificacion), fecha: m.creado_en, monto: -Number(m.diferencia), motivo: m.justificacion,
      quien: m.clientes?.nombre, al: m.tipo,
    })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha))
  const sobro = suma(d.dentro.filter(m => Number(m.diferencia) > 0.01), m => m.diferencia)
  const salio = suma(salidas, s => s.monto)

  // Promedio de efectivo por día de la semana, solo de días en que se cobró algo.
  const dias = {}
  for (const p of d.pagos) {
    if (p.creado_en < desdeDias) continue
    const f = p.creado_en.slice(0, 10)
    dias[f] = (dias[f] || 0) + (metodo(p) === 'efectivo' ? Number(p.monto) : 0)
  }
  const semana = [1, 2, 3, 4, 5, 6, 0].map(n => {
    const l = Object.entries(dias).filter(([f]) => new Date(`${f}T12:00:00Z`).getUTCDay() === n)
    return { dia: n, promedio: l.length ? Math.round(l.reduce((t, x) => t + x[1], 0) / l.length) : 0 }
  })
  return {
    ...c, sobro, semana,
    turnos: d.dentro.filter(m => m.tipo === 'corte').length,
    renglones: RENGLONES.map(k => { const l = salidas.filter(s => s.k === k); return { k, total: suma(l, s => s.monto), lista: l } }),
    // Lo que no explica ni un retiro ni una diferencia. Debe ser cero.
    sinExplicar: centavos(c.empezo + c.efectivo + sobro - salio - c.saldo),
  }
}
