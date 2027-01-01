import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { esperaPago } from '@/lib/domicilios/cuentas'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// GET ?fecha=YYYY-MM-DD -> lo que /listar no dice. Solo lectura.
//   abiertos  domicilios de días pasados que nadie cerró (no salían en ningún lado)
//   cobrado   lo que de verdad se cobró ese día en la puerta, según los tickets
export async function GET(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const fecha = new URL(req.url).searchParams.get('fecha') || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return NextResponse.json({ ok: false, mensaje: 'Fecha inválida' }, { status: 400 })
  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Hermosillo' }).format(new Date())

  const [viejos, entregados] = await Promise.all([
    supabase.from('domicilios').select('id, fecha_preferida, estado, carga_ok, colonia, es_externo, nombre_externo, clientes(nombre)')
      .in('estado', ['pendiente', 'confirmado', 'en_camino']).lt('fecha_preferida', hoy).order('fecha_preferida', { ascending: false }),
    supabase.from('domicilios').select('id, monto_cobrado_ext').eq('fecha_preferida', fecha).eq('estado', 'entregado'),
  ])
  const error = viejos.error || entregados.error
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  let cobrado = entregados.data.reduce((s, d) => s + Number(d.monto_cobrado_ext || 0), 0)
  if (entregados.data.length) {
    const { data, error: e } = await supabase.from('transacciones').select('total')
      .in('domicilio_id', entregados.data.map(d => d.id)).is('nota', null)
    if (e) return NextResponse.json({ ok: false, mensaje: e.message })
    cobrado += data.reduce((s, t) => s + Number(t.total || 0), 0)
  }
  return NextResponse.json({
    ok: true, cobrado,
    abiertos: viejos.data.map(d => ({ id: d.id, fecha: d.fecha_preferida, estado: d.estado, falta_pago: esperaPago(d), colonia: d.colonia, nombre: (d.es_externo ? d.nombre_externo : d.clientes?.nombre) || 'Cliente' })),
  })
}
