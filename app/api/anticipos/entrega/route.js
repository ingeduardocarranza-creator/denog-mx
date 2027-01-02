import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { leerCuentas, porPartes } from '@/lib/anticipos/servidor'

export const dynamic = 'force-dynamic'

// La lista de quienes tienen cuenta en una entrega (?entrega_id=) o artículos
// apartados (?apartados=1), en orden alfabético y con lo que debe cada quien.
export async function GET(req) {
  // Solo admin: enseña el dinero completo de una entrega.
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const entrega = searchParams.get('entrega_id')
  const apartados = searchParams.get('apartados') === '1'
  if (!entrega && !apartados) return NextResponse.json({ ok: false, mensaje: 'entrega_id requerido' })

  try {
    const supabase = supabaseConSesion(sesion)
    const { cuentas } = await leerCuentas(supabase, apartados ? { soloApartados: true } : { entregas: [entrega] })
    const quienes = await porPartes(Object.keys(cuentas), g => supabase.from('clientes').select('id, nombre, telefono').in('id', g).order('id'))
    const nombre = Object.fromEntries(quienes.map(c => [c.id, c]))
    const lista = Object.values(cuentas).flat().map(({ pagos, ...c }) => ({
      ...c, abonos: pagos.length, nombre: nombre[c.cliente_id]?.nombre || 'Sin nombre', telefono: nombre[c.cliente_id]?.telefono || '',
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.fecha.localeCompare(b.fecha))
    return NextResponse.json({ ok: true, lista })
  } catch (e) {
    console.error('[anticipos/entrega]', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudo cargar la lista' })
  }
}
