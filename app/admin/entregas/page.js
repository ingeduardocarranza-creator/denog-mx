'use client'
// Entregas: las fechas, si ya se pueden cobrar y los artículos de cada una.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/pedidos/pedidos.css'
import '@/app/components/entregas/entregas.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Espera } from '@/app/components/caja/Piezas'
import EditarPedido from '@/app/components/pedidos/EditarPedido'
import { fecha, fmt, useAvisos } from '@/app/components/pedidos/Piezas'
import { Articulos, Detalle, EliminarEntrega, FormaEntrega, Tira } from '@/app/components/entregas/Partes'
import { plural, resumen } from '@/lib/entregas/cuentas'

const pedir = (url, cuerpo, method = 'POST') => fetch(url, cuerpo && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(async r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, mensaje: 'Sin conexión. Intenta otra vez.' }))

const PESTANAS = [['todas', 'Todas'], ['futura', 'En proceso'], ['en_tienda', 'En tienda']]
// Lo que no dice "en tienda" cuenta como en proceso: nunca cobrable por error.
const estadoDe = e => (e.estado === 'en_tienda' ? 'en_tienda' : 'futura')

export default function Entregas() {
  const [entregas, setEntregas] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('todas')
  const [sel, setSel] = useState(null)
  const [pedidos, setPedidos] = useState({ id: null, lista: null, error: '' })
  const [clientes, setClientes] = useState([])
  const [categorias, setCategorias] = useState([])
  const [ventana, setVentana] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const turno = useRef(0)
  const { avisar, preguntar, mensajes } = useAvisos()

  const cargar = useCallback(async () => {
    const d = await pedir('/api/entregas')
    if (!d.ok) { setError(d.mensaje || 'No se pudieron leer las entregas.'); return }
    setError('')
    setEntregas([...(d.entregas || [])].sort((a, b) => String(b.fecha_entrega || '').localeCompare(String(a.fecha_entrega || ''))))
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar()
    pedir('/api/clientes/listar').then(d => { if (d.ok) setClientes(d.clientes || []) })
    pedir('/api/categorias').then(d => { if (d.ok) setCategorias(d.categorias || []) })
  }, [cargar])

  const visibles = (entregas || []).filter(e => tab === 'todas' || estadoDe(e) === tab)
  const actual = visibles.find(e => e.id === sel) || visibles[0] || null
  const id = actual?.id
  const leerPedidos = useCallback(async id => {
    if (!id) return
    // Al brincar rápido entre entregas, solo vale la respuesta de la última.
    const n = ++turno.current
    const d = await pedir(`/api/reportes/pedidos?entrega_id=${id}&fotos=no`)
    if (n !== turno.current) return
    setPedidos(x => (d.ok ? { id, lista: d.pedidos || [], error: '' } : { id, lista: x.id === id ? x.lista : null, error: d.mensaje || 'No se pudieron leer los artículos.' }))
    if (!d.ok) avisar(d.mensaje || 'No se pudieron leer los artículos.', true)
  }, [avisar])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { leerPedidos(id) }, [leerPedidos, id])
  const lista = pedidos.id === id ? pedidos.lista : null
  const r = useMemo(() => resumen(lista || []), [lista])

  const hacer = async tarea => { setOcupado(true); const d = await tarea(); setOcupado(false); if (!d.ok) avisar(d.mensaje || 'No se guardó.', true); return d }

  const guardarEntrega = async f => {
    const otra = (entregas || []).find(e => e.fecha_entrega === f.fecha_entrega && e.id !== f.id)
    if (otra && !(await preguntar({ titulo: 'Ya hay una entrega ese día', texto: `El ${fecha(f.fecha_entrega)} ya tiene una entrega${otra.nota ? `, ${otra.nota}` : ''}. ¿Quieres guardar otra con la misma fecha?`, si: 'Sí, guardar otra' }))) return
    const d = await hacer(() => pedir('/api/entregas', { ...f, fecha_limite: f.fecha_limite || null }, f.id ? 'PUT' : 'POST'))
    if (!d.ok) return
    setVentana(null)
    if (!f.id) { setTab('todas'); setSel(d.entrega?.id) }
    avisar(f.id ? 'Entrega guardada' : 'Entrega creada')
    cargar()
  }

  // Abrir el cobro es dinero: se confirma diciendo cuánto se vuelve cobrable.
  const cambiarEstado = async estado => {
    if (estadoDe(actual) === estado) return
    const detalle = lista ? `Son ${plural(r.vivos, 'artículo', 'artículos')} por $${fmt(r.venta)}.` : ''
    const si = await preguntar(estado === 'en_tienda'
      ? { titulo: '¿La mercancía ya está en la tienda?', texto: `Entrega del ${fecha(actual.fecha_entrega)}. ${detalle} Al aceptar se podrá cobrar en tu punto de venta y en el de los colaboradores.`, si: 'Sí, ya está en tienda', no: 'Todavía no' }
      : { titulo: '¿Regresarla a En proceso?', texto: `Entrega del ${fecha(actual.fecha_entrega)}. ${detalle} Dejará de poder cobrarse en el punto de venta. Lo ya cobrado no se toca.`, si: 'Sí, regresarla' })
    if (!si) return
    const d = await hacer(() => pedir('/api/admin/entregas', { id, estado }))
    if (!d.ok) return
    setEntregas(l => l.map(e => (e.id === id ? { ...e, estado } : e)))
    setSel(id)
    if (tab !== 'todas') setTab(estado)
    avisar(estado === 'en_tienda' ? 'Ya se puede cobrar' : 'Quedó en proceso')
  }

  const eliminarEntrega = async que => {
    const d = await hacer(() => pedir('/api/entregas', { id, pedidos: que }, 'DELETE'))
    if (!d.ok) return
    setVentana(null); setSel(null)
    avisar('Entrega eliminada')
    cargar()
  }

  const eliminarPedido = async p => {
    if (!(await preguntar({ titulo: '¿Eliminar este artículo?', texto: `«${p.descripcion || 'Sin descripción'}» de ${p.clientes?.nombre || 'sin cliente'}. No se puede deshacer.`, si: 'Eliminar', peligro: true }))) return
    const d = await hacer(() => pedir('/api/pedidos/actualizar-pedido', { id: p.id }, 'DELETE'))
    if (d.ok) { avisar('Artículo eliminado'); leerPedidos(id) }
  }

  const cuenta = entregas ? { todas: entregas.length, futura: entregas.filter(e => estadoDe(e) === 'futura').length, en_tienda: entregas.filter(e => estadoDe(e) === 'en_tienda').length } : {}
  return (
    <main className="pv ct cj dm pd en">
      <div className="pv-marco">
        <Encabezado seccion="Entregas" pestanas={PESTANAS} tab={tab} cuenta={cuenta} onTab={setTab}>
          <button type="button" className="pv-btn dm-nuevo" onClick={() => setVentana({ t: 'nueva' })}><Plus size={21} aria-hidden />Nueva<em>&nbsp;entrega</em></button>
        </Encabezado>
        {!entregas ? <Espera error={error} texto="Cargando las entregas…" onReintentar={cargar} /> : !actual ? (
          <section className="pv-vidrio cj-ta"><p className="ct-nada">{entregas.length ? 'No hay ninguna en esta pestaña' : 'Todavía no hay entregas. Crea la primera.'}</p></section>
        ) : (
          <div className="en-dos">
            <Tira entregas={visibles} actual={id} estadoDe={estadoDe} onElegir={setSel} />
            <div className="pv-col">
              <Detalle e={actual} estado={estadoDe(actual)} r={lista && r} ocupado={ocupado} onEstado={cambiarEstado} onEditar={() => setVentana({ t: 'editar' })} onEliminar={() => setVentana({ t: 'eliminar' })} />
              {!lista ? <Espera error={pedidos.id === id ? pedidos.error : ''} texto="Cargando los artículos…" onReintentar={() => leerPedidos(id)} />
                : <Articulos key={id} pedidos={lista} r={r} onEditar={(p, foto) => setVentana({ t: 'pedido', p, foto })} onEliminar={eliminarPedido} />}
            </div>
          </div>
        )}
      </div>
      {ventana?.t === 'nueva' && <FormaEntrega ocupado={ocupado} onGuardar={guardarEntrega} onCerrar={() => setVentana(null)} />}
      {ventana?.t === 'editar' && actual && <FormaEntrega e={actual} ocupado={ocupado} onGuardar={guardarEntrega} onCerrar={() => setVentana(null)} />}
      {ventana?.t === 'eliminar' && actual && <EliminarEntrega e={actual} n={lista ? lista.length : null} ocupado={ocupado} onEliminar={eliminarEntrega} onCerrar={() => setVentana(null)} />}
      {ventana?.t === 'pedido' && <EditarPedido key={ventana.p.id} p={ventana.p} foto={ventana.foto} clientes={clientes} entregas={entregas} vendedores={clientes.filter(c => c.rol === 'admin' || c.rol === 'vendedor')} categorias={categorias} onCerrar={() => setVentana(null)} onGuardado={n => { setVentana(null); avisar(n && n.entrega_id !== id ? 'Guardado. Se pasó a otra entrega.' : 'Cambios guardados'); leerPedidos(id) }} />}
      {mensajes}
    </main>
  )
}
