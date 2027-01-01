import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'

// El tipo de cambio más reciente que se capturó, en un artículo del catálogo o
// en un pedido. Los artículos no guardan cuándo se registraron: se usa su
// primer movimiento en la bitácora, y si no tiene, se toma por reciente.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const supabase = supabaseConSesion(sesion)

  const [art, ped] = await Promise.all([
    supabase.from('productos_tienda').select('id, costo_tipo_cambio').gt('costo_tipo_cambio', 0).order('id', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('pedidos').select('tipo_cambio, creado_en').gt('tipo_cambio', 0).order('creado_en', { ascending: false }).limit(1).maybeSingle(),
  ])
  const error = art.error || ped.error
  if (error) return NextResponse.json({ ok: false, mensaje: error.message }, { status: 500 })

  let articulo = null
  if (art.data) {
    const { data } = await supabase.from('bitacora').select('ocurrio_en')
      .eq('tabla', 'productos_tienda').eq('registro_id', String(art.data.id))
      .order('id', { ascending: true }).limit(1).maybeSingle()
    articulo = { tc: Number(art.data.costo_tipo_cambio), fecha: data?.ocurrio_en || null, de: 'articulo' }
  }
  const pedido = ped.data ? { tc: Number(ped.data.tipo_cambio), fecha: ped.data.creado_en, de: 'pedido' } : null
  const gana = !articulo || (pedido && articulo.fecha && pedido.fecha > articulo.fecha) ? pedido : articulo
  return NextResponse.json({ ok: true, dolar: gana })
}
