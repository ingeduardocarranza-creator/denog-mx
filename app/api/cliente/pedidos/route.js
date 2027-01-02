import { cuentasParaTransferir } from '@/lib/cliente/cuentasBanco'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requerirDuenoOStaff } from '@/lib/auth/session'
import { urlsFirmadas } from '@/lib/whatsapp/media'
import { totalApartado, anticipadoApartado, saldoApartado } from '@/lib/pos/apartadosUtils'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const cliente_id = searchParams.get('cliente_id')
  if (!requerirDuenoOStaff(req, cliente_id)) return NextResponse.json({ ok: false, mensaje: 'No autorizado' }, { status: 401 })

  const { data, error } = await supabase
    .from('pedidos')
    .select('*, entregas(fecha_entrega, estado)')
    .eq('cliente_id', cliente_id)
    // Un pedido con pendiente_aprobacion=true es un borrador que armó la IA desde
    // WhatsApp (y 'descartado' es un borrador rechazado): no es mercancía real.
    // Mismo criterio que lib/estadosCuenta/datosServidor.js.
    .eq('pendiente_aprobacion', false)
    .not('estado', 'in', '("Cancelado","no_llego","pendiente","descartado")')

  if (error) return NextResponse.json({ ok: false, mensaje: error.message })

  // Mismo criterio que /api/reportes/pedidos: la foto de un pedido que llegó
  // por WhatsApp es una ruta dentro del bucket privado 'whatsapp-media', no
  // una URL usable directo en <img>. Se manda convertida en un campo aparte
  // (imagen_url_firmada) — imagen_url sigue siendo la ruta permanente.
  const filas = data || []
  const firmadas = await urlsFirmadas(supabase, filas.map(p => p.imagen_url), 3600)
  const pedidos = filas.map(p => ({
    ...p,
    imagen_url_firmada: !p.imagen_url ? null
      : p.imagen_url.startsWith('http') ? p.imagen_url
      : (firmadas[p.imagen_url] || null),
  }))

  // Artículos que NO se cobran pero el cliente debe saber: 'pendiente' (aún no llegan)
  // y 'no_llego' / 'Cancelado' (la tienda los canceló). Los cancelados solo se muestran
  // si son recientes (60 días) para no llenar la pantalla con historia vieja.
  const { data: sl } = await supabase
    .from('pedidos')
    .select('id, entrega_id, descripcion, cantidad, precio_venta, estado, imagen_url, entregas(fecha_entrega, estado)')
    .eq('cliente_id', cliente_id)
    .eq('pendiente_aprobacion', false)
    .in('estado', ['pendiente', 'no_llego', 'Cancelado'])
  const limite = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10)
  const slFiltradas = (sl || []).filter(p => p.estado === 'pendiente' || (p.entregas?.fecha_entrega || '') >= limite)
  const firmadasSl = await urlsFirmadas(supabase, slFiltradas.map(p => p.imagen_url), 3600)
  const sin_llegar = slFiltradas.map(p => ({
    ...p,
    tipo: p.estado === 'pendiente' ? 'pendiente' : 'cancelado',
    imagen_url_firmada: !p.imagen_url ? null : p.imagen_url.startsWith('http') ? p.imagen_url : (firmadasSl[p.imagen_url] || null),
  }))

  // Traer domicilios entregados del cliente
  const { data: domicilios } = await supabase
    .from('domicilios')
    .select('entrega_ids, costo_envio, estado')
    .eq('cliente_id', cliente_id)
    .eq('estado', 'entregado')

  // Todo lo que ya abonó, no solo los anticipos, y lo que tiene apartado en la
  // tienda. Ver lib/cliente/cuenta.js.
  const [pagosRes, apartadosRes, perfilRes] = await Promise.all([
    supabase
      .from('pagos')
      .select('id, entrega_id, apartado_id, monto, metodo, tipo, creado_en')
      .eq('cliente_id', cliente_id)
      .not('tipo', 'in', '("Envío","Envío Foráneo")'),
    supabase
      .from('apartados_tienda')
      .select('id, domicilio_id, producto_id, nombre_producto, cantidad, precio_unitario, creado_en, productos_tienda!apartados_tienda_producto_id_fkey(imagen_url)')
      .eq('cliente_id', cliente_id)
      .eq('estado', 'apartado')
      .order('creado_en', { ascending: true }),
    // El código que lee la tienda para encontrar su cuenta.
    supabase.from('clientes').select('codigo_recoleccion').eq('id', cliente_id).maybeSingle(),
  ])
  // Sin los pagos la cuenta saldría inflada: mejor avisar que enseñar mal.
  if (pagosRes.error) return NextResponse.json({ ok: false, mensaje: pagosRes.error.message })
  const todosPagos = pagosRes.data || []
  const apartados = (apartadosRes.data || []).map(a => ({
    id: a.id,
    producto_id: a.producto_id,
    domicilio_id: a.domicilio_id || null,
    nombre: a.nombre_producto,
    cantidad: Number(a.cantidad) || 1,
    creado_en: a.creado_en,
    imagen_url: a.productos_tienda?.imagen_url || null,
    total: totalApartado(a),
    pagado: anticipadoApartado(a, todosPagos),
    saldo: saldoApartado(a, todosPagos),
  }))
  const pagos = todosPagos.filter(p => p.entrega_id && !p.apartado_id).map(({ apartado_id, ...p }) => p)

  return NextResponse.json({ ok: true, pedidos, domicilios: domicilios || [], sin_llegar, pagos, apartados, cuentas_banco: cuentasParaTransferir(), codigo: perfilRes.data?.codigo_recoleccion || null })
}
