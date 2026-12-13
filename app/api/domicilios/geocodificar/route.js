import { NextResponse } from 'next/server'
import { requerirSesion } from '@/lib/auth/session'
import { geocodificar } from '@/lib/domicilios/geocodificar'

// POST { direccion, colonia, codigo_postal, entre_calles } -> { lat, lng, preciso }
// Ubica una dirección escrita a mano para mostrarla en el mapa y que la
// persona confirme el punto exacto (ver ConfirmarPunto.jsx).
export async function POST(req) {
  if (!requerirSesion(req)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  try {
    const { direccion, colonia, codigo_postal, entre_calles } = await req.json()
    if (!direccion?.trim()) return NextResponse.json({ ok: false, mensaje: 'Falta la dirección' })
    const g = await geocodificar({ direccion, colonia, entre_calles, codigo_postal })
    if (!g) return NextResponse.json({ ok: true, lat: null, lng: null, preciso: false })
    return NextResponse.json({ ok: true, lat: g.lat, lng: g.lng, preciso: !!g.preciso })
  } catch {
    return NextResponse.json({ ok: false, mensaje: 'No se pudo ubicar la dirección' })
  }
}
