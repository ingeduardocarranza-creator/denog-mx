import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { resumirCompras } from '@/lib/clientes/grupos'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

const PAGINA = 1000

// Lo que compró cada cliente por entrega. Son más de 7,000 renglones y
// PostgREST corta en 1,000: se cuentan y se piden todas las páginas a la vez.
async function todosLosPedidos() {
  const base = (campos, opciones) => supabase.from('pedidos').select(campos, opciones).eq('pendiente_aprobacion', false)
  const { count, error } = await base('id', { count: 'exact', head: true })
  if (error) throw new Error(error.message)
  const paginas = await Promise.all(Array.from({ length: Math.ceil((count || 0) / PAGINA) }, (_, i) =>
    base('cliente_id, entrega_id, precio_venta, estado').order('id').range(i * PAGINA, (i + 1) * PAGINA - 1)))
  return paginas.flatMap(({ data, error }) => { if (error) throw new Error(error.message); return data })
}

export async function GET(req) {
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const [pedidos, entregas] = await Promise.all([todosLosPedidos(), supabase.from('entregas').select('id, fecha_entrega, estado')])
    if (entregas.error) throw new Error(entregas.error.message)
    return NextResponse.json({ ok: true, ...resumirCompras(pedidos, entregas.data) })
  } catch (e) {
    console.error('[clientes/resumen] error:', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudieron leer las compras. Intenta otra vez.' }, { status: 500 })
  }
}
