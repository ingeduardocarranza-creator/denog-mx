import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { cobrable, leerCuentas } from '@/lib/anticipos/servidor'

export const dynamic = 'force-dynamic'

// Todo lo de una persona: sus cuentas con cada pago, y los artículos con foto
// de la entrega que se está viendo.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('cliente_id'), entrega = searchParams.get('entrega_id')
  if (!id) return NextResponse.json({ ok: false, mensaje: 'cliente_id requerido' })

  try {
    const supabase = supabaseConSesion(sesion)
    const [{ cuentas, pagos }, peds] = await Promise.all([
      leerCuentas(supabase, { clientes: [id] }),
      entrega ? supabase.from('pedidos').select('id, descripcion, cantidad, precio_venta, estado, imagen_url')
        .eq('cliente_id', id).eq('entrega_id', entrega).eq('pendiente_aprobacion', false).order('creado_en') : { data: [] },
    ])
    if (peds.error) throw new Error(peds.error.message)
    const filas = peds.data.filter(p => String(p.estado).toLowerCase() !== 'descartado')
    const firmadas = await urlsFirmadas(supabase, filas.map(p => p.imagen_url), 3600)
    return NextResponse.json({
      ok: true, cuentas: cuentas[id] || [],
      // Cobros sueltos (mostrador, tienda): sirven para reconocer una
      // transferencia que ya se había cobrado por otro lado.
      sueltos: pagos.filter(p => !p.entrega_id && !p.apartado_id),
      articulos: filas.map(p => ({
        id: p.id, nombre: p.descripcion || 'Sin descripción', piezas: Number(p.cantidad) || 1, precio: Number(p.precio_venta) || 0,
        estado: p.estado, cobra: cobrable(p),
        foto: !p.imagen_url ? null : p.imagen_url.startsWith('http') ? p.imagen_url : firmadas[p.imagen_url] || null,
      })),
    })
  } catch (e) {
    console.error('[anticipos/cliente]', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudo cargar su cuenta' })
  }
}
