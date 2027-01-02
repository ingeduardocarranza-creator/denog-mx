import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { urlsFirmadas } from '@/lib/whatsapp/media'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/cobranza/articulos?cliente_id=X&entrega_id=Y
//
// Los artículos de UNA entrega de UN cliente, para el desplegable de
// Cobranza: así se ve qué tiene en tienda (con foto, como en el punto de
// venta) antes de mandarle el recordatorio o cuando pasa a recoger.
// Mismos filtros que lib/cobranza/calcular.js: sin borradores de WhatsApp,
// sin lo que no llegó, lo cancelado ni lo pausado.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const clienteId = searchParams.get('cliente_id')
  const entregaId = searchParams.get('entrega_id')
  if (!clienteId || !entregaId) return NextResponse.json({ ok: false, mensaje: 'cliente_id y entrega_id requeridos' }, { status: 400 })

  try {
    const supabase = supabaseConSesion(sesion)
    const [pedRes, pagRes] = await Promise.all([
      supabase.from('pedidos')
        .select('id, descripcion, cantidad, precio_venta, estado, imagen_url, categoria, apartado_fragil')
        .eq('cliente_id', clienteId)
        .eq('entrega_id', entregaId)
        .eq('pendiente_aprobacion', false)
        .not('estado', 'in', '("no_llego","Cancelado","pendiente")')
        .order('creado_en'),
      // Sin los envíos a domicilio: pagan el envío, no la mercancía.
      supabase.from('pagos')
        .select('monto, tipo, creado_en')
        .eq('cliente_id', clienteId)
        .eq('entrega_id', entregaId)
        .not('tipo', 'in', '("Envío","Envío Foráneo")')
        .order('creado_en'),
    ])
    if (pedRes.error) throw new Error(pedRes.error.message)
    if (pagRes.error) throw new Error(pagRes.error.message)

    const filas = pedRes.data || []
    const firmadas = await urlsFirmadas(supabase, filas.map(p => p.imagen_url), 3600)
    const articulos = filas.map(p => ({
      id: p.id,
      descripcion: p.descripcion,
      cantidad: p.cantidad || 1,
      precio: Number(p.precio_venta || 0),
      estado: p.estado,
      entregado: p.estado === 'Entregado',
      fragil: !!p.apartado_fragil,
      categoria: p.categoria,
      foto: !p.imagen_url ? null
        : p.imagen_url.startsWith('http') ? p.imagen_url
        : (firmadas[p.imagen_url] || null),
    }))
    const abonado = (pagRes.data || []).reduce((s, p) => s + Number(p.monto || 0), 0)

    return NextResponse.json({ ok: true, articulos, abonado })
  } catch (e) {
    console.error('[cobranza/articulos] error:', e.message)
    return NextResponse.json({ ok: false, mensaje: e.message }, { status: 500 })
  }
}
