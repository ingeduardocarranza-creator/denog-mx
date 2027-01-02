'use client'
// Paquetes Nogales: lo comprado en línea (según los correos de las tiendas)
// cruzado con lo que se escaneó en la bodega. A la izquierda los paquetes de
// la pestaña, a la derecha el que se eligió. En el celular la ficha se abre en
// una ventana. Solo admin; la pantalla de la bodega (/bodega) es otra.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/pedidos/pedidos.css'
import '@/app/components/estados-cuenta/estados.css'
import '@/app/components/paquetes-nogales/nogales.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, Search } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Espera } from '@/app/components/caja/Piezas'
import { useAvisos } from '@/app/components/pedidos/Piezas'
import { Ficha, Franja, Renglon, buscarEn } from '@/app/components/paquetes-nogales/Partes'
import { Caja, Ligar, Preguntar, Recibir, Viejos } from '@/app/components/paquetes-nogales/Ventanas'
import { diaDe, diasDesde, grupo, ordenar, plural, suelto, viejos } from '@/lib/bodega/lista'
import { limpiarGuia } from '@/lib/bodega/guias'

const URL_PEDIDOS = '/api/bodega/pedidos-en-linea'
const pedir = (url, cuerpo, method = 'PATCH') => fetch(url, { cache: 'no-store', method: cuerpo ? method : 'GET', ...(cuerpo && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }) })
  .then(r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, mensaje: 'Sin conexión. Intenta otra vez.' }))

const PESTANAS = [['bus', 'Buscar'], ['lle', 'Por llegar'], ['rec', 'Recoger'], ['bod', 'En bodega']]
const TITULO = { bus: 'Falta encontrar', lle: 'Por llegar', rec: 'Recoger en tienda', bod: 'En bodega' }
const VACIO = { bus: 'No falta encontrar nada.', lle: 'No viene nada en camino.', rec: 'Nada por recoger en tienda.', bod: 'No llegó nada en esas fechas.' }
const TIPOS = [['', 'Todos'], ['mal', 'Dañados'], ['sin', 'Sin pedido']]
const PERIODOS = [[45, 'Últimos 45 días'], [0, 'Hoy'], [1, 'Ayer'], [6, 'Últimos 7 días'], [29, 'Últimos 30 días'], ['otras', 'Otras fechas']]
const ANGOSTA = '(max-width: 860px)'
const hoyDe = () => diaDe(new Date().toISOString())

export default function PaquetesNogales() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [hoy, setHoy] = useState(hoyDe)
  const [tab, setTab] = useState('bus')
  const [sel, setSel] = useState(null)
  const [abierta, setAbierta] = useState(false)
  const [angosta, setAngosta] = useState(false)
  const [q, setQ] = useState('')
  const [tipo, setTipo] = useState('')
  const [periodo, setPeriodo] = useState(45)
  const [rango, setRango] = useState({ desde: '', hasta: '' })
  const [antes, setAntes] = useState({ clave: '', lista: [] }) // lo que se trae aparte: otras fechas o una guía vieja
  const [fuera, setFuera] = useState(false)
  const [ventana, setVentana] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [lectura, setLectura] = useState(null)
  const turno = useRef(0)
  const { avisar, preguntar, mensajes } = useAvisos()

  const cargar = useCallback(async () => {
    const n = ++turno.current
    const d = await pedir(URL_PEDIDOS)
    if (n !== turno.current) return
    setHoy(hoyDe())
    if (d.ok) { setDatos(d); setError('') } else setError(d.mensaje || 'No se pudieron leer los paquetes.')
    return d.ok
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar()
    const m = window.matchMedia(ANGOSTA), medir = () => setAngosta(m.matches)
    medir()
    m.addEventListener('change', medir)
    return () => m.removeEventListener('change', medir)
  }, [cargar])

  const lista = datos?.paquetes || []
  const buscando = q.trim().length > 0
  const otras = tab === 'bod' && periodo === 'otras' && !buscando
  // Escaneos de antes de los 45 días: por fechas, o por guía si aquí no está.
  const claveAntes = otras ? (rango.desde && rango.hasta ? `desde=${rango.desde}&hasta=${rango.hasta}` : '') : ''
  const traerAntes = useCallback(async clave => {
    if (!clave) return
    const d = await pedir(`/api/bodega/paquetes?${clave}`)
    setAntes({ clave, lista: d.ok ? d.paquetes.map(suelto) : [], error: d.ok ? '' : d.mensaje || 'No se pudo buscar.' })
  }, [])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { traerAntes(claveAntes) }, [traerAntes, claveAntes])
  const conocidos = new Map(lista.filter(x => x.recibido?.escaneado).map(x => [x.recibido.id, x]))
  const deAntes = l => l.map(x => conocidos.get(x.id) || x)

  const enPeriodo = x => {
    if (periodo === 45) return true
    const d = diasDesde(diaDe(x.recibido.en), hoy)
    return periodo === 1 ? d === 1 : d <= periodo
  }
  const guia = limpiarGuia(q), claveGuia = guia.length >= 4 ? `guia=${guia}` : ''
  const encontrados = buscando ? buscarEn(lista, q) : []
  let ver
  if (buscando) ver = encontrados.length ? encontrados : antes.clave === claveGuia && claveGuia ? deAntes(antes.lista) : []
  else if (tab === 'bod') ver = (otras ? (antes.clave === claveAntes ? deAntes(antes.lista) : []) : lista.filter(x => x.recibido && enPeriodo(x))).filter(x => !tipo || (tipo === 'mal' ? x.recibido.danado : x.suelto))
  else ver = lista.filter(x => grupo(x) === tab)
  ver = ordenar(ver)
  const quitados = !buscando && tab === 'lle' ? ordenar(lista.filter(x => grupo(x) === 'fuera')) : []
  const todos = fuera ? [...ver, ...quitados] : ver
  const x = todos.find(y => y.id === sel) || (angosta ? null : todos[0]) || null
  const cuenta = Object.fromEntries(PESTANAS.map(([k]) => [k, lista.filter(y => grupo(y) === k).length]))
  const atrasados = tab === 'bus' && !buscando ? viejos(lista, hoy) : []
  const porPaqueteria = tab === 'bod' && !buscando ? Object.entries(ver.reduce((a, y) => { const k = y.guia ? y.paqueteria || 'Otra' : 'sin guía'; a[k] = (a[k] || 0) + 1; return a }, {})).sort((a, b) => b[1] - a[1]) : []

  const irA = t => { setTab(t); setSel(null); setQ(''); setTipo(''); setFuera(false); setAbierta(false) }
  const elegir = y => { setSel(y.id); setAbierta(true) }

  const guardar = async (cuerpo, listo) => {
    setOcupado(true)
    const d = await pedir(URL_PEDIDOS, cuerpo)
    if (!d.ok) { setOcupado(false); avisar(d.mensaje || 'No se guardó.', true); return false }
    setVentana(null)
    setAbierta(false)
    setSel(null)
    const fresco = await cargar()
    setOcupado(false)
    avisar(fresco === false ? 'Se guardó, pero no se pudo actualizar la pantalla. Recárgala.' : listo, fresco === false)
    return true
  }

  const accion = async (que, y) => {
    if (que === 'foto') { setVentana({ t: 'foto', f: y }); return }
    if (['recibir', 'preguntar', 'ligar'].includes(que)) { setVentana({ t: que, x: y }); return }
    if (que === 'esperar') { guardar({ accion: 'esperar', ids: y.ids }, 'Volvió a tus pendientes'); return }
    if (que === 'descartar') {
      if (await preguntar({ titulo: '¿No va a llegar?', texto: 'Sale de tus pendientes. Queda en Por llegar, en los quitados, por si aparece.', si: 'Sí, quitarlo', no: 'Seguir esperándolo' })) guardar({ accion: 'descartar', ids: y.ids }, 'Salió de tus pendientes')
      return
    }
    if (que === 'regresar') {
      const liga = y.recibido.escaneado
      if (await preguntar({ titulo: liga ? '¿No es de este pedido?' : '¿No ha llegado?', texto: liga ? 'El paquete escaneado se queda en bodega, sin pedido. Este pedido vuelve a tus pendientes.' : 'Se quita la marca y vuelve a tus pendientes.', si: liga ? 'Sí, separarlos' : 'Sí, regresarlo', no: 'Dejarlo así' })) guardar({ accion: 'regresar', ids: y.ids }, 'Volvió a tus pendientes')
      return
    }
    if (que === 'borrar') {
      if (!(await preguntar({ titulo: '¿Borrar este registro?', texto: `Se borra lo que registró la bodega${y.recibido.fotos.length ? ' y sus fotos' : ''}. No se puede deshacer.`, si: 'Borrar', peligro: true }))) return
      setOcupado(true)
      const d = await pedir(`/api/bodega/paquetes?id=${y.recibido.id}`, {}, 'DELETE')
      if (!d.ok) { setOcupado(false); avisar(d.mensaje || 'No se pudo borrar.', true); return }
      setAbierta(false)
      setSel(null)
      await Promise.all([cargar(), traerAntes(antes.clave)])
      setOcupado(false)
      avisar('Registro borrado')
    }
  }

  // Lee en vueltas de hasta 120 correos hasta que no queden pendientes.
  const leerCorreos = async () => {
    setLectura({ leyendo: true, texto: 'Leyendo los correos de las tiendas…' })
    const total = { correos: 0, avisos: 0, ofertas: 0 }
    let fin = null
    for (let vuelta = 0; vuelta < 25 && !fin; vuelta++) {
      const d = await pedir(`${URL_PEDIDOS}/leer`, {}, 'POST')
      if (!d.ok || (d.correos === 0 && d.errores?.length)) { fin = { mal: true, texto: d.ok ? `No se pudo leer el correo: ${d.errores[0]}` : d.mensaje || 'No se pudo leer el correo.' }; break }
      for (const k in total) total[k] += d[k]
      const texto = total.correos ? `${plural(total.correos, 'correo leído', 'correos leídos')}: ${plural(total.avisos, 'aviso de pedido', 'avisos de pedido')} y ${plural(total.ofertas, 'oferta', 'ofertas')} para Tendencias.` : 'No hay correos nuevos.'
      if (!d.pendientes) fin = { texto }
      else { setLectura({ leyendo: true, texto: `${texto} Faltan ${d.pendientes}, sigo leyendo…` }); cargar() }
    }
    await cargar()
    setLectura(fin || { texto: 'Se leyó una parte. Toca Leer correos para seguir.' })
  }

  const ficha = x && <Ficha key={x.id} x={x} hoy={hoy} ocupado={ocupado} avisar={avisar} onAccion={accion} />
  const cerrar = () => setVentana(null)
  return (
    <main className="pv ct cj dm pd ec ng">
      <div className="pv-marco">
        <Encabezado seccion="Paquetes Nogales" titulo={TITULO[tab]} pestanas={PESTANAS} tab={tab} cuenta={datos ? cuenta : {}} onTab={irA} />
        {!datos ? <Espera error={error} texto="Cargando los paquetes…" onReintentar={() => { setError(''); cargar() }} /> : (
          <>
            {error && <p className="ec-avi ro" role="alert"><span>{error} Lo que ves puede no estar al día.</span><button type="button" className="pv-claro" onClick={cargar}>Reintentar</button></p>}
            <Franja lista={lista} hoy={hoy} ultimoEscaneo={datos.ultimoEscaneo} ultimoCorreo={datos.ultimoCorreo} correoListo={datos.correoConfigurado} lectura={lectura} onLeer={leerCorreos} />
            <div className="ec-tres">
              <section className="pv-vidrio ec-lista">
                <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" value={q} onChange={e => { setQ(e.target.value); setSel(null) }} placeholder="Tienda, guía o artículo" aria-label="Buscar paquete en todas las pestañas" /></label>
                {atrasados.length > 0 && <div className="ec-avi am"><Archive size={20} aria-hidden /><span>{plural(atrasados.length, 'tiene', 'tienen')} más de una semana</span><button type="button" className="pv-claro" onClick={() => setVentana({ t: 'viejos' })}>{atrasados.length === 1 ? 'Ya llegó' : 'Ya llegaron'}</button></div>}
                {tab === 'bod' && !buscando && (
                  <div className="ng-chs">
                    <select className="ec-sel" aria-label="Fechas" value={periodo} onChange={e => { setPeriodo(e.target.value === 'otras' ? 'otras' : Number(e.target.value)); setSel(null) }}>{PERIODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                    {periodo === 'otras' && <div className="ng-fechas">{[['desde', 'Desde'], ['hasta', 'Hasta']].map(([k, n]) => <label key={k} className="ct-ec">{n}<input type="date" max={hoy} value={rango[k]} onChange={e => setRango(r => ({ ...r, [k]: e.target.value }))} /></label>)}</div>}
                    {TIPOS.map(([k, n]) => <button key={k} type="button" className="ct-cat" aria-pressed={tipo === k} onClick={() => { setTipo(k); setSel(null) }}>{n}</button>)}
                  </div>
                )}
                <div className="ec-rol">
                  {ver.map(y => <Renglon key={y.id} x={y} hoy={hoy} actual={y.id === x?.id} onElegir={elegir} />)}
                  {!ver.length && <p className="ct-nada">{otras && !claveAntes ? 'Elige las dos fechas.' : (otras && antes.clave !== claveAntes) ? 'Buscando…' : antes.error && antes.clave === (otras ? claveAntes : claveGuia) ? antes.error : buscando ? antes.clave === claveGuia && claveGuia ? 'Esa guía nunca se ha registrado.' : 'Nada con eso en los últimos 45 días.' : tipo ? 'Ninguno con ese filtro.' : VACIO[tab]}</p>}
                  {buscando && !encontrados.length && claveGuia && antes.clave !== claveGuia && <button type="button" className="pv-claro dm-g" onClick={() => traerAntes(claveGuia)}>Buscar esa guía en todas las fechas</button>}
                  {quitados.length > 0 && <button type="button" className="pv-claro dm-g" style={{ marginTop: 8 }} aria-expanded={fuera} onClick={() => setFuera(!fuera)}>{fuera ? 'Ocultar' : 'Ver'} {plural(quitados.length, 'cancelado o quitado', 'cancelados o quitados')}</button>}
                  {fuera && quitados.map(y => <Renglon key={y.id} x={y} hoy={hoy} actual={y.id === x?.id} onElegir={elegir} />)}
                </div>
                {porPaqueteria.length > 0 && <p className="ng-pie">{plural(ver.length, 'paquete', 'paquetes')}: {porPaqueteria.map(([k, n]) => `${n} ${k}`).join(', ')}</p>}
              </section>
              {!angosta && ficha}
            </div>
          </>
        )}
      </div>
      {angosta && abierta && ficha && <Caja titulo="Paquete" onCerrar={() => setAbierta(false)}>{ficha}</Caja>}
      {ventana?.t === 'recibir' && <Recibir x={ventana.x} ocupado={ocupado} onCerrar={cerrar} onGuardar={motivo => guardar({ accion: 'recibir', ids: ventana.x.ids, motivo }, 'Guardado, ya está en bodega')} />}
      {ventana?.t === 'viejos' && <Viejos lista={ordenar(viejos(lista, hoy))} ocupado={ocupado} onCerrar={cerrar} onGuardar={() => guardar({ accion: 'recibir', ids: viejos(lista, hoy).flatMap(y => y.ids) }, 'Listo, ya están en bodega')} />}
      {ventana?.t === 'preguntar' && <Preguntar x={ventana.x} hoy={hoy} bodega={datos.bodega} onCerrar={cerrar} />}
      {ventana?.t === 'ligar' && <Ligar x={ventana.x} lista={lista} hoy={hoy} ocupado={ocupado} onCerrar={cerrar} onElegir={y => guardar({ accion: 'ligar', ids: y.ids, paquete_id: ventana.x.id }, 'Ligado a su pedido')} />}
      {ventana?.t === 'foto' && <Caja titulo="Foto del paquete" encima ancha onCerrar={cerrar}><img className="ng-amplia" src={ventana.f} alt="Paquete" /></Caja>}
      {mensajes}
    </main>
  )
}
