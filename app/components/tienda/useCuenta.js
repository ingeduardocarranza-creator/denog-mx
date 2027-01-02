'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { faltaDeEntrega, sumaArticulos, pagadoDeEntrega, saldoMercadito, saldoApartados, CONFIRMADOS, POR_CONFIRMAR } from '../../../lib/cliente/cuenta'

const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const pedir = (u) => fetch(u).then(async (r) => { const d = await r.json().catch(() => ({})); return { ...d, _estado: r.status } }).catch(() => ({ ok: false }))

// Todo lo de la cuenta del cliente ya ordenado, igual para Inicio, Mi cuenta y
// Domicilio: así las tres dicen siempre la misma cantidad.
export function useCuenta() {
  const router = useRouter()
  const [crudo, setCrudo] = useState(null)
  const [vez, setVez] = useState(0)

  useEffect(() => {
    let vivo = true
    let c = null
    try { c = JSON.parse(localStorage.getItem('cliente')) } catch { /* dato dañado */ }
    if (!c?.id) { router.replace('/'); return }
    Promise.all([pedir(`/api/cliente/pedidos?cliente_id=${c.id}`), pedir(`/api/cliente/mercadito?cliente_id=${c.id}`), pedir(`/api/domicilios/listar?cliente_id=${c.id}`)]).then(([p, m, d]) => {
      if (!vivo) return
      // La sesión se venció: a entrar otra vez, no una cuenta en ceros.
      if (p._estado === 401) { localStorage.removeItem('cliente'); router.replace('/'); return }
      setCrudo({ c, p, m, d })
    })
    const otra = () => setVez((v) => v + 1)
    window.addEventListener('denog-pedido', otra)
    return () => { vivo = false; window.removeEventListener('denog-pedido', otra) }
  }, [router, vez])

  const cuenta = useMemo(() => (crudo ? ordenar(crudo) : null), [crudo])
  return { cuenta, recargar: () => setVez((v) => v + 1) }
}

function ordenar({ c, p, m, d }) {
  const pagos = p.pagos || []
  const pedidos = p.pedidos || []
  const hoy = hoyIso()

  const mapa = new Map()
  const grupo = (x) => {
    const k = x.entrega_id || x.entregas?.fecha_entrega || 'sin'
    if (!mapa.has(k)) mapa.set(k, { k, entrega_id: x.entrega_id, fecha: x.entregas?.fecha_entrega || '', estado: x.entregas?.estado || 'futura', items: [], pendientes: [], cancelados: [] })
    return mapa.get(k)
  }
  pedidos.forEach((x) => grupo(x).items.push(x))
  const recibidas = [...mapa.values()].filter((e) => e.items.every((x) => x.estado?.toLowerCase() === 'entregado'))
  recibidas.forEach((e) => mapa.delete(e.k))
  ;(p.sin_llegar || []).forEach((x) => grupo(x)[x.tipo === 'pendiente' ? 'pendientes' : 'cancelados'].push(x))

  const entregas = [...mapa.values()].sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9')).map((e) => ({
    ...e,
    // Lo que ya se llevó sigue contando en la suma (sus pagos lo cubren), pero no se ofrece para recoger.
    porRecoger: e.items.filter((x) => x.estado?.toLowerCase() !== 'entregado'),
    // Ya está en la tienda, o su fecha ya pasó.
    lista: e.items.length > 0 && (e.estado === 'en_tienda' || (!!e.fecha && e.fecha < hoy)),
    total: sumaArticulos(e.items), pagado: pagadoDeEntrega(pagos, e.entrega_id), falta: faltaDeEntrega(e.items, pagos, e.entrega_id),
  }))

  const mercadito = m.ok ? m.pedidos || [] : []
  const confirmados = mercadito.filter((x) => CONFIRMADOS.includes(x.estado))
  const porConfirmar = mercadito.filter((x) => POR_CONFIRMAR.includes(x.estado))
  // Lo que pidió y ya se había vendido en la tienda. Se enseña unos días.
  const sinAlcanzar = mercadito.filter((x) => x.faltantes?.length && Date.now() - new Date(x.confirmado_en).getTime() < 4 * 86400000)
  const apartados = p.apartados || []
  const saldoMk = confirmados.reduce((s, x) => s + saldoMercadito(x), 0)
  const saldoAp = saldoApartados(apartados)

  const historial = [
    ...recibidas.map((e) => ({ k: 'e' + e.k, fecha: e.fecha, titulo: null, total: sumaArticulos(e.items), pagado: pagadoDeEntrega(pagos, e.entrega_id), items: e.items.map((x) => ({ nombre: x.descripcion, cantidad: x.cantidad, precio: x.precio_venta, fragil: x.apartado_fragil, foto: x.imagen_url_firmada })) })),
    ...mercadito.filter((x) => x.estado === 'entregado').map((x) => ({ k: 'm' + x.id, fecha: (x.actualizado_en || x.creado_en || '').slice(0, 10), titulo: `Mercadito ${x.folio || ''}`.trim(), pagado: x.pagado, total: (x.items || []).reduce((s, i) => s + (Number(i.precio_unitario) || 0) * (Number(i.cantidad) || 0), 0), items: (x.items || []).map((i) => ({ id: i.producto_id, nombre: i.nombre, cantidad: i.cantidad, precio: (i.precio_unitario || 0) * (i.cantidad || 1), foto: i.imagen_url })) })),
  ].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))

  const domicilios = d.ok ? d.domicilios || [] : []
  return {
    ok: !!p.ok && !!m.ok, cliente: c, codigo: p.codigo || null, bancos: p.cuentas_banco || [], pedidos, pagos, entregas, confirmados, porConfirmar, sinAlcanzar, apartados, saldoMk, saldoAp, historial, domicilios,
    activos: domicilios.filter((x) => ['pendiente', 'confirmado', 'en_camino'].includes(x.estado)),
    hoy: entregas.filter((e) => e.lista).reduce((s, e) => s + e.falta, 0) + saldoMk + saldoAp,
    luego: entregas.filter((e) => !e.lista).reduce((s, e) => s + e.falta, 0),
  }
}
