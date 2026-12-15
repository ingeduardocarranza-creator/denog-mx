import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirDuenoOStaff } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const cliente_id = searchParams.get('cliente_id')
  if (!requerirDuenoOStaff(req, cliente_id)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })

  const [{ data, error }, { data: cli, error: cliErr }] = await Promise.all([
    supabase.from('direcciones_clientes').select('*').eq('cliente_id', cliente_id).order('creado_en', { ascending: false }),
    supabase.from('clientes').select('nombre, celular_contacto, telefono').eq('id', cliente_id).single(),
  ])

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  if (cliErr) return NextResponse.json({ ok: false, mensaje: 'Error leyendo cliente: ' + cliErr.message })

  const perfil = { nombre: cli?.nombre || '', celular: cli?.celular_contacto?.trim() || cli?.telefono?.trim() || '' }

  // Auto-migrar dirección legacy de clientes si la nueva tabla está vacía
  if (data.length === 0) {
    if (cli?.direccion?.trim()) {
      const { data: migrada, error: insErr } = await supabase
        .from('direcciones_clientes')
        .insert({
          cliente_id,
          alias: 'Mi dirección',
          direccion: cli.direccion.trim(),
          colonia: cli.colonia?.trim() || '',
          referencias: cli.referencias?.trim() || null,
          celular_contacto: cli.celular_contacto?.trim() || null,
        })
        .select()
        .single()

      if (insErr) return NextResponse.json({ ok: false, mensaje: 'Error migrando dirección: ' + insErr.message })
      if (migrada) return NextResponse.json({ ok: true, direcciones: [migrada], perfil })
    } else {
      return NextResponse.json({ ok: true, direcciones: [], perfil })
    }
  }

  return NextResponse.json({ ok: true, direcciones: data, perfil })
}

export async function POST(req) {
  const { cliente_id, alias, direccion, colonia, referencias, celular_contacto, entre_calles, recibe_nombre, instrucciones_acceso, lat, lng, codigo_postal } = await req.json()
  if (!requerirDuenoOStaff(req, String(cliente_id))) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  if (!direccion?.trim() || !colonia?.trim()) return NextResponse.json({ ok: false, mensaje: 'Dirección y colonia son obligatorias' })

  const fila = { cliente_id, alias: alias?.trim() || null, direccion: direccion.trim(), colonia: colonia.trim(), referencias: referencias?.trim() || null, celular_contacto: celular_contacto?.trim() || null, entre_calles: entre_calles?.trim() || null, recibe_nombre: recibe_nombre?.trim() || null, instrucciones_acceso: instrucciones_acceso?.trim() || null, lat: typeof lat === 'number' ? lat : null, lng: typeof lng === 'number' ? lng : null }
  const cp = String(codigo_postal || '').replace(/\D/g, '').slice(0, 5)
  // El código postal se guarda si la columna existe; si no, se guarda lo demás igual.
  let { data, error } = await supabase.from('direcciones_clientes').insert(cp ? { ...fila, codigo_postal: cp } : fila).select().single()
  if (error && cp && /codigo_postal/.test(error.message || '')) ({ data, error } = await supabase.from('direcciones_clientes').insert(fila).select().single())

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, direccion: data })
}

export async function PATCH(req) {
  const { id, cliente_id, alias, direccion, colonia, referencias, celular_contacto, entre_calles, instrucciones_acceso, codigo_postal, lat, lng } = await req.json()
  if (!requerirDuenoOStaff(req, String(cliente_id))) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  if (!direccion?.trim() || !colonia?.trim()) return NextResponse.json({ ok: false, mensaje: 'Dirección y colonia son obligatorias' })

  const fila = { alias: alias?.trim() || null, direccion: direccion.trim(), colonia: colonia.trim(), referencias: referencias?.trim() || null, celular_contacto: celular_contacto?.trim() || null, entre_calles: entre_calles?.trim() || null, instrucciones_acceso: instrucciones_acceso?.trim() || null }
  // El punto confirmado en el mapa también se guarda al editar.
  if (typeof lat === 'number' && typeof lng === 'number' && isFinite(lat) && isFinite(lng)) { fila.lat = lat; fila.lng = lng }
  const cp = String(codigo_postal || '').replace(/\D/g, '').slice(0, 5)
  const act = (f) => supabase.from('direcciones_clientes').update(f).eq('id', id).eq('cliente_id', cliente_id).select().single()
  let { data, error } = await act({ ...fila, codigo_postal: cp || null })
  if (error && /codigo_postal/.test(error.message || '')) ({ data, error } = await act(fila))

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, direccion: data })
}

export async function DELETE(req) {
  const { id, cliente_id } = await req.json()
  if (!requerirDuenoOStaff(req, String(cliente_id))) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })

  const { error } = await supabase
    .from('direcciones_clientes')
    .delete()
    .eq('id', id)
    .eq('cliente_id', cliente_id)

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true })
}
