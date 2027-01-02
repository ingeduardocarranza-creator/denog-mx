'use client'
// Cobranza: quién tiene mercancía en la tienda sin pagar. A la izquierda los
// clientes, a la derecha su cuenta, lo que ha pasado y sus artículos. En el
// celular, la ficha se abre en una ventana.
// El cálculo vive en lib/cobranza/calcular.js y las reglas de a quién se le
// manda en lib/cobranza/estado.js. Solo admin.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/pedidos/pedidos.css'
import '@/app/components/estados-cuenta/estados.css'
import '@/app/components/cobranza/cobranza.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { Espera } from '@/app/components/caja/Piezas'
import { useAvisos } from '@/app/components/pedidos/Piezas'
import { Telefono } from '@/app/components/estados-cuenta/Ventanas'
import { Ficha, Franja, Lista } from '@/app/components/cobranza/Partes'
import { Anotar, Automaticos, Recordatorio, Todos, paraTodos } from '@/app/components/cobranza/Ventanas'
import { PESTANA, clave, situacion } from '@/lib/cobranza/estado'
import { plural, textoFallo } from '@/lib/estadosCuenta/lista'

const pedir = (url, cuerpo, method = 'POST') => fetch(url, cuerpo ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : { cache: 'no-store' })
  .then(async r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, sinRed: true, mensaje: 'Sin conexión. Intenta otra vez.' }))

const PESTANAS = [['cob', 'Por cobrar'], ['esp', 'En espera'], ['rev', 'Revisar']]
const ANGOSTA = '(max-width: 860px)'
const en = c => PESTANA[situacion(c)]
const pausa = ms => new Promise(r => setTimeout(r, ms))

export default function Cobranza() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('cob')
  const [sel, setSel] = useState(null)
  const [abierta, setAbierta] = useState(false) // la ficha en ventana, en el celular
  const [angosta, setAngosta] = useState(false)
  const [ventana, setVentana] = useState(null)  // { t, id }
  const [ocupado, setOcupado] = useState(false)
  const [envio, setEnvio] = useState(null)      // recordar a todos: { ya, total }
  const fuera = useRef(false)
  const { avisar, preguntar, mensajes } = useAvisos()

  const leer = useCallback(async () => {
    const d = await pedir('/api/cobranza')
    if (d.ok) { setDatos(d); setError(''); return d }
    setError(d.mensaje || 'No se pudo leer la cobranza.')
    return null
  }, [])
  useEffect(() => {
    fuera.current = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    leer()
    const m = window.matchMedia(ANGOSTA), medir = () => setAngosta(m.matches)
    medir()
    m.addEventListener('change', medir)
    return () => { m.removeEventListener('change', medir); fuera.current = true }
  }, [leer])

  // A medio envío, avisa antes de cerrar la página.
  useEffect(() => {
    if (!envio) return
    const f = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [envio])

  const clientes = datos?.clientes || []
  const cuantos = Object.fromEntries(PESTANAS.map(([k]) => [k, clientes.filter(c => en(c) === k).length]))
  const c = clientes.find(x => x.clienteId === sel) || (angosta ? null : clientes.find(x => en(x) === tab)) || null
  const deVentana = ventana?.id && clientes.find(x => x.clienteId === ventana.id)
  const cerrar = () => setVentana(null)

  // Después de un cambio se vuelve a leer, y la pantalla sigue al cliente a la
  // pestaña donde haya quedado.
  const releer = async id => {
    const d = await leer()
    if (!d) { avisar('Se guardó, pero no se pudo actualizar la pantalla. Recárgala.', true); return }
    const x = d.clientes.find(y => y.clienteId === id)
    if (x) { setSel(id); setTab(en(x)) } else { setSel(null); setAbierta(false) }
  }
  const seguir = async (x, cuerpo, texto) => {
    setOcupado(true)
    const d = await pedir('/api/cobranza/seguimiento', { cliente_id: x.clienteId, ...cuerpo })
    if (d.ok) { setVentana(null); await releer(x.clienteId); avisar(texto) } else avisar(d.mensaje || 'No se guardó.', true)
    setOcupado(false)
  }
  const confirmar = async (x, tipo) => {
    // Con entrega reciente por cobrar, lo viejo se confirma aparte.
    const claves = [
      ...(!tipo ? x.deMas.map(m => clave('favor', m.entregaId)) : []),
      ...(tipo === 'vieja' || (!tipo && !x.grupos.length) ? x.viejas.map(g => clave('vieja', g.entregaId)) : []),
      ...(tipo === 'llevado' || (!tipo && !x.grupos.length && !x.viejas.length) ? x.llevado.map(m => clave('llevado', m.entregaId)) : []),
    ]
    const arreglado = claves.every(k => k.startsWith('llevado'))
    if (!(await preguntar(arreglado
      ? { titulo: '¿Ya está arreglado?', texto: `Lo que se llevó ${x.nombre} deja de salir en Cobranza. No se registra ningún pago.`, si: 'Sí, quitar' }
      : { titulo: '¿Sí lo debe?', texto: `${x.nombre} pasa a Por cobrar y ya se le podrá recordar.`, si: 'Sí lo debe' }))) return
    seguir(x, { accion: 'revisado', claves }, arreglado ? 'Listo, ya no aparece' : `${x.nombre} pasó a Por cobrar`)
  }

  const mandarUno = async x => {
    setOcupado(true)
    const d = await pedir('/api/cobranza/recordar', { cliente_id: x.clienteId })
    setVentana(null)
    await releer(x.clienteId)
    setOcupado(false)
    if (d.sinRed) avisar('Se cortó la conexión. Revisa en Qué ha pasado si salió antes de mandarlo otra vez.', true)
    else avisar(d.ok ? `Recordatorio enviado a ${x.nombre}` : `No salió: ${textoFallo(d.mensaje)}`, !d.ok)
  }

  // Antes de confirmar se lee otra vez: alguien pudo pagar hace un momento.
  const prepararTodos = async () => {
    setOcupado(true)
    const d = await leer()
    setOcupado(false)
    if (d) setVentana({ t: 'todos' })
    else avisar('No se pudo leer la cobranza. Intenta otra vez.', true)
  }
  // Uno por uno, para que WhatsApp no vea una ráfaga de mensajes iguales.
  const mandarTodos = async ids => {
    setVentana(null)
    setEnvio({ ya: 0, total: ids.length })
    let bien = 0, mal = 0, omitidos = 0, cortes = 0
    for (const id of ids) {
      if (fuera.current) return
      const d = await pedir('/api/cobranza/recordar', { cliente_id: id, lote: true })
      if (d.ok) bien++; else if (d.omitido) omitidos++; else mal++
      cortes = d.sinRed ? cortes + 1 : 0
      setEnvio(v => v && { ...v, ya: v.ya + 1 })
      if (cortes === 3) break   // sin internet no tiene caso seguir
      await pausa(400)
    }
    await leer()
    setEnvio(null)
    avisar([
      cortes === 3 ? `Se cortó la conexión. Salieron ${bien}.` : bien === 1 ? 'Se envió 1 recordatorio.' : `Se enviaron ${bien} recordatorios.`,
      mal > 0 && cortes < 3 && `${plural(mal, 'no salió y quedó marcado', 'no salieron y quedaron marcados')} en la lista.`,
      omitidos > 0 && `A ${omitidos} ya no le tocaba.`,
    ].filter(Boolean).join(' '), mal > 0)
  }

  const guardarTelefono = async (x, tel) => {
    setOcupado(true)
    const d = await pedir('/api/clientes/actualizar', { id: x.clienteId, telefono: tel }, 'PUT')
    if (d.ok) { setVentana(null); await releer(x.clienteId); avisar('Teléfono guardado') } else avisar(d.mensaje || 'No se guardó el teléfono.', true)
    setOcupado(false)
  }

  const abrir = t => x => setVentana({ t, id: x.clienteId })
  const ficha = c && (
    <Ficha key={c.clienteId} c={c} hoy={datos.hoy} automatico={datos.automatico} ocupado={ocupado || !!envio} abierto={datos.dentroHorario} horario={datos.horario}
      acciones={{ seguir, confirmar, recordar: abrir('recordar'), promesa: abrir('promesa'), pausar: abrir('pausar'), telefono: abrir('tel') }} />
  )
  return (
    <main className="pv ct cj dm pd ec cz">
      <div className="pv-marco">
        <Encabezado seccion="Cobranza" pestanas={PESTANAS} tab={tab} cuenta={datos ? cuantos : {}} onTab={t => { setTab(t); setSel(null) }}>
          <button type="button" className="pv-claro ec-busca" aria-label="Actualizar" disabled={ocupado || !!envio} onClick={async () => { setOcupado(true); if (await leer()) avisar('Actualizado'); setOcupado(false) }}><RefreshCw size={19} aria-hidden /><span>Actualizar</span></button>
        </Encabezado>
        {!datos ? <Espera error={error} texto="Cargando la cobranza…" onReintentar={() => { setError(''); leer() }} /> : (
          <>
            {error && <p className="dm-msg mal" role="alert">{error} Lo que ves puede no estar al día.</p>}
            {!datos.dentroHorario && <p className="dm-msg ojo">La tienda está cerrada. Los recordatorios solo salen {datos.horario}.</p>}
            <Franja clientes={clientes} hoy={datos.hoy} automatico={datos.automatico} envio={envio} n={paraTodos(clientes).length} abierto={datos.dentroHorario && !ocupado} onAutos={() => setVentana({ t: 'autos' })} onTodos={prepararTodos} />
            <div className="ec-tres">
              <Lista clientes={clientes} hoy={datos.hoy} tab={tab} sel={c?.clienteId} onElegir={id => { setSel(id); setTab(en(clientes.find(x => x.clienteId === id))); setAbierta(true) }} />
              {!angosta && ficha}
            </div>
          </>
        )}
      </div>
      {angosta && abierta && ficha && (
        <Ventana titulo="Su cuenta" onCerrar={() => setAbierta(false)}>
          <div className="dm-ven ec-ven cz"><div className="dm-top"><h2>Su cuenta</h2><Cerrar onClick={() => setAbierta(false)} /></div>{ficha}</div>
        </Ventana>
      )}
      {ventana?.t === 'recordar' && deVentana && <Recordatorio c={deVentana} ocupado={ocupado} onMandar={() => mandarUno(deVentana)} onCerrar={cerrar} />}
      {ventana?.t === 'todos' && <Todos clientes={clientes} hoy={datos.hoy} onArrancar={mandarTodos} onCerrar={cerrar} />}
      {ventana?.t === 'autos' && <Automaticos automatico={datos.automatico} hoy={datos.hoy} onCerrar={cerrar} />}
      {(ventana?.t === 'promesa' || ventana?.t === 'pausar') && deVentana && (
        <Anotar tipo={ventana.t} c={deVentana} hoy={datos.hoy} ocupado={ocupado} onGuardar={x => seguir(deVentana, x, ventana.t === 'promesa' ? 'Promesa anotada' : `${deVentana.nombre} quedó en pausa`)} onCerrar={cerrar} />
      )}
      {ventana?.t === 'tel' && deVentana && <Telefono cliente={{ nombre: deVentana.nombre, telefono: deVentana.telefono }} ocupado={ocupado} onGuardar={tel => guardarTelefono(deVentana, tel)} onCerrar={cerrar} />}
      {mensajes}
    </main>
  )
}
