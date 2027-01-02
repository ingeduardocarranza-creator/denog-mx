import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { traerTodo } from '@/lib/traerTodo'
import { coincide } from '@/lib/estadosCuenta/lista'
import { leerCuentas } from '@/lib/anticipos/servidor'
import { deudas } from '@/lib/anticipos/reparto'

export const dynamic = 'force-dynamic'
const TOPE = 8

// ¿De quién es una transferencia? Con ?q= busca por nombre o teléfono; sin q,
// propone a quienes deben justo ese ?monto= en las entregas recientes o en un apartado.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const q = (searchParams.get('q') || '').trim(), monto = Number(searchParams.get('monto')) || 0

  try {
    const supabase = supabaseConSesion(sesion)
    const todos = await traerTodo((a, b) => supabase.from('clientes').select('id, nombre, telefono').neq('rol', 'admin').order('nombre').order('id').range(a, b))
    let ids
    if (q) ids = todos.filter(c => coincide(q, c.nombre || '', c.telefono || '')).slice(0, TOPE).map(c => c.id)
    else if (monto > 0) {
      const { data: ent, error } = await supabase.from('entregas').select('id').order('fecha_entrega', { ascending: false }).limit(4)
      if (error) throw new Error(error.message)
      const [a, b] = await Promise.all([leerCuentas(supabase, { entregas: ent.map(e => e.id) }), leerCuentas(supabase, { soloApartados: true })])
      ids = [...new Set([a, b].flatMap(x => Object.values(x.cuentas).flat()).filter(c => Math.abs(c.saldo - monto) < 0.01).map(c => c.cliente_id))].slice(0, TOPE)
    } else ids = []
    const { cuentas } = ids.length ? await leerCuentas(supabase, { clientes: ids }) : { cuentas: {} }
    return NextResponse.json({
      ok: true, clientes: todos.filter(c => ids.includes(c.id)).map(c => {
        const suyas = (cuentas[c.id] || []).map(({ pagos: _, ...x }) => x), d = deudas(suyas)
        return { ...c, cuentas: suyas, debe: d.reduce((s, x) => s + x.saldo, 0), justo: d.some(x => Math.abs(x.saldo - monto) < 0.01) }
      }),
    })
  } catch (e) {
    console.error('[anticipos/quien]', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudo buscar' })
  }
}
