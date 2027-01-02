import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { SIN_CONFIRMAR } from '@/lib/mercadito/reservas'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// Lo que nadie ha revisado: el número del menú, el aviso de la caja y el del
// panel cuando alguien lleva rato esperando.
export async function GET(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { data, error } = await supabase
    .from('pedidos_mercadito')
    .select('creado_en, invitado_nombre, clientes(nombre)')
    .in('estado', SIN_CONFIRMAR)
    .order('creado_en')

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  const primero = (data || [])[0]
  return NextResponse.json({
    ok: true, count: (data || []).length,
    primero: primero ? { nombre: primero.clientes?.nombre || primero.invitado_nombre || 'Un cliente', creado_en: primero.creado_en } : null,
  })
}
