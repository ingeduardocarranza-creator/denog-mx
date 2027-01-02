'use client'
// Pedidos: esta página decide qué pestaña se ve y trae las listas que se
// comparten. Cada parte vive en app/components/pedidos/, PorAprobar.jsx y
// PedidosWhatsApp.jsx. Mismo diseño que el punto de venta y el catálogo.
import { useCallback, useEffect, useState } from 'react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import PorAprobar from '@/app/components/PorAprobar'
import PedidosWhatsApp from '@/app/components/PedidosWhatsApp'
import CapturaUno from '@/app/components/pedidos/CapturaUno'
import CapturaLote from '@/app/components/pedidos/CapturaLote'
import TodosPedidos from '@/app/components/pedidos/TodosPedidos'
import { useAvisos } from '@/app/components/pedidos/Piezas'
import { recogerPedido } from '@/lib/precios/pasarAPedido'

const PESTANAS = [['aprobar', 'Por aprobar'], ['solicitudes', 'Solicitudes'], ['capturar', 'Capturar'], ['todos', 'Todos']]
const leer = url => fetch(url).then(r => r.json()).catch(() => ({ ok: false }))

export default function Pedidos() {
  // Abre en Por aprobar: es la sección que más se usa (Lalo, 13 dic 2026).
  const [tab, setTab] = useState('aprobar')
  const [captura, setCaptura] = useState('uno')
  const [cotizado, setCotizado] = useState(null)
  const [cuenta, setCuenta] = useState({})
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [categorias, setCategorias] = useState([])
  const { avisar, preguntar, mensajes } = useAvisos()

  const contarSolicitudes = useCallback(() => {
    leer('/api/pendientes/count').then(d => { if (d.ok) setCuenta(c => ({ ...c, solicitudes: d.count || 0 })) })
  }, [])
  const contarPorAprobar = useCallback(n => setCuenta(c => ({ ...c, aprobar: n })), [])
  const traerClientes = useCallback(() => leer('/api/clientes/listar').then(d => { if (d.ok) setClientes(d.clientes || []) }), [])

  // Si viene del Cotizador, abre en Capturar con todo ya escrito.
  useEffect(() => {
    const p = recogerPedido()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p) { setCotizado(p); setTab('capturar') }
  }, [])

  useEffect(() => {
    traerClientes()
    contarSolicitudes()
    // Más reciente primero, igual que en el resto del panel.
    leer('/api/entregas').then(d => { if (d.ok) setEntregas([...(d.entregas || [])].sort((a, b) => (b.fecha_entrega || '').localeCompare(a.fecha_entrega || ''))) })
    leer('/api/categorias').then(d => { if (d.ok) setCategorias(d.categorias || []) })
  }, [traerClientes, contarSolicitudes])

  // En las otras pestañas también se dan de alta clientes: al cambiar se releen.
  const irA = t => { if (t === tab) return; setTab(t); setCotizado(null); traerClientes(); window.scrollTo({ top: 0 }) }
  const vendedores = clientes.filter(c => c.rol === 'admin' || c.rol === 'vendedor')

  return (
    <div className="pv ct pd">
      <div className="pv-marco">
        <Encabezado seccion="Pedidos" titulo={tab === 'todos' ? 'Todos los pedidos' : PESTANAS.find(t => t[0] === tab)[1]} pestanas={PESTANAS} tab={tab} cuenta={cuenta} onTab={irA} />
        {tab === 'aprobar' && <PorAprobar embebido onCuenta={contarPorAprobar} />}
        {tab === 'solicitudes' && <PedidosWhatsApp embebido onCambio={contarSolicitudes} />}
        {tab === 'capturar' && (
          <>
            <section className="pv-vidrio pd-barra">
              <div className="pv-dosop pd-modo">
                <button type="button" aria-pressed={captura === 'uno'} onClick={() => setCaptura('uno')}>Uno por uno</button>
                <button type="button" aria-pressed={captura === 'lote'} onClick={() => { setCaptura('lote'); setCotizado(null) }}>Varias fotos</button>
              </div>
            </section>
            {captura === 'uno'
              ? <CapturaUno inicial={cotizado} clientes={clientes} onCliente={c => setClientes(l => [...l, { rol: 'cliente', ...c }])} entregas={entregas} vendedores={vendedores} categorias={categorias} avisar={avisar} />
              : <CapturaLote avisar={avisar} onTerminar={() => irA('todos')} />}
          </>
        )}
        {tab === 'todos' && <TodosPedidos clientes={clientes} entregas={entregas} vendedores={vendedores} categorias={categorias} avisar={avisar} preguntar={preguntar} />}
        {mensajes}
      </div>
    </div>
  )
}
