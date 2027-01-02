import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import { leerPorEnviar } from '@/lib/enviosForaneos/leer'

// Clientes con piezas listas para mandar por paquetería.
// GET -> { ok, clientes: [{ id, nombre, telefono, listas, faltan, piezas: [...] }] }
export async function GET(req) {
  const sesion = requerirStaff(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    return NextResponse.json({ ok: true, clientes: await leerPorEnviar(supabaseConSesion(sesion), { conCuenta: false }) })
  } catch (e) { return NextResponse.json({ ok: false, mensaje: e.message }) }
}
