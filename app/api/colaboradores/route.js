import { createClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import { NextResponse } from 'next/server'
import { requerirAdmin } from '@/lib/auth/session'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export async function GET(req) {
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const { data, error } = await supabase
    .from('clientes')
    .select('id, nombre, usuario, rol, activo, creado_en')
    .in('rol', ['vendedor', 'admin', 'bodega'])
    .order('nombre')
  if (error) return NextResponse.json({ ok: false, mensaje: error.message })
  return NextResponse.json({ ok: true, colaboradores: data })
}

export async function POST(req) {
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { nombre, usuario: usuarioPedido, password, rol, usuarioAuto } = await req.json()
    if (!nombre || !usuarioPedido || !password || !rol)
      return NextResponse.json({ ok: false, mensaje: 'Todos los campos son obligatorios' })

    // El usuario es único en toda la tabla clientes (clientes y colaboradores).
    // Si el usuario se generó solo y ya lo tiene alguien, se usa el siguiente libre (marco.felix2, marco.felix3...).
    // Si lo escribieron a mano y ya existe, se avisa en español quién lo tiene.
    let usuario = usuarioPedido
    const { data: ocupado } = await supabase
      .from('clientes').select('nombre, rol').eq('usuario', usuario).maybeSingle()
    if (ocupado) {
      if (!usuarioAuto) {
        const quien = ocupado.rol === 'cliente' ? `el cliente ${ocupado.nombre}` : `el colaborador ${ocupado.nombre}`
        return NextResponse.json({ ok: false, mensaje: `El usuario "${usuario}" ya lo tiene ${quien}. Escribe otro usuario.` })
      }
      const { data: parecidos } = await supabase
        .from('clientes').select('usuario').like('usuario', `${usuarioPedido}%`)
      const usados = new Set((parecidos || []).map(p => p.usuario))
      let n = 2
      while (usados.has(`${usuarioPedido}${n}`)) n++
      usuario = `${usuarioPedido}${n}`
    }

    const password_hash = await bcrypt.hash(password, 10)

    const { data, error } = await supabase
      .from('clientes')
      .insert([{ nombre, usuario, password_hash, rol, activo: true }])
      .select('id, nombre, usuario, rol, activo')
      .single()

    if (error) {
      if (error.code === '23505')
        return NextResponse.json({ ok: false, mensaje: `El usuario "${usuario}" ya está en uso. Escribe otro usuario.` })
      return NextResponse.json({ ok: false, mensaje: error.message })
    }
    return NextResponse.json({ ok: true, colaborador: data })
  } catch {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}

export async function PUT(req) {
  if (!requerirAdmin(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { id, nombre, usuario, rol, activo, password } = await req.json()
    if (!id) return NextResponse.json({ ok: false, mensaje: 'ID requerido' })

    // Verificar unicidad del usuario (excluyendo el propio registro)
    if (usuario) {
      const { data: existente } = await supabase
        .from('clientes')
        .select('id')
        .eq('usuario', usuario)
        .neq('id', id)
        .maybeSingle()
      if (existente) return NextResponse.json({ ok: false, mensaje: 'Este usuario ya está en uso. Escribe otro usuario.' })
    }

    const campos = {}
    if (nombre  !== undefined) campos.nombre = nombre
    if (usuario !== undefined) campos.usuario = usuario
    if (rol     !== undefined) campos.rol    = rol
    if (activo  !== undefined) campos.activo = activo
    if (password) campos.password_hash = await bcrypt.hash(password, 10)

    const { data, error } = await supabase
      .from('clientes')
      .update(campos)
      .eq('id', id)
      .select('id, nombre, usuario, rol, activo')
      .single()

    if (error) return NextResponse.json({ ok: false, mensaje: error.message })
    return NextResponse.json({ ok: true, colaborador: data })
  } catch {
    return NextResponse.json({ ok: false, mensaje: 'Error del servidor' })
  }
}
