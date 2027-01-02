'use client'
// Chapo. El colaborador ve su turno; el admin, cómo cerró cada quien, las
// tareas del equipo, lo que espera su decisión y los números.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, ChartColumn, ClipboardCheck, ListChecks } from 'lucide-react'
import ChapoOrbe from '../../components/ChapoOrbe'
import Cierres from '../../components/turno/Cierres'
import { Falla, pedir } from '../../components/turno/Piezas'
import '../../components/catalogo/catalogo.css'
import './chapo.css'
import Atender, { cuantoEspera, usePendientes } from './Atender'
import Colaborador from './Colaborador'
import Numeros from './Numeros'
import Tareas from './Tareas'

const SECCIONES = [['cierres', 'Cierres', ClipboardCheck], ['tareas', 'Tareas', ListChecks], ['atender', 'Por atender', Bell], ['numeros', 'Números', ChartColumn]]

export default function ChapoPage() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const cargar = useCallback(async () => {
    const r = await pedir('/api/jarvis', null, 20000)
    if (r.ok) { setDatos(r); setError('') } else setError(r.mensaje || 'No se pudo cargar')
  }, [])
  useEffect(() => { cargar() }, [cargar]) // eslint-disable-line react-hooks/set-state-in-effect
  // Se cuenta una apertura por visita: sale en Números.
  const contada = useRef(false)
  useEffect(() => {
    if (!datos || contada.current || datos.usuario.rol === 'admin') return
    contada.current = true
    pedir('/api/jarvis', { accion: 'abrir' })
  }, [datos])

  if (!datos) return <div className="pv tn"><div className="pv-marco">{error ? <Falla>{error}</Falla> : <div className="pv-vidrio cj-espera">Cargando…</div>}</div></div>
  return datos.usuario.rol === 'admin' ? <Admin datos={datos} recargar={cargar} /> : <Colaborador datos={datos} />
}

function Admin({ datos, recargar }) {
  const [vista, setVista] = useState('cierres')
  const pendientes = usePendientes()
  const espera = cuantoEspera(pendientes)
  // Chapo "te contesta" unos segundos al abrir y luego se queda quieto.
  const [habla, setHabla] = useState(true)
  useEffect(() => { const t = setTimeout(() => setHabla(false), 6000); return () => clearTimeout(t) }, [])
  return (
    <div className="pv tn chp">
      <div className="pv-marco">
        <header className="pv-vidrio pv-cab">
          <div className="tn-cab"><ChapoOrbe tamano={72} estado={habla ? 'tecleando' : 'escuchando'} /><div><h1>Chapo</h1><p>Cómo va el equipo</p></div></div>
          <nav className="pv-tabs tn-tabs" aria-label="Secciones de Chapo">
            {SECCIONES.map(([k, t, Icono]) => (
              <button key={k} type="button" className="pv-tab" aria-pressed={vista === k} onClick={() => setVista(k)}>
                <Icono size={18} aria-hidden /> {t}{k === 'atender' && espera > 0 && <i className="ch-glo">{espera}</i>}
              </button>
            ))}
          </nav>
        </header>
        {vista === 'cierres' && <Cierres />}
        {vista === 'tareas' && <Tareas />}
        {vista === 'atender' && <Atender pendientes={pendientes} datos={datos} recargarMisiones={recargar} />}
        {vista === 'numeros' && <Numeros />}
      </div>
    </div>
  )
}
