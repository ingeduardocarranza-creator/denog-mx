'use client'
// Clientes: la lista a la izquierda y todo lo de quien se elija a la derecha.
// En el celular, la ficha se abre en una ventana. Lo que antes era "Score" es
// ahora "Cómo compra" y los grupos de arriba.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/pedidos/pedidos.css'
import '@/app/components/estados-cuenta/estados.css'
import '@/app/components/clientes/clientes.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, UserPlus } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Cerrar, Ventana } from '@/app/components/catalogo/Piezas'
import { Espera } from '@/app/components/caja/Piezas'
import { useAvisos } from '@/app/components/pedidos/Piezas'
import Ficha, { Iniciales, ultimaCompra } from '@/app/components/clientes/Ficha'
import { Acceso, Clave, Codigo, Datos, Escribir, Nuevo, QuitarAcceso } from '@/app/components/clientes/Ventanas'
import { claveNueva, usuarioPara } from '@/lib/clientes/acceso'
import { ES, SIN, telefonoMal } from '@/lib/clientes/grupos'
import { coincide } from '@/lib/estadosCuenta/lista'
import { useLectorCliente } from '@/lib/pos/lectorCliente'

const pedir = (url, cuerpo, method = 'POST') => fetch(url, cuerpo && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(async r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, mensaje: 'Sin conexión. Intenta otra vez.' }))

const PESTANAS = [['todos', 'Todos'], ['seguido', 'Compran seguido'], ['nuevos', 'Nuevos'], ['alejados', 'Se alejaron'], ['sintel', 'Falta teléfono']]
const EXPLICA = { seguido: 'Compraron en 3 o más de las últimas 4 entregas', nuevos: 'Van en su primera o segunda compra', alejados: 'Compraban y ya van 3 entregas sin pedir', sintel: 'No se les puede escribir' }
const VACIO = { todos: 'Todavía no hay clientes.', sintel: 'Todos tienen su teléfono bien.' }
const ANGOSTA = '(max-width: 860px)'

export default function Clientes() {
  const [todos, setTodos] = useState(null)   // con el equipo: su usuario tampoco se puede repetir
  const [resumen, setResumen] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('todos')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(null)
  const [fichas, setFichas] = useState({})   // id → lo que trae /api/clientes/ficha, o { error }
  const [abierta, setAbierta] = useState(false)
  const [angosta, setAngosta] = useState(false)
  const [ventana, setVentana] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [falla, setFalla] = useState('')
  const [claveN, setClaveN] = useState(0)    // al cambiar una contraseña, se vuelve a tapar
  const rol = useRef(null)
  const { avisar, preguntar, mensajes } = useAvisos()

  const cargar = useCallback(async () => {
    const [l, r] = await Promise.all([pedir('/api/clientes/listar?activo=todos'), pedir('/api/clientes/resumen')])
    if (!l.ok || !r.ok) { setError(l.mensaje || r.mensaje || 'No se pudieron leer los clientes.'); return }
    setError('')
    setTodos(l.clientes)
    setResumen(r)
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar()
    const m = window.matchMedia(ANGOSTA), medir = () => setAngosta(m.matches)
    medir()
    m.addEventListener('change', medir)
    return () => m.removeEventListener('change', medir)
  }, [cargar])

  const clientes = useMemo(() => !todos || !resumen ? null : todos.filter(c => c.rol === 'cliente')
    .map(c => ({ ...c, ...(resumen.compras[c.id] || SIN) }))
    .sort((a, b) => !!b.activo - !!a.activo || a.nombre.localeCompare(b.nombre, 'es')), [todos, resumen])
  const cuantos = useMemo(() => clientes ? Object.fromEntries(PESTANAS.map(([k]) => [k, clientes.filter(c => c.activo && ES[k](c)).length])) : {}, [clientes])
  // Al buscar se busca en todos, no solo en el grupo.
  const lista = useMemo(() => !clientes ? [] : clientes.filter(c => (q.trim() ? coincide(q, c.nombre, c.telefono) || coincide(q, c.usuario, '') : ES[tab](c) && (c.activo || tab === 'todos'))), [clientes, q, tab])
  const c = clientes && (clientes.find(x => x.id === sel) || (angosta ? null : lista[0])) || null
  const id = c && (!angosta || abierta) ? c.id : null

  const leer = useCallback(async i => {
    const d = await pedir(`/api/clientes/ficha?id=${i}`)
    setFichas(f => ({ ...f, [i]: d.ok ? d : f[i]?.ok ? f[i] : { error: d.mensaje || 'No se pudo leer su ficha.' } }))
  }, [])
  // Espera tantito: al escribir en el buscador la ficha cambia con cada letra.
  useEffect(() => {
    if (!id) return
    const t = setTimeout(() => leer(id), 180)
    return () => clearTimeout(t)
  }, [id, leer])
  const d = c && fichas[c.id]?.ok ? fichas[c.id] : null

  const elegir = i => { setSel(i); setAbierta(true) }
  useLectorCliente({ clientes: clientes || [], texto: q, activo: !!clientes && !ventana, onCliente: x => { setQ(''); setTab('todos'); elegir(x.id) } })
  // Que el elegido se vea en la lista, sin mover la página.
  useEffect(() => {
    const caja = rol.current, y = caja?.querySelector('[aria-current=true]')
    if (!y) return
    const a = caja.getBoundingClientRect(), b = y.getBoundingClientRect()
    if (b.top < a.top || b.bottom > a.bottom) caja.scrollTop += b.top - a.top - 80
  }, [sel])

  const abrir = (t, mas) => { setFalla(''); setVentana({ t, ...mas }) }
  const cerrar = () => { setFalla(''); setVentana(null) }
  const guardar = async cambios => {
    setOcupado(true)
    setFalla('')
    const r = await pedir('/api/clientes/actualizar', { id: c.id, ...cambios }, 'PUT')
    setOcupado(false)
    if (!r.ok) { setFalla(r.mensaje || 'No se guardó.'); return null }
    setSel(c.id)   // se queda en pantalla aunque cambie de grupo
    setTodos(l => l.map(x => (x.id === c.id ? { ...x, ...r.cliente } : x)))
    return r.cliente
  }

  const crear = async ({ nombre, telefono }) => {
    setOcupado(true)
    setFalla('')
    const clave = claveNueva(), usuario = usuarioPara(nombre, new Set(todos.map(x => x.usuario)))
    const r = await pedir('/api/clientes/crear', { nombre, telefono, usuario, password: clave, limite_credito: 0, requiere_anticipo: false })
    setOcupado(false)
    if (!r.ok) { setFalla(r.mensaje || 'No se guardó.'); return }
    setTodos(l => [...l, r.cliente])
    setTab('todos')
    setQ('')
    setSel(r.cliente.id)
    abrir('acceso', { c: r.cliente, clave, nuevo: true, seVe: d?.puede_ver_clave })
  }
  const cambiarCodigo = async () => {
    if (c.codigo_recoleccion && !(await preguntar({ titulo: '¿Cambiar su código?', texto: `${c.codigo_recoleccion} deja de servir en este momento, también en los estados de cuenta que ya recibió ${c.nombre}.`, si: 'Cambiarlo' }))) return
    const r = await guardar({ regenerar_codigo: true })
    avisar(r ? 'Código cambiado, falta mandárselo' : 'No se cambió. Intenta otra vez.', !r)
  }

  const ficha = c && <Ficha key={c.id} c={c} d={d} error={fichas[c.id]?.error} fechas={resumen.fechas} claveN={claveN} onAbrir={t => abrir(t)} onReintentar={() => { setFichas(f => ({ ...f, [c.id]: null })); leer(c.id) }} />
  const comun = { c, ocupado, error: falla, onCerrar: cerrar }
  return (
    <main className="pv ct cj dm pd ec cte">
      <div className="pv-marco">
        <Encabezado seccion="Clientes" pestanas={PESTANAS} tab={tab} cuenta={cuantos} onTab={t => { setTab(t); setQ(''); setSel(null) }}>
          <button type="button" className="pv-btn cte-nuevo" disabled={!clientes} onClick={() => abrir('nuevo')}><UserPlus size={21} aria-hidden />Nuevo</button>
        </Encabezado>
        {!clientes ? <Espera error={error} texto="Cargando los clientes…" onReintentar={cargar} /> : (
          <div className="ec-tres">
            <section className="pv-vidrio ec-lista">
              <label className="pv-campo"><Search size={20} aria-hidden /><input type="search" value={q} onChange={e => { setQ(e.target.value); setSel(null) }} placeholder="Nombre, teléfono o código" aria-label="Buscar cliente" autoComplete="off" /></label>
              {!q.trim() && EXPLICA[tab] && lista.length > 0 && <p className="cj-su cte-exp">{EXPLICA[tab]}</p>}
              <div className="ec-rol" ref={rol}>
                {lista.map(x => (
                  <button key={x.id} type="button" className="ec-cl" aria-current={!angosta && x.id === c?.id} onClick={() => elegir(x.id)}>
                    <Iniciales c={x} />
                    <span className="dm-q"><b>{x.nombre}</b><span className={`ec-no ${!x.activo || telefonoMal(x) ? 'ro' : ''}`}>{!x.activo ? 'Sin acceso' : telefonoMal(x) ? (x.telefono ? 'Teléfono incompleto' : 'Falta su teléfono') : ultimaCompra(x, resumen.fechas)}</span></span>
                  </button>
                ))}
                {!lista.length && <p className="ct-nada">{q.trim() ? 'Nadie con ese nombre, teléfono o código.' : VACIO[tab] || 'Nadie en este grupo.'}</p>}
              </div>
            </section>
            {!angosta && ficha}
          </div>
        )}
      </div>
      {angosta && abierta && ficha && (
        <Ventana titulo={c.nombre} onCerrar={() => setAbierta(false)}>
          <div className="dm-ven ec-ven cte-ven"><div className="dm-top"><h2>Cliente</h2><Cerrar onClick={() => setAbierta(false)} /></div>{ficha}</div>
        </Ventana>
      )}
      {ventana?.t === 'nuevo' && <Nuevo clientes={todos} ocupado={ocupado} error={falla} onCrear={crear} onVer={i => { cerrar(); setTab('todos'); setQ(''); elegir(i) }} onCerrar={cerrar} />}
      {ventana?.t === 'acceso' && <Acceso c={ventana.c} clave={ventana.clave} nuevo={ventana.nuevo} seVe={ventana.seVe} onCerrar={cerrar} />}
      {c && ventana?.t === 'datos' && <Datos {...comun} clientes={todos} onGuardar={async v => { if (await guardar(v)) { cerrar(); avisar('Datos guardados') } }} onAcceso={() => abrir('quitar')} />}
      {c && ventana?.t === 'quitar' && <QuitarAcceso {...comun} d={d} onConfirmar={async () => { const r = await guardar({ activo: !c.activo }); if (r) { cerrar(); avisar(r.activo ? 'Ya puede entrar otra vez' : 'Se le quitó el acceso') } }} />}
      {c && ventana?.t === 'codigo' && <Codigo {...comun} avisar={avisar} onCambiar={cambiarCodigo} />}
      {c && ventana?.t === 'clave' && <Clave {...comun} onGuardar={async clave => { const r = await guardar({ password: clave }); if (r) { setClaveN(n => n + 1); abrir('acceso', { c: r, clave, seVe: d?.puede_ver_clave }) } }} />}
      {c && ventana?.t === 'escribir' && <Escribir c={c} onCerrar={cerrar} />}
      {mensajes}
    </main>
  )
}
