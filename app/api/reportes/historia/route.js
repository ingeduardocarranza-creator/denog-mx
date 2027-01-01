import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { resumenEntrega, sumar } from '@/lib/reportes/dinero'
import { traerTodo } from '@/lib/traerTodo'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// Lo que no depende del periodo que se está viendo: los últimos seis meses y
// cómo van las últimas seis entregas. Solo admin y solo lectura.
export async function GET(req) {
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const hoy = new URL(req.url).searchParams.get('hoy') || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hoy)) return NextResponse.json({ ok: false, mensaje: 'Falta la fecha' }, { status: 400 })
  const [a, m] = hoy.split('-').map(Number)
  const meses = [5, 4, 3, 2, 1, 0].map(n => new Date(Date.UTC(a, m - 1 - n, 1)).toISOString().slice(0, 7))

  try {
    const [pagosMeses, entregas] = await Promise.all([
      traerTodo((i, j) => supabase.from('pagos').select('id, monto, creado_en').gte('creado_en', `${meses[0]}-01T00:00:00`).lte('creado_en', `${hoy}T23:59:59.999`)
        .order('creado_en').order('id').range(i, j)),
      traerTodo((i, j) => supabase.from('entregas').select('id, fecha_entrega, nota').lte('fecha_entrega', hoy).order('fecha_entrega', { ascending: false }).order('id').range(i, j)),
    ])
    // "VENTAS TIENDA" es una entrega que se usó para capturar mostrador: no dice
    // nada de cuánto deja una entrega.
    const ultimas = entregas.filter(e => !/venta.*tienda/i.test(e.nota || '')).slice(0, 6)
    const ids = ultimas.map(e => e.id)
    const [pedidos, pagos] = !ids.length ? [[], []] : await Promise.all([
      traerTodo((i, j) => supabase.from('pedidos').select('id, entrega_id, cliente_id, estado, precio_venta, costo_mxn, utilidad')
        .in('entrega_id', ids).eq('pendiente_aprobacion', false).order('id').range(i, j)),
      traerTodo((i, j) => supabase.from('pagos').select('id, entrega_id, cliente_id, monto, tipo').in('entrega_id', ids).order('id').range(i, j)),
    ])
    return NextResponse.json({
      ok: true,
      meses: meses.map(k => ({ mes: k, total: sumar(pagosMeses.filter(p => p.creado_en.startsWith(k)), p => p.monto) })),
      entregas: ultimas.map(e => {
        const r = resumenEntrega(pedidos.filter(p => p.entrega_id === e.id), pagos.filter(p => p.entrega_id === e.id))
        return { id: e.id, fecha: e.fecha_entrega, venta: r.venta, utilidad: r.utilidad, deben: r.deben, debe: r.debe }
      }),
    })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: `No se pudo leer la historia. ${e.message}` }, { status: 500 })
  }
}
