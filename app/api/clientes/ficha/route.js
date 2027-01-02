import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { esDueno, requerirAdmin } from '@/lib/auth/session'
import { FUERA, puntualidad } from '@/lib/clientes/grupos'
import { hoyHermosillo } from '@/lib/cobranza/calcular'
import { netoDeGrupo } from '@/lib/estadosCuenta/dibujar'
import { saldoApartado } from '@/lib/pos/apartadosUtils'
import { traerTodo } from '@/lib/traerTodo'
import { urlsFirmadas } from '@/lib/whatsapp/media'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

const lee = async q => { const { data, error } = await q; if (error) throw new Error(error.message); return data || [] }

// Lo que la lista no trae: qué tiene en la tienda, cuánto debe, si paga a
// tiempo y sus direcciones. El saldo usa netoDeGrupo, la misma fórmula del
// estado de cuenta y de Cobranza.
export async function GET(req) {
  const sesion = requerirAdmin(req)
  if (!sesion) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ ok: false, mensaje: 'Falta el cliente' }, { status: 400 })
  try {
    const [cliente, pedidos, pagos, entregas, direcciones, apartados] = await Promise.all([
      lee(supabase.from('clientes').select('id, creado_en').eq('id', id)),
      traerTodo((a, b) => supabase.from('pedidos').select('id, entrega_id, descripcion, cantidad, precio_venta, estado, imagen_url')
        .eq('cliente_id', id).eq('pendiente_aprobacion', false).order('creado_en').order('id').range(a, b)),
      traerTodo((a, b) => supabase.from('pagos').select('entrega_id, apartado_id, monto, tipo, creado_en')
        .eq('cliente_id', id).not('tipo', 'in', '("Envío","Envío Foráneo")').order('creado_en').order('id').range(a, b)),
      lee(supabase.from('entregas').select('id, fecha_entrega, fecha_limite, estado')),
      lee(supabase.from('direcciones_clientes').select('id, alias, direccion, colonia').eq('cliente_id', id).order('creado_en', { ascending: false })),
      lee(supabase.from('apartados_tienda').select('id, cantidad, precio_unitario').eq('cliente_id', id).eq('estado', 'apartado')),
    ])
    if (!cliente[0]) return NextResponse.json({ ok: false, mensaje: 'Ese cliente ya no existe' }, { status: 404 })

    const vivos = pedidos.filter(p => !FUERA.includes(p.estado))
    const grupos = entregas.filter(e => e.estado === 'en_tienda').map(e => {
      const g = { pedidos: vivos.filter(p => p.entrega_id === e.id), pagos: pagos.filter(p => p.entrega_id === e.id && !p.apartado_id) }
      return { ...g, limite: e.fecha_limite, saldo: netoDeGrupo(g).neto }
    }).filter(g => g.pedidos.length)

    const enTienda = grupos.flatMap(g => g.pedidos).filter(p => p.estado !== 'Entregado')
    const futuras = new Map(entregas.filter(e => e.estado === 'futura').map(e => [e.id, e.fecha_entrega]))
    const camino = vivos.filter(p => futuras.has(p.entrega_id) && p.estado !== 'Entregado')
    const firmadas = await urlsFirmadas(supabase, enTienda.map(p => p.imagen_url), 3600)
    const piezas = l => l.reduce((s, x) => s + (Number(x.cantidad) || 1), 0)

    return NextResponse.json({
      ok: true,
      creado_en: cliente[0].creado_en,
      puede_ver_clave: esDueno(sesion),
      direcciones,
      tienda: {
        piezas: piezas(enTienda),
        debe: Math.round(grupos.reduce((s, g) => s + g.saldo, 0) * 100) / 100,
        items: enTienda.map(p => ({ id: p.id, nombre: p.descripcion || 'Artículo', cantidad: p.cantidad || 1, foto: !p.imagen_url ? null : p.imagen_url.startsWith('http') ? p.imagen_url : firmadas[p.imagen_url] || null })),
      },
      camino: camino.length ? { piezas: piezas(camino), fecha: camino.map(p => futuras.get(p.entrega_id)).filter(Boolean).sort()[0] || null } : null,
      apartados: apartados.length ? { piezas: piezas(apartados), debe: apartados.reduce((s, a) => s + saldoApartado(a, pagos), 0) } : null,
      puntual: puntualidad(grupos, hoyHermosillo()),
    })
  } catch (e) {
    console.error('[clientes/ficha] error:', e.message)
    return NextResponse.json({ ok: false, mensaje: 'No se pudo leer su ficha. Intenta otra vez.' }, { status: 500 })
  }
}
