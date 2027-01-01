'use client'
// Caja: cuánto debe haber, cuánto se puede retirar, qué falta atender y a dónde
// se fue el efectivo del mes. Solo lee y registra retiros; abrir turno y hacer
// corte siguen en /pos/caja. Las partes viven en app/components/caja/.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { HandCoins, Lock, LockOpen } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { hoyLocal, useAvisos } from '@/app/components/pedidos/Piezas'
import { Fecha, nombreCorto } from '@/app/components/caja/Piezas'
import ElDia from '@/app/components/caja/ElDia'
import ElMes from '@/app/components/caja/ElMes'
import SacarDinero from '@/app/components/caja/SacarDinero'

const pedir = (url, cuerpo) => fetch(url, cuerpo && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(r => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta de nuevo.' }))

// Se arma hasta estar en el navegador: el servidor no sabe qué día es aquí.
const nada = () => () => {}
export default function AdminCaja() {
  const listo = useSyncExternalStore(nada, () => true, () => false)
  return listo ? <Caja /> : <main className="pv ct cj" />
}

function Caja() {
  // Reportes abre un mes con /admin/caja#mes=2026-12.
  const [pedido] = useState(() => /^#mes=(\d{4}-\d{2})$/.exec(window.location.hash)?.[1])
  const [tab, setTab] = useState(pedido ? 'mes' : 'dia')
  const [hoy, setHoy] = useState(hoyLocal)
  const [fecha, setFecha] = useState(hoyLocal)
  const [mes, setMes] = useState(() => pedido || hoyLocal().slice(0, 7))
  const [panel, setPanel] = useState(null)
  const [delMes, setDelMes] = useState(null)
  const [sacar, setSacar] = useState(null) // null o el monto con que abre
  const [ocupado, setOcupado] = useState(null)
  const { avisar, mensajes } = useAvisos()
  // Si se cambia rápido de día, solo vale la última respuesta.
  const turnoDia = useRef(0)
  const turnoMes = useRef(0)

  const cargar = useCallback(async () => {
    const n = ++turnoDia.current
    const d = await pedir(`/api/caja/panel?fecha=${fecha}`)
    if (n === turnoDia.current) setPanel({ ...d, fecha })
  }, [fecha])
  const cargarMes = useCallback(async () => {
    const n = ++turnoMes.current
    const d = await pedir(`/api/caja/mes?mes=${mes}`)
    if (n === turnoMes.current) setDelMes({ ...d, de: mes })
  }, [mes])

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { if (tab === 'mes') cargarMes() }, [tab, cargarMes])
  // Al volver a la pantalla se actualiza; si ya es otro día, pasa a hoy.
  useEffect(() => {
    const volver = () => {
      if (document.hidden) return
      const h = hoyLocal()
      if (h !== hoy) { setHoy(h); if (fecha === hoy) { setFecha(h); return } }
      cargar()
    }
    document.addEventListener('visibilitychange', volver)
    return () => document.removeEventListener('visibilitychange', volver)
  }, [hoy, fecha, cargar])

  const accion = async (id, url, bien) => {
    setOcupado(id)
    const d = await pedir(url, { id })
    if (d.ok) { avisar(bien); await cargar() } else avisar(d.mensaje || 'No se pudo guardar', true)
    setOcupado(null)
  }
  const retirar = async (monto, motivo) => {
    const d = await pedir('/api/retiros', { monto, motivo })
    if (!d.ok) { avisar(d.mensaje || 'No se pudo registrar el retiro', true); return }
    setSacar(null)
    avisar(d.autoriza ? `Retiro registrado. Falta que ${nombreCorto(d.autoriza)} lo autorice` : 'Retiro registrado')
    await cargar()
  }

  // Mientras alguien tiene un retiro por autorizar, se revisa solo para ver
  // cuándo lo hizo.
  const esperando = !!panel?.porAtender?.retiros.some(r => r.autoriza?.sigue)
  useEffect(() => {
    if (!esperando) return
    const reloj = setInterval(() => { if (!document.hidden) cargar() }, 15000)
    return () => clearInterval(reloj)
  }, [esperando, cargar])

  const esHoy = fecha === hoy
  const listo = panel?.ok && panel.fecha === fecha
  const { dia, esAdmin, yo } = panel || {}
  const abierto = dia?.abierto
  // Solo quien abrió el turno lo puede cerrar.
  const mio = abierto && String(abierto.colaborador_id) === String(yo)

  return (
    <main className="pv ct cj">
      <div className="pv-marco">
        <Encabezado seccion="Caja" titulo={tab === 'dia' ? 'El día' : 'El mes'} tab={tab} onTab={setTab} cuenta={{}}
          pestanas={panel?.ok && !esAdmin ? [['dia', 'El día']] : [['dia', 'El día'], ['mes', 'El mes']]}>
          {tab === 'dia' ? <Fecha valor={fecha} hoy={hoy} onCambiar={setFecha} /> : <Fecha mes valor={mes} hoy={hoy.slice(0, 7)} onCambiar={setMes} />}
          {tab === 'dia' && esHoy && listo && (esAdmin || !abierto || mio) && (
            <div className="cj-acc">
              {esAdmin && <button type="button" className="pv-btn" onClick={() => setSacar(0)}><HandCoins size={21} aria-hidden /> Sacar dinero</button>}
              {(!abierto || mio) && <Link href="/pos/caja" className="pv-claro">{mio ? <><Lock size={19} aria-hidden /> Hacer corte</> : <><LockOpen size={19} aria-hidden /> Abrir turno</>}</Link>}
            </div>
          )}
        </Encabezado>

        {tab === 'dia'
          ? <ElDia datos={listo ? panel : null} error={panel?.fecha === fecha && !panel.ok && panel.mensaje} esHoy={esHoy} fecha={fecha} hoy={hoy} ocupado={ocupado} onReintentar={cargar} onSacar={setSacar}
              onConfirmar={id => accion(id, '/api/retiros/confirmar', 'Retiro confirmado')} onRevisar={id => accion(id, '/api/caja/revisar', 'Corte revisado')} />
          : <ElMes datos={delMes?.ok && delMes.de === mes ? delMes.mes : null} error={delMes?.de === mes && !delMes.ok && delMes.mensaje} enCurso={mes === hoy.slice(0, 7)} onReintentar={cargarMes} />}
      </div>
      {sacar !== null && <SacarDinero inicial={sacar} saldo={dia?.saldo || 0} enCaja={abierto && !mio ? nombreCorto(abierto.nombre) : ''} onCerrar={() => setSacar(null)} onSacar={retirar} />}
      {mensajes}
    </main>
  )
}
