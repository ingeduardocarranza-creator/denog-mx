import { NextResponse } from 'next/server'
import { requerirStaff } from '@/lib/auth/session'
import { supabaseConSesion } from '@/lib/auth/supabaseConSesion'
import * as inv from '@/lib/inventario/servidor'

// Conteo físico de inventario contra el stock del sistema, por sección.
//
// GET                 → secciones, conteos abiertos y artículos por recontar
// GET ?id=            → un conteo abierto con sus artículos (sin decir cuántas
//                       piezas espera el sistema, para que se cuente de verdad)
// GET ?id=&revision=1 → lo que no cuadra, al terminar
// GET ?pendientes=1   → diferencias por revisar (solo admin)
// GET ?historial=1    → conteos terminados
// GET ?codigo=        → de qué sección es un código
// POST { categoria }  → empieza un conteo, o sigue el que ya está abierto
// PATCH { accion }    → sumar · fijar · nohay · resolver (admin) · recontar
// PUT { id, motivos } → termina el conteo

const no = (mensaje, status) => NextResponse.json({ ok: false, mensaje }, { status })
const con = f => async req => {
  const sesion = requerirStaff(req)
  if (!sesion) return no('No autorizado', 401)
  try {
    return NextResponse.json({ ok: true, ...await f({ req, sesion, sb: supabaseConSesion(sesion), admin: sesion.rol === 'admin' }) })
  } catch (e) {
    if (e instanceof inv.Aviso) return no(e.message, e.status || 200)
    console.error('inventario', e)
    return no('No se pudo completar. Intenta otra vez.', 500)
  }
}
const aviso = (m, status) => Object.assign(new inv.Aviso(m), { status })
const soloAdmin = admin => { if (!admin) throw aviso('Solo un admin puede revisar las diferencias', 403) }
const entero = (v, min, max = 99999) => { if (!Number.isInteger(v) || v < min || v > max) throw aviso('Esa cantidad no es válida'); return v }

export const GET = con(async ({ req, sb, admin }) => {
  const q = new URL(req.url).searchParams
  if (q.get('pendientes')) { soloAdmin(admin); return { pendientes: await inv.porRevisar(sb) } }
  if (q.get('historial')) return { conteos: await inv.historial(sb, admin) }
  if (q.get('codigo')) return { producto: await inv.buscarCodigo(sb, q.get('codigo')) }
  if (q.get('id')) return q.get('revision') ? { malos: await inv.revision(sb, q.get('id'), admin) } : inv.conteo(sb, q.get('id'))
  return inv.secciones(sb, admin)
})

export const POST = con(async ({ req, sb, sesion }) => {
  const { categoria } = await req.json()
  if (!String(categoria || '').trim()) throw aviso('Falta la sección')
  return { id: await inv.empezar(sb, categoria, sesion.id) }
})

export const PATCH = con(async ({ req, sb, sesion, admin }) => {
  const b = await req.json()
  if (b.accion === 'resolver') {
    soloAdmin(admin)
    if (!b.detalle_id || typeof b.aprobar !== 'boolean') throw aviso('Faltan datos de la revisión')
    try { await inv.resolver(sb, b.detalle_id, b.aprobar, sesion.id) } catch (e) { throw aviso(/negativo|ya fue revisada/.test(e.message) ? e.message : 'No se pudo guardar. Recarga para ver cómo quedó.') }
    return {}
  }
  if (b.accion === 'recontar') return inv.recontar(sb, b.detalle_id, entero(b.cantidad, 0), sesion.id)
  const c = await inv.abierto(sb, b.id)
  if (b.accion === 'sumar') return { contado: await inv.sumar(sb, c, b.producto_id, entero(b.n, -99999), sesion.id) }
  if (b.accion === 'fijar') { await inv.fijar(sb, c, b.producto_id, entero(b.cantidad, 0), sesion.id); return {} }
  if (b.accion === 'nohay') { await inv.noHay(sb, c, Array.isArray(b.ids) ? b.ids : [], sesion.id); return {} }
  throw aviso('Acción desconocida')
})

export const PUT = con(async ({ req, sb, sesion, admin }) => {
  const { id, motivos } = await req.json()
  return inv.terminar(sb, await inv.abierto(sb, id), motivos, sesion.id, admin)
})
