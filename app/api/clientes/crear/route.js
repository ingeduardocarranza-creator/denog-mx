import { createClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { guardarCopia } from '@/lib/clientes/claves'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export async function POST(req) {
  if (!requerirStaff(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { nombre, telefono, usuario, password, limite_credito, requiere_anticipo } = await req.json()
    if (!nombre?.trim() || !usuario || !password) return NextResponse.json({ ok: false, mensaje: 'Faltan el nombre, el usuario o la contraseña' })

    const password_hash = await bcrypt.hash(password, 10)

    const { data, error } = await supabase
      .from('clientes')
      .insert([{
        nombre,
        telefono,
        usuario,
        password_hash,
        limite_credito,
        requiere_anticipo,
        rol: 'cliente',
        activo: true
      }])
      // Sin select(): regresaba también la contraseña cifrada.
      .select('id, nombre, usuario, telefono, activo, rol, direccion, colonia, referencias, celular_contacto, limite_credito, requiere_anticipo, codigo_recoleccion')
      .single()

    if (error) {
      return NextResponse.json({ ok: false, mensaje: error.code === '23505' ? 'Ese usuario ya está en uso' : error.message })
    }

    await guardarCopia(supabase, data.id, password)
    return NextResponse.json({ ok: true, cliente: data })
  } catch (err) {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}