import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { armarMes, traerPeriodo } from '@/lib/caja/lectura'

const primero = (a, m) => new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10)

// Un mes de la caja: a dónde se fue el efectivo, cómo pagan y qué días entra
// más. Solo lectura y solo admin.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const mes = new URL(req.url).searchParams.get('mes') || ''
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return NextResponse.json({ ok: false, mensaje: 'Mes inválido' }, { status: 400 })
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10)
  const tresMeses = `${primero(a, m - 3)}T00:00:00`
  try {
    const d = await traerPeriodo(supabaseConSesion(sesion), `${mes}-01T00:00:00`, `${ultimo}T23:59:59.999`, tresMeses)
    return NextResponse.json({ ok: true, mes: armarMes(d, tresMeses) })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: `No se pudo leer el mes: ${e.message}` }, { status: 500 })
  }
}
