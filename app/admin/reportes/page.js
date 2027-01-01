'use client'
// Reportes: cinco pestañas y cada una contesta una pregunta.
//   Resumen   ¿cuánto entró y de dónde?
//   Tienda    ¿qué se vendió en el mostrador?
//   Pedidos   ¿qué entró por encargos, anticipos y envíos?
//   Entregas  ¿cómo le fue a una entrega completa y quién debe?
//   Control   ¿falta dinero o hay algo raro?
// El periodo manda en todas menos en Entregas. Abre en hoy. Las partes viven en
// app/components/reportes/ y las cuentas en lib/reportes/.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/reportes/reportes.css'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Download } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Espera } from '@/app/components/caja/Piezas'
import { hoyLocal, useAvisos } from '@/app/components/pedidos/Piezas'
import { Periodo } from '@/app/components/reportes/Piezas'
import Resumen from '@/app/components/reportes/Resumen'
import Tienda from '@/app/components/reportes/Tienda'
import Pedidos from '@/app/components/reportes/Pedidos'
import Entregas from '@/app/components/reportes/Entregas'
import Control from '@/app/components/reportes/Control'
import { correrDias, mover, periodo } from '@/lib/reportes/periodo'
import { descargar, hojasEntrega, hojasPeriodo } from '@/lib/reportes/excel'

const PESTANAS = [['res', 'Resumen'], ['tie', 'Tienda'], ['ped', 'Pedidos'], ['ent', 'Entregas'], ['con', 'Control']]
const pedir = (url, resto) => fetch(url, resto).then(r => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta de nuevo.' }))
const horaLocal = () => new Date().toTimeString().slice(0, 8)

// Se arma hasta estar en el navegador: el servidor no sabe qué día es aquí.
const nada = () => () => {}
export default function AdminReportes() {
  const listo = useSyncExternalStore(nada, () => true, () => false)
  return listo ? <Reportes /> : <main className="pv ct cj rp" />
}

function Reportes() {
  // Entregas abre una en particular con /admin/reportes#entrega=<id>.
  const [pedida] = useState(() => /^#entrega=([\w-]+)$/.exec(window.location.hash)?.[1] || '')
  const [tab, setTab] = useState(pedida ? 'ent' : 'res')
  const [hoy, setHoy] = useState(hoyLocal)
  const [modo, setModo] = useState('dia')
  const [fecha, setFecha] = useState(hoyLocal)
  const [fechas, setFechas] = useState(() => [correrDias(hoyLocal(), -13), hoyLocal()])
  const [hora, setHora] = useState(horaLocal)
  const [general, setGeneral] = useState(null)
  const [historia, setHistoria] = useState(null)
  const [entregas, setEntregas] = useState([])
  const [elegida, setElegida] = useState(pedida)
  const [entrega, setEntrega] = useState(null)
  const [bajando, setBajando] = useState(false)
  const { avisar, mensajes } = useAvisos()
  const turno = useRef(0), turnoEntrega = useRef(0)

  const p = useMemo(() => periodo({ modo, fecha, a: fechas[0], z: fechas[1], hoy, hora }), [modo, fecha, fechas, hoy, hora])
  const url = useMemo(() => `/api/reportes/general?${new URLSearchParams({
    desde: p.desde, hasta: p.hasta, verDesde: p.ver[0], verHasta: p.ver[1], ...(p.antes && { antesDesde: p.antes.desde, antesHasta: p.antes.hasta }),
  })}`, [p])
  // Si se cambia rápido de fecha, solo vale la última respuesta.
  const cargar = useCallback(async () => {
    const n = ++turno.current
    const d = await pedir(url)
    if (n === turno.current) setGeneral({ ...d, url })
  }, [url])
  // Al entrar a Entregas sin elegir ninguna se abre la más reciente.
  const id = elegida || (historia?.ok ? historia.entregas[0]?.id : '') || ''
  const cargarEntrega = useCallback(async () => {
    const n = ++turnoEntrega.current
    const [a, b] = await Promise.all([pedir(`/api/reportes/pedidos?entrega_id=${id}&fotos=no`), pedir(`/api/reportes/pagos?entrega_id=${id}`)])
    if (n === turnoEntrega.current) setEntrega({ id, ok: a.ok && b.ok, mensaje: a.ok ? b.mensaje : a.mensaje, pedidos: a.pedidos, pagos: b.pagos })
  }, [id])

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { pedir(`/api/reportes/historia?hoy=${hoy}`).then(setHistoria) }, [hoy])
  useEffect(() => {
    pedir('/api/entregas').then(d => { if (d.ok) setEntregas([...(d.entregas || [])].sort((a, b) => String(b.fecha_entrega).localeCompare(String(a.fecha_entrega)))) })
  }, [])
  useEffect(() => { if (tab === 'ent' && id) cargarEntrega() }, [tab, id, cargarEntrega])
  useEffect(() => {
    document.querySelector('.rp .pv-tab[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [tab])
  // Al volver a la pantalla se actualiza; si ya es otro día, pasa a hoy.
  useEffect(() => {
    const volver = () => {
      if (document.hidden) return
      const h = hoyLocal()
      setHora(horaLocal())
      if (h !== hoy) { setHoy(h); if (fecha === hoy) setFecha(h) } else if (modo !== 'dia' || fecha !== hoy) cargar()
    }
    document.addEventListener('visibilitychange', volver)
    return () => document.removeEventListener('visibilitychange', volver)
  }, [hoy, fecha, modo, cargar])

  const ir = (t, entregaId) => { if (entregaId) setElegida(entregaId); setTab(t); window.scrollTo(0, 0) }
  const verDia = f => { setModo('dia'); setFecha(f) }
  const verMes = f => { setModo('mes'); setFecha(f < hoy ? f : hoy) }

  const guardarCosto = async (ventaId, costo) => {
    let yo = null
    try { yo = JSON.parse(localStorage.getItem('cliente') || 'null')?.id || null } catch {}
    const d = await pedir('/api/reportes/ventas-tienda', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: ventaId, costo_unitario: costo, conciliado_por: yo }) })
    if (!d.ok) { avisar(d.mensaje || 'No se pudo guardar el costo', true); return }
    avisar('Costo guardado')
    await cargar()
  }

  const g = general?.ok && general.url === url ? general : null
  const datos = entrega?.ok && entrega.id === id ? entrega : null
  const bajar = async () => {
    setBajando(true)
    try {
      if (tab === 'ent') await descargar(hojasEntrega(datos), `Denog_Entrega_${entregas.find(e => e.id === id)?.fecha_entrega || ''}`)
      else {
        const d = await pedir(`/api/reportes/pagos?desde=${p.desde}&hasta=${p.hasta}`)
        if (!d.ok) throw new Error(d.mensaje)
        await descargar(hojasPeriodo(g, d.pagos), `Denog_Reporte_${p.desde}${p.hasta === p.desde ? '' : `_a_${p.hasta}`}`)
      }
    } catch (e) { avisar(`No se pudo armar el Excel. ${e.message}`, true) }
    setBajando(false)
  }

  return (
    <main className="pv ct cj rp">
      <div className="pv-marco">
        <Encabezado seccion="Reportes" pestanas={PESTANAS} tab={tab} onTab={setTab} cuenta={{}}>
          <button type="button" className="pv-claro" disabled={bajando || !(tab === 'ent' ? datos : g)} onClick={bajar}><Download size={20} aria-hidden /> Excel</button>
        </Encabezado>
        {tab === 'ent'
          ? <Entregas historia={historia} entregas={entregas} id={id} datos={datos} error={entrega?.id === id && !entrega.ok && (entrega.mensaje || 'No se pudo leer la entrega')} onElegir={setElegida} onReintentar={cargarEntrega} />
          : (
            <>
              <Periodo modo={modo} fecha={fecha} a={fechas[0]} z={fechas[1]} hoy={hoy} p={p} onModo={setModo} onFecha={setFecha} onRango={(a, z) => setFechas([a, z])} onMover={n => setFecha(mover(modo, fecha, n, hoy))} />
              {!g ? <Espera texto="Cargando el reporte…" error={general?.url === url && (general.mensaje || 'No se pudo armar el reporte')} onReintentar={cargar} />
                : tab === 'res' ? <Resumen g={g} p={p} modo={modo} hoy={hoy} historia={historia} onIr={ir} onDia={verDia} onMes={verMes} />
                : tab === 'tie' ? <Tienda key={url} g={g} hoy={hoy} onCosto={guardarCosto} />
                : tab === 'ped' ? <Pedidos key={url} g={g} hoy={hoy} />
                : <Control g={g} p={p} />}
            </>
          )}
      </div>
      {mensajes}
    </main>
  )
}
