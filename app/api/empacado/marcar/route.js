import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'

export const dynamic = 'force-dynamic'

// Todo lo que Empacado le cambia a un artículo, en una sola operación.
//
// Antes se mandaba el pedido COMPLETO, como estaba en la pantalla, a
// /api/pedidos/actualizar-pedido: si mientras tanto alguien lo entregaba o le
// corregía el cliente, guardar cualquier cosa aquí lo regresaba a como estaba.
// Ahora cada acción toca solo su campo, y solo si el artículo sigue en un
// estado donde tiene sentido. Lo ya entregado no se toca nunca.
//
// POST { entrega_id, ids: [uuid], accion, valor? } -> { ok, pedidos: [los que sí cambiaron] }
const CAMPOS = 'id, cliente_id, entrega_id, estado, tipo_empaque, apartado_fragil, descripcion, cantidad'
const FIJOS = ['Entregado', 'Cancelado', 'descartado']

const ACCIONES = {
  empacar:    () => ({ cambios: { estado: 'empacado' }, menos: [...FIJOS, 'no_llego', 'pendiente'] }),
  desempacar: () => ({ cambios: { estado: 'comprado' }, solo: ['empacado'], conteo: { contadas: 0 } }),
  bolsa:      v => (v === null || ['chico', 'mediano', 'grande'].includes(v)) && { cambios: { tipo_empaque: v } },
  fragil:     v => typeof v === 'boolean' && { cambios: { apartado_fragil: v }, conteo: { contadas: 0 } },
  pendiente:  () => ({ cambios: { estado: 'pendiente' }, conteo: { contadas: 0, recogido: false } }),
  no_llego:   () => ({ cambios: { estado: 'no_llego' }, conteo: { contadas: 0, recogido: false } }),
  regresar:   () => ({ cambios: { estado: 'comprado' }, solo: ['pendiente', 'no_llego'], conteo: { contadas: 0, recogido: false } }),
  cancelar:   () => ({ cambios: { estado: 'Cancelado' }, solo: ['pendiente', 'no_llego'] }),
  mover:      v => !!v && { cambios: { entrega_id: v, estado: 'comprado' }, solo: ['no_llego'], conteo: 'borrar' },
  nombre:     v => typeof v === 'string' && !!v.trim() && { cambios: { descripcion: v.trim() } },
}

export async function POST(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { entrega_id, ids, accion, valor } = await req.json().catch(() => ({}))
  const plan = Object.hasOwn(ACCIONES, accion || '') && ACCIONES[accion](valor)
  if (!plan || !entrega_id || !Array.isArray(ids) || !ids.length || ids.length > 200) {
    return NextResponse.json({ ok: false, mensaje: 'Faltan datos' })
  }
  const supabase = supabaseConSesion(sesion)

  let q = supabase.from('pedidos').update(plan.cambios).eq('entrega_id', entrega_id).in('id', ids)
  q = plan.solo ? q.in('estado', plan.solo) : q.not('estado', 'in', `(${(plan.menos || FIJOS).join(',')})`)
  const { data, error } = await q.select(CAMPOS)
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  // Lo que sale de la bolsa se vuelve a contar cuando regrese. Si no, un
  // artículo que "ya llegó" aparecía metido sin que nadie lo hubiera tocado.
  if (plan.conteo && data.length) {
    const t = supabase.from('empacado_conteo')
    const { error: e } = await (plan.conteo === 'borrar' ? t.delete() : t.update({ ...plan.conteo, actualizado_en: new Date().toISOString() })).in('pedido_id', data.map(p => p.id))
    if (e) return NextResponse.json({ ok: true, pedidos: data, mensaje: 'Se guardó, pero no se reinició el conteo.' })
  }
  return NextResponse.json({ ok: true, pedidos: data })
}
