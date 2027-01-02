'use client'
// Envíos foráneos: a la izquierda los clientes, en medio sus piezas para ir
// metiéndolas a la caja y a la derecha la etiqueta del paquete, que se llena
// sola con la paquetería, la guía y el costo.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/pedidos/pedidos.css'
import '@/app/components/estados-cuenta/estados.css'
import '@/app/components/envios/envios.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PackageCheck, Send } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Espera } from '@/app/components/caja/Piezas'
import { useAvisos } from '@/app/components/pedidos/Piezas'
import { Cuenta, Datos, Etiqueta, Ficha, ListaClientes, ListaEnvios, Piezas, Resumen, contar, faltaDatos, pesos } from '@/app/components/envios/Partes'
import { Confirmar, Listo, Pago } from '@/app/components/envios/Ventanas'
import { cuentaCaja } from '@/lib/enviosForaneos/cuentas'
import { plural } from '@/lib/estadosCuenta/lista'

const pedir = (url, cuerpo, method = 'POST') => fetch(url, cuerpo && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(async r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, sinRed: true, mensaje: 'Se cortó la conexión. Recarga la pantalla para ver si se guardó.' }))
const API = '/api/envios-foraneos'
const PESTANAS = [['por', 'Por enviar'], ['ter', 'Por terminar'], ['env', 'Enviados']]
const porFecha = l => Object.values(l.reduce((g, p) => { const id = p.entrega_id || 'sin'; (g[id] ||= { id, fecha: p.entrega_fecha, piezas: [] }).piezas.push(p); return g }, {}))
const campos = f => ({ paqueteria: f.paqueteria.trim(), numero_guia: f.guia.trim(), costo_envio: Number(f.costo) || 0 })

export default function EnviosForaneos() {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('por')
  const [sel, setSel] = useState({})            // elegido en cada pestaña
  const [abierta, setAbierta] = useState(false) // en el celular: la ficha tapa la lista
  const [marcas, setMarcas] = useState({})
  const [fuera, setFuera] = useState({})        // entregas que no van: { [cliente-entrega]: true }
  const [formas, setFormas] = useState({})      // lo capturado, por cliente o por envío
  const [soloDeben, setSoloDeben] = useState(false)
  const [ventana, setVentana] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const candado = useRef(false)
  const { avisar, preguntar, mensajes } = useAvisos()

  const leer = useCallback(async () => {
    const r = await pedir(`${API}/panel`)
    if (r.ok) { setD(r); setError('') } else setError(r.sinRed ? 'Sin conexión.' : r.mensaje || 'No se pudieron leer los envíos.')
    return r.ok
  }, [])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { leer() }, [leer])

  // Una sola cosa a la vez: con doble toque se guardaba dos veces.
  const hacer = async f => {
    if (candado.current) return
    candado.current = true
    setOcupado(true)
    try { await f() } finally { candado.current = false; setOcupado(false) }
  }
  const elegir = id => { setSel(s => ({ ...s, [tab]: id })); setAbierta(true); window.scrollTo(0, 0) }
  const volver = () => setAbierta(false)
  const borrar = id => setFormas(({ [id]: _, ...x }) => x)

  const clientes = d?.clientes || [], envios = d?.envios || []
  const salidos = envios.filter(e => e.estado !== 'borrador'), porTerminar = envios.filter(e => e.estado === 'borrador')
  const lista = tab === 'ter' ? porTerminar : soloDeben ? salidos.filter(e => e.falta > 0) : salidos

  // ── Por enviar ──
  const c = clientes.find(x => x.id === sel.por) || clientes.find(x => x.enviados) || null
  const grupos = c ? porFecha(c.piezas) : []
  const noVa = Object.fromEntries(grupos.filter(g => fuera[`${c?.id}-${g.id}`]).map(g => [g.id, true]))
  const van = grupos.filter(g => !noVa[g.id]), caja = van.flatMap(g => g.piezas)
  const f = c ? { paqueteria: c.paqueteria || '', guia: '', costo: '', ...formas[c.id] } : null
  const pon = (id, x) => setFormas(s => ({ ...s, [id]: { ...s[id], ...x } }))
  const sinVer = caja.filter(p => !marcas[p.id]).length
  const cuenta = c && cuentaCaja({ van: van.map(g => c.cuentas[g.id]).filter(Boolean), otros: c.otros, costo: Number(f.costo) || 0 })
  const falta = !c ? '' : !caja.length ? 'Elige qué entrega mandas' : sinVer ? `${sinVer === 1 ? 'Te falta' : 'Te faltan'} ${plural(sinVer, 'artículo', 'artículos')} por revisar` : faltaDatos(f)

  const crear = () => pedir(API, { cliente_id: c.id, pedido_ids: caja.map(p => p.id), ...campos(f) })
  const aprobarId = async (id, e) => {
    const r = await pedir(`${API}/aprobar`, { id })
    if (!r.ok) { setVentana(null); avisar(r.mensaje || 'No se pudo aprobar.', true); await leer(); return false }
    setVentana({ t: 'listo', r: { ...r, nombre: e.nombre, piezas: e.piezas.length } })
    setAbierta(false)
    await leer()
    return true
  }
  const mandar = () => hacer(async () => {
    const e = ventana.e
    if (!ventana.id) {
      const r = await crear()
      if (!r.ok) { setVentana(null); avisar(r.mensaje || 'No se pudo guardar.', true); await leer(); return }
      borrar(c.id)
      if (!(await aprobarId(r.envio.id, e))) { setSel(s => ({ ...s, ter: r.envio.id })); setTab('ter') }
      return
    }
    const r = await pedir(`${API}/${ventana.id}`, campos(ventana.f), 'PATCH')
    if (!r.ok) { setVentana(null); avisar(r.mensaje || 'No se pudo guardar.', true); return }
    borrar(ventana.id)
    await aprobarId(ventana.id, e)
  })
  const guardarCaja = () => hacer(async () => {
    const r = await crear()
    if (!r.ok) { avisar(r.mensaje || 'No se pudo guardar.', true); await leer(); return }
    borrar(c.id); setAbierta(false)
    avisar(`La caja de ${c.nombre} quedó en Por terminar${f.guia.trim() ? '. Sus piezas ya salieron de la tienda' : ''}`)
    await leer()
  })

  // ── Por terminar y Enviados ──
  const e = lista.find(x => x.id === sel[tab]) || lista[0] || null
  const fe = e && { paqueteria: e.paqueteria, guia: e.guia, costo: e.costo || '', ...formas[e.id] }
  const guardar = () => hacer(async () => {
    const r = await pedir(`${API}/${e.id}`, campos(fe), 'PATCH')
    if (!r.ok) { avisar(r.mensaje || 'No se pudo guardar.', true); return }
    await leer(); borrar(e.id); avisar('Guardado')
  })
  const cancelar = async () => {
    const b = e.estado === 'borrador'
    if (!(await preguntar(b
      ? { titulo: '¿Regresar las piezas?', texto: `Las piezas de ${e.nombre} vuelven a Por enviar.`, si: 'Sí, regresar', no: 'No, dejarlo' }
      : { titulo: '¿Cancelar este envío?', texto: `${e.piezas.length ? 'Las piezas que salieron con él vuelven a la tienda. ' : ''}El envío de ${pesos(e.costo)} deja de cobrarse y lo que ya pagó se queda a su favor. Al cliente no se le avisa.`, si: 'Sí, cancelar', no: 'No, dejarlo', peligro: true }))) return
    hacer(async () => {
      const r = await pedir(`${API}/${e.id}`, {}, 'DELETE')
      if (!r.ok) { avisar(r.mensaje || 'No se pudo cancelar.', true); return }
      setMarcas(m => Object.fromEntries(Object.entries(m).filter(([id]) => !e.piezas.some(p => p.id === id))))
      borrar(e.id); setAbierta(false); await leer()
      avisar(b ? `Las piezas de ${e.nombre} volvieron a Por enviar` : 'Envío cancelado')
    })
  }
  const avisoOtraVez = async () => {
    if (e.estado === 'notificado' && !(await preguntar({ titulo: '¿Mandar el aviso otra vez?', texto: `A ${e.nombre} le vuelve a llegar el WhatsApp con su guía.`, si: 'Sí, mandar', no: 'No' }))) return
    hacer(async () => {
      const r = await pedir(`${API}/notificar`, { id: e.id })
      avisar(r.ok ? 'Aviso enviado' : `No salió: ${r.mensaje || 'intenta otra vez'}`, !r.ok)
      await leer()
    })
  }
  const pagar = (monto, metodo) => hacer(async () => {
    const r = await pedir(`${API}/pago`, { id: ventana.e.id, monto, metodo })
    if (!r.ok) { avisar(r.mensaje || 'No se guardó el pago.', true); return }
    setVentana(null); avisar('Pago guardado'); await leer()
  })

  const cerrar = () => { if (!candado.current) setVentana(null) }
  return (
    <main className="pv ct cj dm pd ec ef">
      <div className="pv-marco">
        <Encabezado seccion="Operaciones" titulo="Envíos foráneos" pestanas={PESTANAS} tab={tab} cuenta={porTerminar.length ? { ter: porTerminar.length } : {}} onTab={t => { setTab(t); setAbierta(false); setSoloDeben(false) }} />
        {!d ? <Espera error={error} onReintentar={leer} texto="Cargando los envíos…" /> : (
          <>
            {tab === 'env' && <Resumen envios={salidos} soloDeben={soloDeben} onSolo={() => setSoloDeben(!soloDeben)} />}
            {tab === 'por' ? (
              <div className={`ef-tres ${abierta ? 'abierta' : ''}`}>
                <ListaClientes clientes={clientes} sel={c?.id} onElegir={elegir} />
                {c ? (
                  <div className="ef-der ef-fic">
                    <Piezas cliente={c} grupos={grupos} fuera={noVa} marcas={marcas} onVolver={volver} onMarcar={id => setMarcas(m => ({ ...m, [id]: !m[id] }))} onEntrega={id => setFuera(s => ({ ...s, [`${c.id}-${id}`]: !s[`${c.id}-${id}`] }))} />
                    <section className="pv-vidrio cj-ta">
                      <Etiqueta cliente={c.nombre} telefono={c.telefono} paqueteria={f.paqueteria} guia={f.guia} costo={Number(f.costo)} piezas={contar(caja)} />
                      <Datos key={c.id} f={f} pon={x => pon(c.id, x)} ultimo={c.ultimo} />
                      <Cuenta filas={[['Mercancía', cuenta.mercancia], ['Envío', cuenta.envio || null], ['Ya pagó', cuenta.pagado, 1]]} falta={cuenta.falta} favor={cuenta.favor} />
                      {d.admin && <button type="button" className="pv-btn dm-g ve" disabled={!!falta || ocupado} onClick={() => setVentana({ t: 'conf', e: { nombre: c.nombre, telefono: c.telefono, paqueteria: f.paqueteria, guia: f.guia, piezas: caja }, falta: cuenta.falta })}><Send size={21} aria-hidden />{falta || 'Aprobar y avisarle'}</button>}
                      <button type="button" className={d.admin ? 'pv-claro dm-g' : 'pv-btn dm-g ve'} disabled={!caja.length || sinVer > 0 || ocupado} onClick={guardarCaja}><PackageCheck size={20} aria-hidden />{d.admin ? (f.guia.trim() ? 'Guardar y aprobar después' : 'Guardar y poner la guía después') : sinVer || !caja.length ? falta : falta ? 'Guardar sin la guía' : 'Guardar para que lo aprueben'}</button>
                    </section>
                  </div>
                ) : <section className="pv-vidrio cj-espera ef-der">Busca a quién le vas a mandar.</section>}
              </div>
            ) : (
              <div className={`ef-tres ${abierta ? 'abierta' : ''}`}>
                <ListaEnvios key={tab} envios={lista} sel={e?.id} onElegir={elegir} vacio={tab === 'ter' ? 'No hay cajas por terminar.' : soloDeben ? 'Nadie debe su envío.' : 'Todavía no hay envíos.'} />
                {e && (
                  <div className="ef-der">
                    <Ficha key={e.id} e={e} admin={d.admin} f={fe} pon={x => pon(e.id, x)} ocupado={ocupado} avisar={avisar} onVolver={volver} onGuardar={guardar} onCancelar={cancelar} onAviso={avisoOtraVez}
                      onPago={() => setVentana({ t: 'pago', e })} onAprobar={() => setVentana({ t: 'conf', id: e.id, f: fe, e: { ...e, ...fe }, falta: 0 })} />
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {ventana?.t === 'conf' && <Confirmar e={ventana.e} falta={ventana.falta} ocupado={ocupado} onCerrar={cerrar} onSi={mandar} />}
      {ventana?.t === 'listo' && <Listo r={ventana.r} onCerrar={cerrar} />}
      {ventana?.t === 'pago' && <Pago e={ventana.e} ocupado={ocupado} onCerrar={cerrar} onGuardar={pagar} />}
      {mensajes}
    </main>
  )
}
