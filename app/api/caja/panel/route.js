import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { pendientes as retirosPendientes } from '@/lib/caja/retiros'
import { armarDia, traerPeriodo } from '@/lib/caja/lectura'

// Un día de la caja, ya sumado. Solo lectura.
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const fecha = new URL(req.url).searchParams.get('fecha') || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return NextResponse.json({ ok: false, mensaje: 'Fecha inválida' }, { status: 400 })
  const supabase = supabaseConSesion(sesion)
  const esAdmin = sesion.rol === 'admin'
  try {
    const haceUnaSemana = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
    const [d, pendientes, cortes] = await Promise.all([
      traerPeriodo(supabase, `${fecha}T00:00:00`, `${fecha}T23:59:59.999`),
      // De cualquier fecha: un retiro sin confirmar se perdía al cambiar de día.
      esAdmin ? retirosPendientes(supabase) : [],
      // Nadie revisa su propio corte, así que esos no se le piden.
      supabase.from('cortes_caja').select('id, creado_en, diferencia, justificacion, clientes!colaborador_id(nombre)')
        .eq('tipo', 'corte').is('revisado_por', null).neq('colaborador_id', sesion.id).gte('creado_en', haceUnaSemana).order('creado_en', { ascending: false }),
    ])
    if (cortes.error) throw new Error(cortes.error.message)
    const dia = armarDia(d)
    return NextResponse.json({
      ok: true, yo: sesion.id, esAdmin,
      // Los retiros los ve solo el admin (decisión de Lalo).
      dia: esAdmin ? dia : { ...dia, retiros: [] },
      porAtender: {
        retiros: pendientes,
        // Primero los que no cuadraron.
        cortes: cortes.data.map(c => ({ id: c.id, nombre: c.clientes?.nombre || 'Colaborador', creado_en: c.creado_en, diferencia: Number(c.diferencia || 0), motivo: c.justificacion }))
          .sort((a, b) => (Math.abs(b.diferencia) > 0.01) - (Math.abs(a.diferencia) > 0.01)),
      },
    })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: `No se pudo leer la caja: ${e.message}` }, { status: 500 })
  }
}
