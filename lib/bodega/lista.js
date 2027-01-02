// Paquetes Nogales: junta lo que avisan las tiendas por correo con lo que se
// escaneó en la bodega, y decide en qué pestaña va cada paquete.
// Sin base ni navegador: lo usan la API y la pantalla.
import { detectarPaqueteria, limpiarGuia } from './guias'

const RANGO = { confirmado: 1, listo_pickup: 2, enviado: 2, en_reparto: 3, entregado: 4, cancelado: 9 }
export const sinNumero = n => !n || /^sin número/.test(n)
const ZONA = 'America/Hermosillo'
export const diaDe = f => !f ? null : String(f).length === 10 ? f : new Date(f).toLocaleDateString('en-CA', { timeZone: ZONA })
const menor = l => l.filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0] || null

// Una guía es un solo paquete, aunque dos avisos de la tienda lo hayan
// guardado en dos renglones (con otro nombre de tienda o sin número).
function juntarGuia(filas) {
  const orden = [...filas].sort((a, b) => sinNumero(a.numero_pedido) - sinNumero(b.numero_pedido) || (a.tienda === 'Otra') - (b.tienda === 'Otra') || (RANGO[b.estado] || 0) - (RANGO[a.estado] || 0))
  const p = orden[0]
  const reales = new Map(orden.filter(f => !sinNumero(f.numero_pedido)).map(f => [f.numero_pedido, f]))
  const varios = [...reales.values()]
  const mano = orden.find(f => f.recibido_en)
  return {
    id: p.id, ids: orden.map(f => f.id),
    tienda: p.tienda, guia: p.guia || '',
    numeros: [...reales.keys()],
    paqueteria: p.guia ? detectarPaqueteria(p.guia) || p.paqueteria : null,
    estado: orden.reduce((e, f) => ((RANGO[f.estado] || 0) > (RANGO[e] || 0) ? f.estado : e), p.estado),
    productos: varios.length > 1 ? varios.flatMap(f => f.productos || []) : orden.map(f => f.productos || []).sort((a, b) => b.length - a.length)[0],
    total: varios.length > 1 ? varios.reduce((s, f) => s + (Number(f.total_usd) || 0), 0) : Math.max(0, ...orden.map(f => Number(f.total_usd) || 0)),
    comprado: diaDe(menor(orden.map(f => f.primer_correo))),
    llega: diaDe(orden.map(f => f.fecha_estimada).find(Boolean)),
    entregado: diaDe(menor(orden.map(f => f.entregado_en))),
    aviso: diaDe(orden.map(f => f.ultimo_correo).filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0]),
    descartado: orden.every(f => f.descartado_en),
    mano: mano ? { en: mano.recibido_en, quien: mano.recibido_por_nombre, danado: !!mano.recibido_danado, nota: mano.recibido_danado } : null,
    paquete_id: orden.map(f => f.paquete_id).find(Boolean) || null,
  }
}

const escaneo = (s, ligado) => ({ id: s.id, en: s.recibido_en, quien: s.recibido_por_nombre, danado: !!s.danado, nota: s.notas, fotos: s.fotos_url || [], escaneado: true, ligado })

export function suelto(s) {
  return {
    id: s.id, ids: [], suelto: true, tienda: s.tienda || s.paqueteria || 'Otra', tipo: s.tipo, guia: s.numero_guia || '', numeros: [], productos: [], total: 0,
    paqueteria: s.paqueteria, recibido: escaneo(s),
  }
}

// pedidos: renglones de pedidos_en_linea · escaneos: renglones de paquetes_recibidos
export function armarPaquetes(pedidos, escaneos) {
  const grupos = new Map()
  for (const p of pedidos) { const k = p.guia ? limpiarGuia(p.guia) : p.id; grupos.set(k, [...(grupos.get(k) || []), p]) }
  const porGuia = new Map(escaneos.filter(s => s.numero_guia).map(s => [limpiarGuia(s.numero_guia), s]))
  const porId = new Map(escaneos.map(s => [s.id, s]))
  const usados = new Set()
  const paquetes = [...grupos.entries()].map(([k, filas]) => {
    const x = juntarGuia(filas)
    const directo = x.guia && porGuia.get(k), s = directo || porId.get(x.paquete_id)
    if (s) usados.add(s.id)
    return { ...x, recibido: s ? escaneo(s, !directo) : x.mano }
  })
  return [...paquetes, ...escaneos.filter(s => !usados.has(s.id)).map(suelto)]
}

// ── Pestañas ────────────────────────────────────────────────────────────
export const grupo = x => x.recibido ? 'bod' : x.estado === 'cancelado' || x.descartado ? 'fuera' : x.estado === 'entregado' ? 'bus' : x.estado === 'listo_pickup' ? 'rec' : 'lle'
const medio = f => new Date(`${f}T12:00:00`)
export const diasDesde = (f, hoy) => f ? Math.round((medio(hoy) - medio(f)) / 86400000) : 0
export const tarde = (x, hoy) => grupo(x) === 'lle' && !!x.llega && x.llega < hoy
export const seEntrego = x => x.entregado || x.aviso
const clave = x => x.recibido ? String(x.recibido.en) : seFecha(x) || '9999'
const seFecha = x => x.estado === 'entregado' ? seEntrego(x) : x.estado === 'listo_pickup' ? x.aviso : x.llega
// Lo pendiente, del más viejo al más nuevo; lo de bodega, lo último primero.
export const ordenar = l => [...l].sort((a, b) => a.recibido && b.recibido ? new Date(b.recibido.en) - new Date(a.recibido.en) : String(clave(a)).localeCompare(String(clave(b))))
export const viejos = (l, hoy) => l.filter(x => grupo(x) === 'bus' && diasDesde(seEntrego(x), hoy) > 7)

const limpio = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export function coincide(x, q) {
  const texto = limpio([x.tienda, x.paqueteria, ...x.numeros, ...x.productos.map(p => p.nombre)].join(' '))
  const g = limpiarGuia(q)
  return limpio(q).split(/\s+/).filter(Boolean).every(p => texto.includes(p)) || (g.length >= 4 && (x.guia.includes(g) || x.numeros.some(n => n.replace(/\W/g, '').includes(g))))
}

export function avance(l, hoy) {
  const debian = l.filter(x => !x.suelto && (grupo(x) === 'bod' || grupo(x) === 'bus' || (grupo(x) === 'lle' && x.llega && x.llega <= hoy)))
  // Un pedido en dos paquetes trae el total completo en los dos: se cuenta una vez.
  const pedidos = new Map(l.filter(x => ['bus', 'lle', 'rec'].includes(grupo(x))).map(x => [x.numeros.length ? `${x.tienda} ${x.numeros.join()}` : x.id, x.total]))
  return { total: debian.length, ya: debian.filter(x => x.recibido).length, dolares: [...pedidos.values()].reduce((a, b) => a + b, 0) }
}

// ── Textos ──────────────────────────────────────────────────────────────
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
export const corta = f => f ? `${medio(f).getDate()} ${MES[medio(f).getMonth()]}` : ''
export const elDia = (f, hoy) => f === hoy ? 'hoy' : `el ${DIA[medio(f).getDay()]} ${corta(f)}`
export const horaDe = iso => new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: ZONA }).replace(/\s?([ap])\.\s?m\./, ' $1m')
export const contenido = x => x.productos.length ? x.productos.map(p => p.nombre).join(', ') : x.tipo === 'pickup' ? 'Se recogió en la tienda, sin guía' : x.tipo === 'delivery' ? 'Llegó en bolsa, sin guía' : x.suelto ? 'No sabemos de qué pedido es' : 'El correo no trae los artículos'

// Renglón de la lista: [tono, texto]
export function estadoCorto(x, hoy) {
  if (x.recibido) return [x.recibido.danado ? 'ro' : 'ok', `${x.recibido.danado ? 'Llegó dañado' : 'Llegó'} ${elDia(diaDe(x.recibido.en), hoy)}`]
  if (x.estado === 'cancelado') return ['', 'La tienda lo canceló']
  if (x.descartado) return ['', 'No va a llegar']
  if (x.estado === 'entregado') { const d = diasDesde(seEntrego(x), hoy); return [d > 7 ? 'ro' : 'am', d < 1 ? 'Entregado hoy' : `Entregado hace ${plural(d, 'día', 'días')}`] }
  if (x.estado === 'listo_pickup') return [diasDesde(x.aviso, hoy) > 5 ? 'ro' : '', `Listo desde ${elDia(x.aviso, hoy)}`]
  if (tarde(x, hoy)) return ['ro', `Debió llegar ${elDia(x.llega, hoy)}`]
  return [x.llega === hoy ? 'az' : '', x.llega ? `Llega ${elDia(x.llega, hoy)}` : 'Sin fecha de llegada']
}

const propio = n => String(n || '').trim().toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())
export function frase(x, hoy) {
  const r = x.recibido
  if (r) {
    const d = elDia(diaDe(r.en), hoy), quien = propio(r.quien) || 'Alguien'
    return `${r.escaneado ? `${quien} lo registró ${d}, ${horaDe(r.en)}.` : `${quien} lo marcó a mano ${d}.`}${r.danado ? ' Llegó dañado.' : ''}${r.nota ? ` ${r.nota.replace(/[.\s]*$/, '.')}` : ''}`
  }
  if (x.estado === 'cancelado') return 'La tienda canceló este pedido.'
  if (x.descartado) return 'Lo marcaste como que no va a llegar.'
  if (x.estado === 'entregado') return `La tienda dice que lo entregó ${elDia(seEntrego(x), hoy)}, pero nadie lo ha escaneado en la bodega.`
  if (x.estado === 'listo_pickup') return `Está listo para recogerse en ${x.tienda} desde ${elDia(x.aviso, hoy)}.`
  if (tarde(x, hoy)) return `Debió llegar ${elDia(x.llega, hoy)} y la tienda no ha avisado nada más.`
  const llega = x.llega ? ` Llega ${elDia(x.llega, hoy)}.` : ''
  return x.estado === 'confirmado' ? `La tienda confirmó el pedido.${llega}` : `Viene en camino.${llega}`
}

// Los cuatro pasos: [nombre, fecha, 'si' | 'aqui' | 'no']
export function pasos(x) {
  const pic = x.estado === 'listo_pickup'
  const k = x.recibido ? 4 : { confirmado: 1, listo_pickup: 2, enviado: 2, en_reparto: 2, entregado: 3 }[x.estado] || 1
  return [['Comprado', x.comprado], [pic ? 'Listo en tienda' : 'Enviado', pic ? x.aviso : null], [pic ? 'Recogido' : 'Entregado', x.entregado], ['En bodega', diaDe(x.recibido?.en)]]
    .map(([n, f], i) => [n, f, i < k ? 'si' : i === k ? 'aqui' : 'no'])
}

export function recado(x, hoy, nombre) {
  const pic = x.estado === 'listo_pickup'
  const sabe = x.estado === 'entregado' ? `La tienda dice que lo entregó ${elDia(seEntrego(x), hoy)}.` : pic ? `Está listo para recoger desde ${elDia(x.aviso, hoy)}.` : x.llega ? `Debió llegar ${elDia(x.llega, hoy)}.` : ''
  return [`Hola${nombre ? ` ${nombre}` : ''}, ${pic ? '¿ya recogiste este pedido?' : '¿me ayudas a buscar este paquete?'}`,
    `${x.tienda}${x.numeros.length ? `, pedido ${x.numeros.join(' y ')}` : ''}${x.guia ? `, guía de ${x.paqueteria || 'paquetería'} terminada en ${x.guia.slice(-5)}` : ''}.`, sabe,
    pic ? 'Cuando lo tengas, regístralo por favor.' : 'Si lo encuentras, escanéalo por favor.'].filter(Boolean).join(' ')
}

export function rastreo(x) {
  const g = encodeURIComponent(x.guia)
  return { UPS: `https://www.ups.com/track?tracknum=${g}`, FedEx: `https://www.fedex.com/fedextrack/?trknbr=${g}`, USPS: `https://tools.usps.com/go/TrackConfirmAction?tLabels=${g}` }[x.paqueteria]
    || `https://www.google.com/search?q=${encodeURIComponent(`${x.paqueteria || ''} tracking ${x.guia}`.trim())}`
}
