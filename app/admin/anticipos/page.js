'use client'
// Anticipos: el dinero que entra antes de recoger. Tres pestañas: Pedidos (por
// entrega), Apartados (artículos de tienda) y Transferencias (las que llegan
// por WhatsApp y todavía no se aplican, agrupadas por cuenta para revisarlas
// app por app). En el celular la ficha se abre en una ventana.
//
// Reglas de la sección (es dinero, solo admin):
//  · aplicar una transferencia crea el pago y cierra el comprobante en un paso;
//  · un pago no se borra, se cancela con motivo (queda en la bitácora);
//  · un abono igual el mismo día pide confirmación antes de guardarse.
// Cómo se calcula cada cuenta: lib/anticipos/servidor.js. A dónde se propone
// cada transferencia: lib/anticipos/reparto.js.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/pedidos/pedidos.css'
import '@/app/components/estados-cuenta/estados.css'
import '@/app/components/cobranza/cobranza.css'
import '@/app/components/anticipos/anticipos.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { Espera } from '@/app/components/caja/Piezas'
import { useAvisos } from '@/app/components/pedidos/Piezas'
import { FILTROS, Ficha, Franja, Lista, fmt, larga, pedir } from '@/app/components/anticipos/Partes'
import { FranjaT, Revisar, Transferencias } from '@/app/components/anticipos/Transferencias'
import { Aplicadas, CualPago, Entregas, Historial, Motivo } from '@/app/components/anticipos/Ventanas'
import { deudas, descontar, duda, proponer, r2, suma } from '@/lib/anticipos/reparto'

const PESTANAS = [['ped', 'Pedidos'], ['ap', 'Apartados'], ['tr', 'Transferencias']]
const ANGOSTA = '(max-width: 860px)'
// `clave` distingue cada renglón: en una entrega es la persona; en Apartados,
// el artículo (alguien puede tener varios).
const preparar = (l, tab) => l.map(c => ({ ...c, clave: tab === 'ap' ? c.id : c.cliente_id }))

export default function Anticipos() {
  const [tab, setTab] = useState('ped')
  const [entregas, setEntregas] = useState(null)
  const [entregaId, setEntregaId] = useState('')
  const [listas, setListas] = useState({})      // { ped: { de, l }, ap: { l } }
  const [trans, setTrans] = useState(null)      // { transferencias, cuentas }
  const [errores, setErrores] = useState({})
  const [sel, setSel] = useState(null)
  const [fil, setFil] = useState('deb')
  const [abierta, setAbierta] = useState(false) // la ficha en ventana, en el celular
  const [angosta, setAngosta] = useState(false)
  const [ventana, setVentana] = useState(null)  // { t, ... }
  const [revisa, setRevisa] = useState(null)    // id de la transferencia abierta
  const [cambios, setCambios] = useState({})    // { [transferencia]: { cliente, cuentas } } elegido a mano
  const [vuelta, setVuelta] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const [avance, setAvance] = useState(null)
  const [hecho, setHecho] = useState(null)      // lo último aplicado, para Deshacer
  const [leyendo, setLeyendo] = useState(false)
  const pide = useRef({ ped: 0, ap: 0, tr: 0 })
  const llego = useRef(null)                    // a quién se vino a abonar desde otra sección
  const { avisar, preguntar, mensajes } = useAvisos()
  const falla = (k, t) => setErrores(e => ({ ...e, [k]: t }))

  const leerLista = useCallback(async (k, id) => {
    const turno = ++pide.current[k]
    const d = await pedir(k === 'ap' ? '/api/anticipos/entrega?apartados=1' : `/api/anticipos/entrega?entrega_id=${id}`)
    if (turno !== pide.current[k]) return // ya se pidió otra entrega
    falla(k, d.ok ? '' : d.mensaje)
    if (d.ok) setListas(x => ({ ...x, [k]: { de: id, l: preparar(d.lista, k) } }))
  }, [])
  const leerTrans = useCallback(async () => {
    const turno = ++pide.current.tr, d = await pedir('/api/anticipos/transferencias')
    if (turno !== pide.current.tr) return null
    falla('tr', d.ok ? '' : d.mensaje)
    if (d.ok) setTrans(d)
    return d.ok ? d : null
  }, [])

  // A las que les falta la cuenta o la fecha se les pide leerse otra vez, en
  // segundo plano. Cada una se lee una sola vez (el servidor la marca).
  const releer = useCallback(async d => {
    const ids = (d?.transferencias || []).filter(t => t.porLeer).map(t => t.id)
    if (!ids.length) return
    setLeyendo(true)
    for (let v = 0; v < 8; v++) {
      const r = await pedir('/api/anticipos/releer-destino', { ids })
      if (r.leidos) await leerTrans()
      if (!r.ok || !r.leidos || !r.pendientes) break
    }
    setLeyendo(false)
  }, [leerTrans])

  const leerEntregas = useCallback(async () => {
    const d = await pedir('/api/entregas')
    falla('ent', d.ok ? '' : d.mensaje)
    if (!d.ok) return
    const l = (d.entregas || []).filter(e => e.fecha_entrega).sort((a, b) => b.fecha_entrega.localeCompare(a.fecha_entrega))
    setEntregas(l)
    // Desde Cobranza se llega con ?entrega=ID&cliente=ID: abre ahí mismo.
    const q = new URLSearchParams(window.location.search)
    setEntregaId(x => x || (l.find(e => e.id === q.get('entrega')) || l[0])?.id || '')
  }, [])

  useEffect(() => {
    const q = new URLSearchParams(window.location.search), cliente = q.get('cliente')
    const ap = q.get('pestana') === 'apartados'
    /* eslint-disable react-hooks/set-state-in-effect */
    if (ap) setTab('ap')
    if (q.get('pestana') === 'transferencias') setTab('tr')
    if (cliente) { llego.current = { k: ap ? 'ap' : 'ped', cliente }; setFil('tod') }
    leerEntregas()
    leerLista('ap')
    leerTrans().then(releer)
    const m = window.matchMedia(ANGOSTA), medir = () => setAngosta(m.matches)
    medir()
    /* eslint-enable react-hooks/set-state-in-effect */
    m.addEventListener('change', medir)
    return () => m.removeEventListener('change', medir)
  }, [leerEntregas, leerLista, leerTrans, releer])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (entregaId) leerLista('ped', entregaId) }, [entregaId, leerLista])

  const datos = tab === 'ped' ? (listas.ped?.de === entregaId ? listas.ped : null) : listas.ap
  useEffect(() => {
    const x = llego.current
    if (!x || x.k !== tab || !datos) return
    llego.current = null
    const c = datos.l.find(y => y.cliente_id === x.cliente)
     
    if (c) { setSel(c.clave); setAbierta(true) } else { setFil('deb'); avisar('Esa persona no tiene cuenta aquí.', true) }
  }, [datos, tab, avisar])

  // Lo elegido a mano (de quién es) vive aquí hasta que se aplica.
  const transferencias = useMemo(() => (trans?.transferencias || []).map(t => {
    const x = cambios[t.id]
    return x ? { ...t, cliente: x.cliente, repetida: null, gemela: false } : t
  }), [trans, cambios])
  const cuentasDe = useCallback(t => cambios[t.id]?.cuentas || (t.cliente && trans?.cuentas[t.cliente.id]) || [], [cambios, trans])
  const mandaron = useMemo(() => transferencias.reduce((m, t) => { if (t.cliente) m[t.cliente.id] = (m[t.cliente.id] || 0) + 1; return m }, {}), [transferencias])

  const pasa = FILTROS.find(([k]) => k === fil)[2]
  const c = datos && (datos.l.find(x => x.clave === sel) || (angosta ? null : datos.l.find(pasa) || datos.l[0])) || null
  const abiertaT = transferencias.find(t => t.id === revisa) || null
  const cerrar = () => setVentana(null)
  const cambiarTab = t => { setTab(t); setSel(null); setFil('deb'); setAbierta(false) }

  const refrescar = () => { setVuelta(v => v + 1); return Promise.all([entregaId && leerLista('ped', entregaId), leerLista('ap'), leerTrans()]) }
  // Manda algo que cambia dinero; si el servidor duda, pregunta y lo repite.
  const mandar = async (url, cuerpo, method) => {
    const r = await pedir(url, cuerpo, method)
    if (!r.requiere_confirmacion) return r
    return (await preguntar({ titulo: '¿Es otro dinero?', texto: r.mensaje, si: 'Sí, son dos', no: 'No, es el mismo' })) ? pedir(url, { ...cuerpo, confirmar: true }, method) : { ok: false, callado: true }
  }
  const hacer = async (f, bien) => {
    setOcupado(true)
    const r = await f()
    if (r.ok) { await refrescar(); if (bien) avisar(r.aviso || bien, !!r.aviso) } else if (!r.callado) { avisar(r.mensaje || 'No se guardó.', true); await refrescar() }
    setOcupado(false)
    return r.ok
  }

  const abonar = (x, monto, como) => {
    const favor = r2(monto - x.saldo), parte = favor > 0.01 ? x.saldo : monto
    return hacer(() => mandar('/api/anticipos', {
      cliente_id: x.cliente_id, partes: [{ cuenta: x.id, monto: parte }], ...(favor > 0.01 ? { a_favor: { cuenta: x.id, monto: favor } } : {}), ...como,
    }), `${c.nombre}: ${fmt(monto)} ${monto >= x.saldo - 0.5 ? 'y quedó pagado' : 'abonados'}`).then(ok => { if (ok) setSel(c.clave) })
  }
  const pasar = (de, a, monto) => hacer(() => pedir('/api/anticipos/pasar-favor', { cliente_id: de.cliente_id, entrega_id: de.id, partes: [{ cuenta: a.id, monto }] }), `${fmt(monto)} ya están en ${a.tipo === 'entrega' ? 'su otra entrega' : 'su apartado'}`)
  const cancelar = async motivo => { if (await hacer(() => pedir('/api/anticipos', { id: ventana.p.id, motivo }, 'DELETE'), 'Pago cancelado, quedó en la bitácora')) cerrar() }
  const irA = (x, de) => {
    setFil('tod')
    if (x.tipo === 'apartado') { setTab('ap'); setSel(x.id) } else { setTab('ped'); setEntregaId(x.id); setSel(de.cliente_id) }
    setAbierta(true)
  }

  // ── Transferencias ─────────────────────────────────────────────────────
  // Varias a la vez, pero las de una misma persona en fila: la segunda se
  // propone con lo que quedó debiendo después de la primera.
  const aplicar = async l => {
    setOcupado(true); setHecho(null)
    if (l.length > 1) setAvance({ ya: 0, total: l.length })
    const personas = Object.values(l.reduce((m, t) => { (m[t.cliente.id] ||= []).push(t); return m }, {})), listas1 = [], mal = []
    let corte = false
    const trabajar = async () => {
      for (let g; !corte && (g = personas.shift());) {
        let cuentas = cuentasDe(g[0])
        for (const t of g) {
          if (corte) break
          const partes = proponer(t.monto, cuentas)
          const r = duda(t, cuentas) ? { mensaje: 'Hay que revisarla' } : await (l.length > 1 ? pedir : mandar)('/api/anticipos', { pendiente_id: t.id, cliente_id: t.cliente.id, partes: deudas(cuentas).filter(x => partes[x.id]).map(x => ({ cuenta: x.id, monto: partes[x.id] })) })
          if (r.ok) { listas1.push({ t, pagos: r.pagos }); cuentas = descontar(cuentas, partes) } else if (!r.callado) mal.push({ t, r })
          if (r.sinRed) corte = true
          setAvance(a => a && { ...a, ya: a.ya + 1 })
        }
      }
    }
    await Promise.all([1, 2, 3, 4].map(trabajar))
    setAvance(null)
    terminar(listas1)
    if (mal.length) avisar(corte ? `Se cortó la conexión. ${listas1.length} quedaron aplicadas, revisa las demás.` : l.length === 1 ? mal[0].r.mensaje : mal.length === 1 ? `La de ${mal[0].t.cliente.nombre} no se aplicó, revísala en la lista.` : `${mal.length} no se aplicaron, revísalas en la lista.`, true)
    await refrescar()
    setOcupado(false)
  }
  const terminar = l => {
    if (!l.length) return
    setTrans(d => d && { ...d, transferencias: d.transferencias.filter(t => !l.some(x => x.t.id === t.id)) })
    setHecho({
      texto: l.length > 1 ? `Se aplicaron ${l.length} transferencias, ${fmt(suma(l, x => x.t.monto))}.` : `Aplicada la de ${l[0].t.cliente.nombre}, ${fmt(l[0].t.monto)}.`,
      transferencias: l.map(x => ({ pendiente_id: x.t.id, pagos: x.pagos })),
    })
  }
  const deshacer = async () => {
    setOcupado(true)
    const r = await pedir('/api/anticipos/deshacer', { transferencias: hecho.transferencias })
    await refrescar()
    setHecho(null)
    avisar(r.ok ? 'Listo, regresaron a la lista' : r.mensaje, !r.ok)
    setOcupado(false)
  }
  // Al terminar una dudosa, sale la siguiente dudosa (solo si se vino de esa lista).
  const siguiente = t => {
    setVentana(null)
    if (tab !== 'tr') { setRevisa(null); return }
    const i = transferencias.findIndex(x => x.id === t.id), resto = [...transferencias.slice(i + 1), ...transferencias.slice(0, i)]
    setRevisa(duda(t, cuentasDe(t)) ? resto.find(x => duda(x, cuentasDe(x)))?.id || null : null)
  }
  const aplicarUna = async (t, d) => {
    setOcupado(true)
    const { monto, ...cuerpo } = d
    const r = await mandar('/api/anticipos', { pendiente_id: t.id, cliente_id: t.cliente.id, ...cuerpo })
    if (r.ok) { siguiente(t); terminar([{ t: { ...t, monto }, pagos: r.pagos }]); avisar(`${fmt(monto)} de ${t.cliente.nombre}, aplicados`) } else if (!r.callado) avisar(r.mensaje, true)
    await refrescar()
    setOcupado(false)
  }
  const sacar = async (t, cuerpo, texto) => { if (await hacer(() => pedir('/api/pendientes', { id: t.id, ...cuerpo }, 'PATCH'), texto)) siguiente(t) }
  const acciones = {
    cuenta: (t, cuenta) => hacer(() => pedir('/api/anticipos/transferencias', { id: t.id, cuenta }, 'PATCH'), 'Cuenta guardada'),
    cliente: (t, x) => setCambios(m => ({ ...m, [t.id]: x ? { cliente: { id: x.id, nombre: x.nombre, telefono: x.telefono }, cuentas: x.cuentas } : { cliente: null, cuentas: [] } })),
    aplicar: aplicarUna,
    ligar: (t, pago_id) => sacar(t, { accion: 'ligar', pago_id }, 'Listo, es el mismo pago. No se sumó dinero'),
    quitar: (t, motivo) => sacar(t, { accion: 'descartar', motivo }, 'Ya no aparece en la lista'),
    yaCobrada: t => setVentana({ t: 'ya', x: t }),
    noEra: t => setVentana({ t: 'noera', x: t }),
  }

  const error = errores[tab] || (tab === 'ped' && errores.ent)
  const listo = tab === 'tr' ? trans : datos
  const ficha = c && tab !== 'tr' && (
    <Ficha key={`${tab}${c.clave}${c.id}`} f={c} vuelta={vuelta} transferencias={transferencias.filter(t => t.cliente?.id === c.cliente_id)} ocupado={ocupado}
      acciones={{ abonar, pasar, otra: irA, cancelar: p => setVentana({ t: 'cancelar', p }), transferencia: setRevisa }} />
  )
  return (
    <main className="pv ct cj dm pd ec cz an">
      <div className="pv-marco">
        <Encabezado seccion="Anticipos" pestanas={PESTANAS} tab={tab} cuenta={trans ? { tr: transferencias.length } : {}} onTab={cambiarTab}>
          <button type="button" className="pv-claro ec-busca" aria-label="Actualizar" disabled={ocupado} onClick={async () => { setOcupado(true); if (!entregas) await leerEntregas(); await refrescar(); setOcupado(false); avisar('Actualizado') }}><RefreshCw size={19} aria-hidden /><span>Actualizar</span></button>
        </Encabezado>
        {error && listo && <p className="dm-msg mal" role="alert">{error} Lo que ves puede no estar al día.</p>}
        {tab === 'tr' ? (!trans ? <Espera error={errores.tr} texto="Leyendo las transferencias…" onReintentar={leerTrans} /> : (
          <>
            <FranjaT lista={transferencias} leyendo={leyendo} onAplicadas={() => setVentana({ t: 'aplicadas' })} />
            <Transferencias lista={transferencias} cuentasDe={cuentasDe} hecho={hecho} ocupado={ocupado} avance={avance} onAplicar={aplicar} onAbrir={setRevisa} onDeshacer={deshacer} />
          </>
        )) : (
          <>
            <Franja tab={tab} lista={datos?.l || []} entrega={entregas?.find(e => e.id === entregaId)} onEntregas={() => setVentana({ t: 'entregas' })} onHistorial={() => setVentana({ t: 'historial' })} />
            {!datos ? <Espera error={error} texto="Cargando las cuentas…" onReintentar={() => { falla(tab, ''); if (!entregas) leerEntregas(); else leerLista(tab, entregaId) }} /> : (
              <div className="ec-tres">
                <Lista key={`${tab}${entregaId}`} lista={datos.l} tab={tab} fil={fil} onFiltro={f => { setFil(f); setSel(null) }} sel={c?.clave} mandaron={mandaron} onElegir={k => { setSel(k); setAbierta(true) }} />
                {!angosta && ficha}
              </div>
            )}
          </>
        )}
      </div>
      {angosta && abierta && ficha && (
        <Ventana titulo="Su cuenta" onCerrar={() => setAbierta(false)}>
          <div className="dm-ven ec-ven an-ven cz an"><div className="dm-top"><h2>{tab === 'ap' ? 'Su apartado' : 'Su cuenta'}</h2><Cerrar onClick={() => setAbierta(false)} /></div>{ficha}</div>
        </Ventana>
      )}
      {abiertaT && (
        <Ventana titulo="Revisar transferencia" ancha onCerrar={() => setRevisa(null)}>
          <div className="dm-ven an-ven cz an"><div className="dm-top"><h2>{abiertaT.monto ? `Transferencia de ${fmt(abiertaT.monto)}` : 'Transferencia'}</h2><Cerrar onClick={() => setRevisa(null)} /></div>
            <Revisar key={abiertaT.id} t={abiertaT} cuentas={cuentasDe(abiertaT)} ocupado={ocupado} acciones={acciones} /></div>
        </Ventana>
      )}
      {ventana?.t === 'entregas' && entregas && <Entregas entregas={entregas} actual={entregaId} onElegir={id => { setEntregaId(id); setSel(null); setAbierta(false); cerrar() }} onCerrar={cerrar} />}
      {ventana?.t === 'historial' && <Historial onCerrar={cerrar} />}
      {ventana?.t === 'aplicadas' && <Aplicadas onCerrar={cerrar} />}
      {ventana?.t === 'cancelar' && <Motivo encima titulo="¿Por qué lo cancelas?" texto={`${fmt(ventana.p.monto)} del ${larga(ventana.p.creado_en)}, ${String(ventana.p.metodo || '').toLowerCase()}. No se borra: queda en la bitácora con tu motivo.`} opciones={['Capturado dos veces', 'Era de otra persona', 'Monto equivocado', 'No llegó el dinero']} si="Cancelar este pago" ocupado={ocupado} onSi={cancelar} onCerrar={cerrar} />}
      {ventana?.t === 'noera' && <Motivo encima titulo="¿Qué era?" opciones={['Otra foto', 'Captura incompleta', 'Transferencia rechazada', 'Repetida']} si="Quitar de la lista" ocupado={ocupado} onSi={m => acciones.quitar(ventana.x, m)} onCerrar={cerrar} />}
      {ventana?.t === 'ya' && <CualPago t={ventana.x} ocupado={ocupado} onElegir={id => acciones.ligar(ventana.x, id)} onCerrar={cerrar} />}
      {mensajes}
    </main>
  )
}
