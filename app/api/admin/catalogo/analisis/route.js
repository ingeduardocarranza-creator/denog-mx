import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { traerTodo } from '@/lib/traerTodo'
import { calcularAnalisis } from '@/lib/catalogo/analisis'

export const dynamic = 'force-dynamic'

// Los gastos fijos del mes viven en la tabla de configuración que ya existe.
const CLAVE = 'catalogo_gastos'
const CAMPOS = ['renta', 'sueldos', 'luz', 'otros']

// Análisis de la tienda. Trae costos y ganancias: solo admin.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'Solo el admin puede ver el análisis' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)
  // Alcanza para los 6 meses que se muestran.
  const desde = new Date(Date.now() - 215 * 86400000).toISOString()
  try {
    const [productos, ventas, bitacora, gastos] = await Promise.all([
      traerTodo((a, b) => supabase.from('productos_tienda')
        .select('id, nombre, categoria, costo, precio_venta, stock, activo, pendiente_aprobacion, imagen_url').order('id').range(a, b)),
      traerTodo((a, b) => supabase.from('ventas_tienda')
        .select('id, producto_id, categoria, cantidad, precio_unitario, costo_unitario, creado_en, transaccion_id, pago_id')
        .gte('creado_en', desde).order('creado_en').order('id').range(a, b)),
      traerTodo((a, b) => supabase.from('bitacora')
        .select('id, registro_id, antes, despues, ocurrio_en')
        .eq('tabla', 'productos_tienda').contains('cambios', ['stock']).order('id').range(a, b)),
      supabase.from('jarvis_config').select('valor').eq('clave', CLAVE).maybeSingle(),
    ])
    if (gastos.error) throw new Error(gastos.error.message)
    return NextResponse.json({ ok: true, ...calcularAnalisis({ productos, ventas, bitacora }), gastos: gastos.data?.valor || null })
  } catch (e) {
    console.error('[catalogo/analisis]', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudo calcular el análisis. Intenta de nuevo.' }, { status: 500 })
  }
}

// Guarda los gastos fijos del mes.
export async function PUT(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const valor = Object.fromEntries(CAMPOS.map((k) => [k, Math.min(9999999, Math.max(0, Number(body[k]) || 0))]))
  const { error } = await supabaseConSesion(sesion).from('jarvis_config')
    .upsert({ clave: CLAVE, valor, actualizado_en: new Date().toISOString() }, { onConflict: 'clave' })
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, gastos: valor })
}
