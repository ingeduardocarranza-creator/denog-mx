import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { cierreDeHoy, fechaLocal } from '@/lib/recogidas/horario'

export const dynamic = 'force-dynamic'
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

// GET público: lo abre quien va a recoger el pedido de otra persona. El token no
// se puede adivinar. Nada de montos, piezas, teléfono ni código de la cuenta.
export async function GET(_req, { params }) {
  const { token } = await params
  if (!/^[\w-]{32}$/.test(token)) return NextResponse.json({ ok: false }, { status: 404 })
  const { data: r, error } = await supabase.from('recogidas').select('estado, fecha, lugar, pase_codigo, clientes(nombre)').eq('pase_token', token).maybeSingle()
  if (error) return NextResponse.json({ ok: false, mensaje: 'No se pudo consultar' }, { status: 500 })
  if (!r) return NextResponse.json({ ok: false }, { status: 404 })
  const nombre = (r.clientes?.nombre || '').trim().split(/\s+/).slice(0, 2).join(' ')
  const estado = r.estado === 'entregado' ? 'usado' : r.estado === 'cancelado' || r.fecha !== fechaLocal() ? 'vencido' : r.estado === 'listo' ? 'listo' : 'preparando'
  const vale = estado === 'listo' || estado === 'preparando'
  return NextResponse.json({ ok: true, estado, nombre, codigo: vale ? r.pase_codigo : null, cierra: cierreDeHoy() })
}
