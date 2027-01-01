'use client'
// Estados de cuenta: a la izquierda los clientes de la entrega, en medio la
// imagen tal como le llega y a la derecha su cuenta y sus artículos. En el
// celular, la ficha se abre en una ventana.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/pedidos/pedidos.css'
import '@/app/components/estados-cuenta/estados.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { Espera } from '@/app/components/caja/Piezas'
import EditarPedido from '@/app/components/pedidos/EditarPedido'
import { hoyLocal, nombreEntrega, useAvisos } from '@/app/components/pedidos/Piezas'
import { Ficha, Franja, Lista } from '@/app/components/estados-cuenta/Partes'
import { BuscarCliente, EnviarTodos, FechaLimite, Telefono } from '@/app/components/estados-cuenta/Ventanas'
import { EN, cuando, masCercana, plural, ponerAlDia, textoFallo } from '@/lib/estadosCuenta/lista'

const pedir = (url, cuerpo, method = 'POST') => fetch(url, cuerpo && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(async r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, sinRed: true, mensaje: 'Sin conexión. Intenta otra vez.' }))

const PESTANAS = [['por', 'Por enviar'], ['env', 'Enviados'], ['ate', 'Atender']]
const ANGOSTA = '(max-width: 860px)'
const pausa = ms => new Promise(r => setTimeout(r, ms))
// Lo que cambia en un renglón al mandarlo, sin volver a leer toda la entrega.
const conEnvio = (x, d) => ({ ...x, ...ponerAlDia(x, d.ok ? { envio: { en: d.en, fallo: null } } : { envio: { en: x.enviado, fallo: d.mensaje || 'No salió' }, cambio: x.cambio }) })

export default function EstadosCuenta() {
  const [entregas, setEntregas] = useState(null)
  const [error, setError] = useState('')
  const [clientes, setClientes] = useState([])
  const [categorias, setCategorias] = useState([])
  const [entregaId, setEntregaId] = useState(null)
  const [datos, setDatos] = useState({ id: null, lista: null, error: '' })
  const [tab, setTab] = useState('por')
  const [sel, setSel] = useState(null)
  const [otro, setOtro] = useState(null)        // alguien de otra entrega: { entrega_id, x }
  const [abierta, setAbierta] = useState(false) // la ficha en ventana, en el celular
  const [angosta, setAngosta] = useState(false)
  const [ventana, setVentana] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [mandando, setMandando] = useState(null) // id del cliente que se está enviando solo
  const [envio, setEnvio] = useState(null)       // envío a todos: { ya, total, pausa }
  const control = useRef(null)
  const turno = useRef(0)
  const { avisar, preguntar, mensajes } = useAvisos()

  const cargarEntregas = useCallback(async () => {
    const d = await pedir('/api/entregas')
    if (!d.ok) { setError(d.mensaje || 'No se pudieron leer las entregas.'); return }
    setError('')
    const l = [...(d.entregas || [])].sort((a, b) => String(b.fecha_entrega || '').localeCompare(String(a.fecha_entrega || '')))
    setEntregas(l)
    setEntregaId(id => id || masCercana(l, hoyLocal())?.id || null)
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarEntregas()
    pedir('/api/clientes/listar').then(d => { if (d.ok) setClientes(d.clientes || []) })
    pedir('/api/categorias').then(d => { if (d.ok) setCategorias(d.categorias || []) })
    const m = window.matchMedia(ANGOSTA), medir = () => setAngosta(m.matches)
    medir()
    m.addEventListener('change', medir)
    return () => { m.removeEventListener('change', medir); if (control.current) control.current.fuera = true }
  }, [cargarEntregas])

  // Cambiar de entrega siempre trae su lista. Antes se podía quedar la de una
  // entrega en pantalla y mandarse la de otra.
  const leer = useCallback(async id => {
    if (!id) return
    const n = ++turno.current
    const d = await pedir(`/api/estados-cuenta/datos?entrega_id=${id}`)
    if (n !== turno.current) return
    setDatos(x => (d.ok ? { id, lista: d.lista, error: '' } : { id, lista: x.id === id ? x.lista : null, error: d.mensaje || 'No se pudieron leer las cuentas.' }))
    if (!d.ok) avisar(d.mensaje || 'No se pudieron leer las cuentas.', true)
    return d.ok ? d.lista : null
  }, [avisar])
  useEffect(() => { leer(entregaId) }, [leer, entregaId])

  // A medio envío, avisa antes de cerrar la página.
  useEffect(() => {
    if (!envio) return
    const f = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [envio])

  const entrega = (entregas || []).find(e => e.id === entregaId) || null
  const lista = datos.id === entregaId ? datos.lista : null
  const cuantos = lista ? Object.fromEntries(PESTANAS.map(([k]) => [k, lista.filter(EN[k]).length])) : {}
  const x = otro ? otro.x : lista && (lista.find(c => c.id === sel) || (angosta ? null : lista.find(EN[tab]) || lista[0])) || null
  const suEntrega = otro ? otro.entrega_id : entregaId

  const ponEn = (eid, id, f) => {
    setDatos(d => (d.id === eid && d.lista ? { ...d, lista: d.lista.map(c => (c.id === id ? f(c) : c)) } : d))
    setOtro(o => (o && o.entrega_id === eid && o.x.id === id ? { ...o, x: f(o.x) } : o))
  }
  // Después de corregirle algo: se vuelve a leer solo ese cliente.
  const releer = async (eid, id) => {
    const d = await pedir(`/api/estados-cuenta/datos?cliente_id=${id}${eid ? `&entrega_id=${eid}` : ''}`)
    if (!d.ok) { avisar('Se guardó, pero no se pudo actualizar la pantalla. Recárgala.', true); return }
    const nuevo = d.lista[0]
    if (nuevo) { ponEn(eid, id, () => nuevo); return }
    setDatos(v => (v.id === eid && v.lista ? { ...v, lista: v.lista.filter(c => c.id !== id) } : v))
    setOtro(o => (o?.x.id === id ? null : o))
    setSel(s => (s === id ? null : s))
    setAbierta(false)
  }

  const elegir = id => { setOtro(null); setSel(id); setAbierta(true) }
  const elegirEntrega = id => { setOtro(null); setSel(null); setAbierta(false); setTab('por'); setEntregaId(id) }

  const buscar = async c => {
    if (lista?.some(y => y.id === c.id)) { setVentana(null); elegir(c.id); return }
    setOcupado(true)
    const d = await pedir(`/api/estados-cuenta/datos?cliente_id=${c.id}`)
    setOcupado(false)
    if (!d.ok) { avisar(d.mensaje, true); return }
    if (!d.lista[0]) { avisar(`${c.nombre} no tiene artículos en ninguna entrega`); return }
    setVentana(null)
    setOtro({ entrega_id: d.entrega_id, x: d.lista[0] })
    setAbierta(true)
  }

  // Desde la ficha de Clientes se llega con ?cliente=: abre directo su cuenta.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('cliente')
    if (!id) return
    window.history.replaceState(null, '', window.location.pathname)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    buscar({ id, nombre: 'Este cliente' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const enviarUno = async repetir => {
    const c = x, eid = suEntrega
    if (repetir && !(await preguntar({ titulo: 'Ya se lo mandaste', texto: `${c.cliente.nombre} lo recibió ${cuando(c.enviado)}. No ha cambiado nada desde entonces.`, si: 'Mandar otra vez', no: 'No mandar' }))) return
    setMandando(c.id)
    setSel(s => (otro ? s : c.id))   // se queda en pantalla aunque cambie de pestaña
    const d = await pedir('/api/whatsapp/enviar-estado-cuenta', { entrega_id: eid, cliente_id: c.id })
    setMandando(null)
    if (d.sinRed) { avisar('Se cortó la conexión. Recarga para ver si salió antes de mandarlo otra vez.', true); return }
    ponEn(eid, c.id, y => conEnvio(y, d))
    avisar(d.ok ? `Enviado a ${c.cliente.nombre}` : `No salió: ${textoFallo(d.mensaje)}`, !d.ok)
  }

  // Antes de confirmar se lee otra vez: alguien pudo abonar hace un momento.
  const prepararTodos = async () => {
    setOcupado(true)
    const l = await leer(entregaId)
    setOcupado(false)
    if (l) setVentana({ t: 'todos' })
  }
  // Uno por uno, para que WhatsApp no vea una ráfaga de mensajes iguales.
  const enviarTodos = async ids => {
    const eid = entregaId, c = { pausa: false, fuera: false }
    control.current = c
    setVentana(null)
    setSel(s => s || x?.id || null)
    setEnvio({ ya: 0, total: ids.length, pausa: false })
    let mal = 0, cortes = 0, listos = 0
    for (const id of ids) {
      while (c.pausa && !c.fuera) await pausa(200)
      if (c.fuera) return
      const d = await pedir('/api/whatsapp/enviar-estado-cuenta', { entrega_id: eid, cliente_id: id, solo_si_falta: true })
      if (d.ok) { listos++; cortes = 0 } else { mal++; cortes = d.sinRed ? cortes + 1 : 0 }
      if (!d.sinRed) ponEn(eid, id, y => conEnvio(y, d))
      setEnvio(v => v && { ...v, ya: v.ya + 1 })
      if (cortes === 3) break   // sin internet no tiene caso seguir
      await pausa(400)
    }
    setEnvio(null)
    control.current = null
    if (cortes) { avisar(`Se cortó la conexión. Salieron ${listos}; los demás siguen en Por enviar.`, true); leer(eid); return }
    avisar(mal ? `Salieron ${listos}. ${plural(mal, 'no salió y quedó', 'no salieron y quedaron')} en Atender.` : `${listos === 1 ? 'Se envió' : `Se enviaron los ${listos}`}`, !!mal)
  }
  const pausar = () => { const p = !control.current.pausa; control.current.pausa = p; setEnvio(v => ({ ...v, pausa: p })) }

  const guardarFecha = async f => {
    setOcupado(true)
    const d = await pedir('/api/entregas', { id: entrega.id, fecha_entrega: entrega.fecha_entrega, nota: entrega.nota, fecha_limite: f }, 'PUT')
    setOcupado(false)
    if (!d.ok) { avisar(d.mensaje || 'No se guardó la fecha.', true); return }
    setEntregas(l => l.map(e => (e.id === entrega.id ? { ...e, fecha_limite: f } : e)))
    const pon = y => ({ ...y, grupos: y.grupos.map(g => (g.entrega?.id === entrega.id ? { ...g, entrega: { ...g.entrega, fecha_limite: f } } : g)) })
    setDatos(v => ({ ...v, lista: v.lista && v.lista.map(pon) }))
    setVentana(v => (v.luego ? { t: v.luego } : null))
    avisar('Fecha guardada, ya sale en todas las imágenes')
  }

  const guardarTelefono = async (c, eid, tel) => {
    setOcupado(true)
    const d = await pedir('/api/clientes/actualizar', { id: c.id, telefono: tel }, 'PUT')
    setOcupado(false)
    if (!d.ok) { avisar(d.mensaje || 'No se guardó el teléfono.', true); return }
    setVentana(null)
    setClientes(l => l.map(y => (y.id === c.id ? { ...y, telefono: tel } : y)))
    avisar('Teléfono guardado')
    releer(eid, c.id)
  }

  const eliminar = async p => {
    const eid = suEntrega, id = x.id
    if (!(await preguntar({ titulo: '¿Eliminar este artículo?', texto: `«${p.descripcion || 'Sin descripción'}» de ${x.cliente.nombre}. No se puede deshacer.`, si: 'Eliminar', peligro: true }))) return
    const d = await pedir('/api/pedidos/actualizar-pedido', { id: p.id }, 'DELETE')
    if (!d.ok) { avisar(d.mensaje || 'No se eliminó.', true); return }
    avisar('Artículo eliminado')
    releer(eid, id)
  }

  const guardado = n => {
    const { eid, cid } = ventana
    setVentana(null)
    avisar('Cambios guardados')
    // Si se pasó a otro cliente o a otra entrega, cambian los dos: se lee todo.
    if (n && (n.cliente_id !== cid || n.entrega_id !== eid)) leer(entregaId)
    releer(eid, cid)
  }

  const ficha = x && (
    <Ficha x={x} otra={!!otro} entrega={(entregas || []).find(e => e.id === suEntrega)} ocupado={mandando === x.id || !!envio} avisar={avisar}
      onVolver={angosta ? null : () => setOtro(null)} onEnviar={enviarUno} onTelefono={() => setVentana({ t: 'tel', c: x.cliente, eid: suEntrega })}
      onEditar={(p, foto) => setVentana({ t: 'pedido', p, foto, eid: suEntrega, cid: x.id })} onEliminar={eliminar} />
  )
  const cerrar = () => setVentana(null)
  return (
    <main className="pv ct cj dm pd ec">
      <div className="pv-marco">
        <Encabezado seccion="Estados de cuenta" pestanas={PESTANAS} tab={tab} cuenta={cuantos} onTab={t => { setTab(t); setOtro(null); setSel(null) }}>
          {entregas?.length > 0 && <select className="ec-sel" aria-label="Entrega" value={entregaId || ''} disabled={!!envio} onChange={e => elegirEntrega(e.target.value)}>{entregas.map(e => <option key={e.id} value={e.id}>{nombreEntrega(e)}</option>)}</select>}
          <button type="button" className="pv-claro ec-busca" aria-label="Buscar cliente" onClick={() => setVentana({ t: 'buscar' })}><Search size={20} aria-hidden /><span>Buscar cliente</span></button>
        </Encabezado>
        {!entregas || (entrega && !lista)
          ? <Espera error={entregas ? (datos.id === entregaId ? datos.error : '') : error} texto="Cargando las cuentas…" onReintentar={() => (entregas ? leer(entregaId) : cargarEntregas())} />
          : !entrega ? <section className="pv-vidrio cj-ta"><p className="ct-nada">Todavía no hay entregas.</p></section> : (
            <>
              <Franja lista={lista} entrega={entrega} envio={envio} n={cuantos.por} onLimite={() => setVentana({ t: 'limite' })} onTodos={prepararTodos} onPausa={pausar} />
              {lista.length || otro ? (
                <div className="ec-tres">
                  <Lista key={entregaId} lista={lista} tab={tab} sel={otro ? null : x?.id} onElegir={elegir} />
                  {!angosta && ficha}
                </div>
              ) : <section className="pv-vidrio cj-ta"><p className="ct-nada">Esta entrega todavía no tiene artículos.</p></section>}
            </>
          )}
      </div>
      {angosta && abierta && ficha && (
        <Ventana titulo="Estado de cuenta" onCerrar={() => { setAbierta(false); setOtro(null) }}>
          <div className="dm-ven ec-ven"><div className="dm-top"><h2>Estado de cuenta</h2><Cerrar onClick={() => { setAbierta(false); setOtro(null) }} /></div>{ficha}</div>
        </Ventana>
      )}
      {ventana?.t === 'limite' && <FechaLimite entrega={entrega} enviados={cuantos.env} ocupado={ocupado} onGuardar={guardarFecha} onCerrar={() => setVentana(ventana.luego ? { t: ventana.luego } : null)} />}
      {ventana?.t === 'todos' && <EnviarTodos lista={lista} entrega={entrega} onLimite={() => setVentana({ t: 'limite', luego: 'todos' })} onArrancar={enviarTodos} onCerrar={cerrar} />}
      {ventana?.t === 'tel' && <Telefono cliente={ventana.c} ocupado={ocupado} onGuardar={tel => guardarTelefono(ventana.c, ventana.eid, tel)} onCerrar={cerrar} />}
      {ventana?.t === 'buscar' && <BuscarCliente clientes={clientes.filter(c => c.rol !== 'admin')} ocupado={ocupado} onElegir={buscar} onCerrar={cerrar} />}
      {ventana?.t === 'pedido' && <EditarPedido key={ventana.p.id} p={ventana.p} foto={ventana.foto} clientes={clientes} entregas={entregas} vendedores={clientes.filter(c => c.rol === 'admin' || c.rol === 'vendedor')} categorias={categorias} onCerrar={cerrar} onGuardado={guardado} />}
      {mensajes}
    </main>
  )
}
